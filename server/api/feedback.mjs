import {
  checkRateLimit,
  isBanned,
  readJsonBody,
  sanitizeActorKey,
  sendJson,
  validateGuestNick,
  validateUserText,
} from "../middleware/guard.mjs";
import { notifyNewSuggestion } from "../services/telegram.mjs";
import { getAuthUser } from "./auth.mjs";

const VALID_CATEGORIES = new Set(["short", "podcast", "blad", "pomysl"]);

export async function handleFeedbackRoute(req, res, pathname, { db, config, ipHash, fetchImpl }) {
  const method = req.method || "GET";

  if (pathname === "/api/suggestions" && method === "GET") {
    const user = getAuthUser(req, db);
    const actorKey = sanitizeActorKey(req, user);
    const voted = new Set();
    if (actorKey) {
      for (const v of db.prepare("SELECT suggestion_id FROM suggestion_votes WHERE actor_key = ?").all(actorKey)) {
        voted.add(v.suggestion_id);
      }
    }
    const rows = db
      .prepare(
        `SELECT s.id, s.category, s.context_path, s.title, s.body, s.author_nick, s.user_id,
                s.status, s.admin_reply, s.created_at, s.updated_at,
                (SELECT COUNT(*) FROM suggestion_votes v WHERE v.suggestion_id = s.id) AS votes
         FROM suggestions s
         WHERE s.status != 'rejected' OR s.admin_reply != ''
         ORDER BY votes DESC, s.id DESC
         LIMIT 200`,
      )
      .all()
      .map((r) => ({
        id: r.id,
        category: r.category,
        contextPath: r.context_path,
        title: r.title,
        body: r.body,
        nick: r.author_nick,
        isAccount: Boolean(r.user_id),
        status: r.status,
        adminReply: r.admin_reply,
        votes: r.votes,
        myVote: voted.has(r.id),
        createdAt: r.created_at,
        updatedAt: r.updated_at,
      }));
    sendJson(res, 200, { items: rows });
    return true;
  }

  if (pathname === "/api/suggestions" && method === "POST") {
    const body = await readJsonBody(req, 8192);
    if (body.website) {
      sendJson(res, 201, { ok: true });
      return true;
    }
    if (isBanned(db, ipHash)) {
      sendJson(res, 403, { error: "Twoje połączenie jest zablokowane." });
      return true;
    }
    if (!checkRateLimit("sug", ipHash, 3, 10 * 60_000)) {
      sendJson(res, 429, { error: "Limit propozycji: max 3 na 10 minut." });
      return true;
    }
    const category = VALID_CATEGORIES.has(body.category) ? body.category : "pomysl";
    const titleRes = validateUserText(body.title, { min: 4, max: 100, blockUrls: true });
    if (!titleRes.ok) {
      sendJson(res, 400, { error: titleRes.error });
      return true;
    }
    const bodyRes = validateUserText(body.body, { min: 5, max: 600, blockUrls: true });
    if (!bodyRes.ok) {
      sendJson(res, 400, { error: bodyRes.error });
      return true;
    }
    const user = getAuthUser(req, db);
    let nick = user?.nick || "Anonim";
    if (!user && body.nick) {
      const nickRes = validateGuestNick(body.nick);
      if (!nickRes.ok) {
        sendJson(res, 400, { error: nickRes.error });
        return true;
      }
      nick = nickRes.value;
    }
    const rawCtx = typeof body.contextPath === "string" ? body.contextPath.trim().slice(0, 140) : "";
    const contextPath = rawCtx.startsWith("/") ? rawCtx : "";
    const now = new Date().toISOString();
    const ins = db
      .prepare(
        `INSERT INTO suggestions (category, context_path, title, body, user_id, author_nick, ip_hash, status, admin_reply, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'new', '', ?, ?)`,
      )
      .run(category, contextPath, titleRes.value, bodyRes.value, user?.id ?? null, nick, ipHash, now, now);
    const id = Number(ins.lastInsertRowid);
    const actorKey = sanitizeActorKey(req, user, body.deviceId);
    if (actorKey) {
      db.prepare("INSERT OR IGNORE INTO suggestion_votes (suggestion_id, actor_key, created_at) VALUES (?, ?, ?)").run(
        id,
        actorKey,
        now,
      );
    }
    notifyNewSuggestion(
      config,
      { id, category, context_path: contextPath, title: titleRes.value, body: bodyRes.value, author_nick: nick },
      fetchImpl,
    );
    sendJson(res, 201, {
      ok: true,
      item: {
        id,
        category,
        contextPath,
        title: titleRes.value,
        body: bodyRes.value,
        nick,
        isAccount: Boolean(user),
        status: "new",
        adminReply: "",
        votes: actorKey ? 1 : 0,
        myVote: Boolean(actorKey),
        createdAt: now,
        updatedAt: now,
      },
    });
    return true;
  }

  const voteMatch = pathname.match(/^\/api\/suggestions\/(\d+)\/vote$/);
  if (voteMatch && method === "POST") {
    const id = Number(voteMatch[1]);
    if (!db.prepare("SELECT 1 FROM suggestions WHERE id = ?").get(id)) {
      sendJson(res, 404, { error: "Nie znaleziono propozycji." });
      return true;
    }
    if (!checkRateLimit("vote", ipHash, 40, 60_000)) {
      sendJson(res, 429, { error: "Zbyt wiele głosów na minutę." });
      return true;
    }
    const body = await readJsonBody(req, 2048);
    const user = getAuthUser(req, db);
    const actorKey = sanitizeActorKey(req, user, body.deviceId);
    if (!actorKey) {
      sendJson(res, 400, { error: "Brak identyfikatora urządzenia." });
      return true;
    }
    const existing = db
      .prepare("SELECT 1 FROM suggestion_votes WHERE suggestion_id = ? AND actor_key = ?")
      .get(id, actorKey);
    let myVote = false;
    if (existing) {
      db.prepare("DELETE FROM suggestion_votes WHERE suggestion_id = ? AND actor_key = ?").run(id, actorKey);
    } else {
      db.prepare("INSERT INTO suggestion_votes (suggestion_id, actor_key, created_at) VALUES (?, ?, ?)").run(
        id,
        actorKey,
        new Date().toISOString(),
      );
      myVote = true;
    }
    const votes = db.prepare("SELECT COUNT(*) AS c FROM suggestion_votes WHERE suggestion_id = ?").get(id).c;
    sendJson(res, 200, { ok: true, myVote, votes });
    return true;
  }

  if (pathname === "/api/changelog" && method === "GET") {
    const items = db
      .prepare("SELECT id, date, tag, text, href FROM changelog_entries ORDER BY date DESC, id DESC LIMIT 50")
      .all()
      .map((r) => ({ id: `db-${r.id}`, date: r.date, tag: r.tag, text: r.text, href: r.href || undefined }));
    sendJson(res, 200, { entries: items });
    return true;
  }

  return false;
}
