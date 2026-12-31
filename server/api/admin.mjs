import crypto from "node:crypto";
import {
  checkRateLimit,
  formatCookie,
  getGuestMode,
  hashToken,
  parseCookies,
  readJsonBody,
  sendJson,
  setGuestMode,
} from "../middleware/guard.mjs";
import { broadcastCommentCreated, broadcastCommentDeleted } from "../services/liveEvents.mjs";
import { sendTestTelegram } from "../services/telegram.mjs";
import { buildShortsRadarRows, countVisibleComments } from "./_shortsHelpers.mjs";

const ADMIN_COOKIE = "tpg_admin";
const VALID_SUG_STATUS = new Set(["new", "planned", "in_progress", "done", "rejected"]);
const VALID_TAGS = new Set(["NOWE", "POPRAWKA", "ULEPSZENIE"]);

function safeEq(a, b) {
  const ha = crypto.createHash("sha256").update(String(a)).digest();
  const hb = crypto.createHash("sha256").update(String(b)).digest();
  return crypto.timingSafeEqual(ha, hb);
}

export function isAdminAuthenticated(req, db) {
  const rawToken = parseCookies(req)[ADMIN_COOKIE];
  if (!rawToken) return false;
  const row = db
    .prepare("SELECT expires_at FROM sessions WHERE token_hash = ? AND kind = 'admin'")
    .get(hashToken(rawToken));
  if (!row) return false;
  if (new Date(row.expires_at).getTime() <= Date.now()) {
    db.prepare("DELETE FROM sessions WHERE token_hash = ?").run(hashToken(rawToken));
    return false;
  }
  return true;
}

export async function handleAdminRoute(req, res, pathname, { db, config, shortsIndex, ipHash, fetchImpl }) {
  if (!pathname.startsWith("/api/admin/")) return false;
  const method = req.method || "GET";

  if (pathname === "/api/admin/login" && method === "POST") {
    if (!config.adminPassword) {
      sendJson(res, 503, { error: "ADMIN_PASSWORD nie jest ustawiony w środowisku." });
      return true;
    }
    if (!checkRateLimit("admin_login", ipHash, 5, 15 * 60_000)) {
      sendJson(res, 429, { error: "Zbyt wiele nieudanych prób. Odczekaj 15 min." });
      return true;
    }
    const body = await readJsonBody(req, 4096);
    if (!safeEq(body.password || "", config.adminPassword)) {
      sendJson(res, 401, { error: "Nieprawidłowe hasło admina." });
      return true;
    }
    const token = crypto.randomBytes(32).toString("hex");
    const now = new Date();
    const exp = new Date(now.getTime() + 7 * 86_400_000);
    db.prepare(
      "INSERT INTO sessions (token_hash, user_id, kind, expires_at, created_at) VALUES (?, NULL, 'admin', ?, ?)",
    ).run(hashToken(token), exp.toISOString(), now.toISOString());
    sendJson(
      res,
      200,
      { ok: true },
      { "Set-Cookie": formatCookie(ADMIN_COOKIE, token, { maxAgeSec: 7 * 86400, sameSite: "Strict", secure: req.headers["x-forwarded-proto"] === "https" }) },
    );
    return true;
  }

  if (pathname === "/api/admin/logout" && method === "POST") {
    const rawToken = parseCookies(req)[ADMIN_COOKIE];
    if (rawToken) db.prepare("DELETE FROM sessions WHERE token_hash = ?").run(hashToken(rawToken));
    sendJson(res, 200, { ok: true }, { "Set-Cookie": formatCookie(ADMIN_COOKIE, "", { maxAgeSec: 0, sameSite: "Strict" }) });
    return true;
  }

  if (!isAdminAuthenticated(req, db)) {
    sendJson(res, 401, { error: "Wymagane logowanie admina." });
    return true;
  }

  if (pathname === "/api/admin/overview" && method === "GET") {
    const comments = db
      .prepare("SELECT id, short_id, user_id, author_nick, is_author_badge, body, ip_hash, status, created_at FROM comments ORDER BY id DESC LIMIT 120")
      .all()
      .map((r) => ({ ...r, shortTitle: shortsIndex.get(r.short_id)?.title || r.short_id }));
    const suggestions = db
      .prepare(
        `SELECT s.*, (SELECT COUNT(*) FROM suggestion_votes v WHERE v.suggestion_id = s.id) AS votes
         FROM suggestions s ORDER BY votes DESC, s.id DESC LIMIT 120`,
      )
      .all();
    const bans = db.prepare("SELECT ip_hash, reason, created_at FROM bans ORDER BY created_at DESC LIMIT 100").all();
    const changelog = db.prepare("SELECT id, date, tag, text, href, created_at FROM changelog_entries ORDER BY date DESC, id DESC LIMIT 50").all();
    const stats = {
      users: db.prepare("SELECT COUNT(*) AS c FROM users").get().c,
      commentsVisible: db.prepare("SELECT COUNT(*) AS c FROM comments WHERE status = 'visible'").get().c,
      commentsPending: db.prepare("SELECT COUNT(*) AS c FROM comments WHERE status = 'pending'").get().c,
      suggestionsOpen: db.prepare("SELECT COUNT(*) AS c FROM suggestions WHERE status IN ('new','planned','in_progress')").get().c,
      bans: bans.length,
      telegramConfigured: Boolean(config.telegramBotToken && config.telegramChatId),
      telegramTokenPresent: Boolean(config.telegramBotToken),
    };
    sendJson(res, 200, { guestMode: getGuestMode(db), stats, comments, suggestions, bans, changelog });
    return true;
  }

  if (pathname === "/api/admin/settings" && method === "PATCH") {
    const body = await readJsonBody(req, 2048);
    if (!setGuestMode(db, String(body.guestCommentsMode || ""))) {
      sendJson(res, 400, { error: "Nieprawidłowy tryb." });
      return true;
    }
    sendJson(res, 200, { ok: true, guestMode: getGuestMode(db) });
    return true;
  }

  const cPatch = pathname.match(/^\/api\/admin\/comments\/(\d+)$/);
  if (cPatch && method === "PATCH") {
    const id = Number(cPatch[1]);
    const body = await readJsonBody(req, 2048);
    const nextStatus = body.action === "approve" ? "visible" : body.action === "delete" ? "deleted" : null;
    if (!nextStatus) {
      sendJson(res, 400, { error: "Nieznana akcja." });
      return true;
    }
    const row = db
      .prepare("SELECT id, short_id, user_id, author_nick, is_author_badge, body, status, created_at FROM comments WHERE id = ?")
      .get(id);
    db.prepare("UPDATE comments SET status = ? WHERE id = ?").run(nextStatus, id);
    if (row && row.status !== nextStatus) {
      const cnt = countVisibleComments(db, row.short_id);
      if (nextStatus === "visible") {
        broadcastCommentCreated(row.short_id, cnt, {
          id: row.id,
          nick: row.author_nick,
          isAccount: Boolean(row.user_id),
          isAuthorBadge: Boolean(row.is_author_badge),
          body: row.body,
          status: "visible",
          createdAt: row.created_at,
        });
      } else {
        broadcastCommentDeleted(row.short_id, id, cnt);
      }
    }
    sendJson(res, 200, { ok: true, status: nextStatus });
    return true;
  }

  const cReply = pathname.match(/^\/api\/admin\/comments\/(\d+)\/reply$/);
  if (cReply && method === "POST") {
    const id = Number(cReply[1]);
    const body = await readJsonBody(req, 4096);
    const text = String(body.body || "").trim().slice(0, 500);
    if (text.length < 2) {
      sendJson(res, 400, { error: "Odpowiedź jest za krótka." });
      return true;
    }
    const target = db.prepare("SELECT short_id FROM comments WHERE id = ?").get(id);
    if (!target) {
      sendJson(res, 404, { error: "Nie znaleziono komentarza." });
      return true;
    }
    const now = new Date().toISOString();
    const ins = db
      .prepare(
        "INSERT INTO comments (short_id, user_id, author_nick, is_author_badge, body, ip_hash, status, created_at) VALUES (?, NULL, 'Autor', 1, ?, 'admin-panel', 'visible', ?)",
      )
      .run(target.short_id, text, now);
    const newId = Number(ins.lastInsertRowid);
    broadcastCommentCreated(target.short_id, countVisibleComments(db, target.short_id), {
      id: newId,
      nick: "Autor",
      isAccount: false,
      isAuthorBadge: true,
      body: text,
      status: "visible",
      createdAt: now,
    });
    sendJson(res, 201, { ok: true, id: newId });
    return true;
  }

  if (pathname === "/api/admin/ban" && method === "POST") {
    const body = await readJsonBody(req, 2048);
    const targetHash = String(body.ipHash || "").trim();
    if (!targetHash || targetHash.startsWith("admin-")) {
      sendJson(res, 400, { error: "Nieprawidłowy hash IP." });
      return true;
    }
    db.prepare("INSERT OR REPLACE INTO bans (ip_hash, reason, created_at) VALUES (?, ?, ?)").run(
      targetHash,
      String(body.reason || "Moderacja").slice(0, 120),
      new Date().toISOString(),
    );
    if (body.deleteAllComments !== false) {
      const removed = db
        .prepare("SELECT id, short_id FROM comments WHERE ip_hash = ? AND status = 'visible'")
        .all(targetHash);
      db.prepare("UPDATE comments SET status = 'deleted' WHERE ip_hash = ?").run(targetHash);
      for (const r of removed) {
        broadcastCommentDeleted(r.short_id, r.id, countVisibleComments(db, r.short_id));
      }
    }
    sendJson(res, 200, { ok: true });
    return true;
  }

  const banDel = pathname.match(/^\/api\/admin\/bans\/([a-f0-9]+)$/);
  if (banDel && method === "DELETE") {
    db.prepare("DELETE FROM bans WHERE ip_hash = ?").run(banDel[1]);
    sendJson(res, 200, { ok: true });
    return true;
  }

  const sPatch = pathname.match(/^\/api\/admin\/suggestions\/(\d+)$/);
  if (sPatch && (method === "PATCH" || method === "DELETE")) {
    const id = Number(sPatch[1]);
    if (method === "DELETE") {
      db.prepare("DELETE FROM suggestions WHERE id = ?").run(id);
      sendJson(res, 200, { ok: true });
      return true;
    }
    const body = await readJsonBody(req, 4096);
    const status = body.status && VALID_SUG_STATUS.has(body.status) ? body.status : null;
    const reply = typeof body.adminReply === "string" ? body.adminReply.trim().slice(0, 500) : null;
    const now = new Date().toISOString();
    if (status) db.prepare("UPDATE suggestions SET status = ?, updated_at = ? WHERE id = ?").run(status, now, id);
    if (reply !== null) db.prepare("UPDATE suggestions SET admin_reply = ?, updated_at = ? WHERE id = ?").run(reply, now, id);
    sendJson(res, 200, { ok: true });
    return true;
  }

  if (pathname === "/api/admin/shorts-radar" && method === "GET") {
    sendJson(res, 200, { items: buildShortsRadarRows(db, shortsIndex) });
    return true;
  }

  if (pathname === "/api/admin/changelog" && method === "POST") {
    const body = await readJsonBody(req, 4096);
    const tag = VALID_TAGS.has(body.tag) ? body.tag : "NOWE";
    const text = String(body.text || "").trim().slice(0, 240);
    const href = typeof body.href === "string" && body.href.startsWith("/") ? body.href.slice(0, 120) : "";
    const date = /^\d{4}-\d{2}-\d{2}$/.test(String(body.date || "")) ? body.date : new Date().toISOString().slice(0, 10);
    if (text.length < 4) {
      sendJson(res, 400, { error: "Wpis jest za krótki." });
      return true;
    }
    const ins = db
      .prepare("INSERT INTO changelog_entries (date, tag, text, href, created_at) VALUES (?, ?, ?, ?, ?)")
      .run(date, tag, text, href, new Date().toISOString());
    sendJson(res, 201, { ok: true, id: Number(ins.lastInsertRowid) });
    return true;
  }

  const chDel = pathname.match(/^\/api\/admin\/changelog\/(\d+)$/);
  if (chDel && method === "DELETE") {
    db.prepare("DELETE FROM changelog_entries WHERE id = ?").run(Number(chDel[1]));
    sendJson(res, 200, { ok: true });
    return true;
  }

  if (pathname === "/api/admin/telegram-test" && method === "POST") {
    const result = await sendTestTelegram(config, fetchImpl);
    sendJson(res, result.ok ? 200 : 400, result);
    return true;
  }

  if (pathname === "/api/admin/backup" && method === "GET") {
    const snapshot = {
      exportedAt: new Date().toISOString(),
      users: db.prepare("SELECT id, nick, is_admin, created_at FROM users").all(),
      comments: db.prepare("SELECT * FROM comments").all(),
      suggestions: db.prepare("SELECT * FROM suggestions").all(),
      suggestion_votes: db.prepare("SELECT * FROM suggestion_votes").all(),
      short_reactions: db.prepare("SELECT * FROM short_reactions").all(),
      short_metrics: db.prepare("SELECT * FROM short_metrics").all(),
      changelog_entries: db.prepare("SELECT * FROM changelog_entries").all(),
      bans: db.prepare("SELECT * FROM bans").all(),
      settings: db.prepare("SELECT * FROM settings").all(),
    };
    sendJson(res, 200, snapshot, {
      "Content-Disposition": `attachment; filename="transport-pg-backup-${new Date().toISOString().slice(0, 10)}.json"`,
    });
    return true;
  }

  return false;
}
