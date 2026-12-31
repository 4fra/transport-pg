import {
  checkRateLimit,
  getGuestMode,
  isBanned,
  isDuplicateComment,
  readJsonBody,
  sanitizeActorKey,
  sendJson,
  validateGuestNick,
  validateUserText,
} from "../middleware/guard.mjs";
import {
  broadcastCommentCreated,
  broadcastCommentDeleted,
  broadcastReaction,
  subscribeShortsEvents,
} from "../services/liveEvents.mjs";
import { notifyNewComment, notifyQualityAlert } from "../services/telegram.mjs";
import { buildSummaryMap, countVisibleComments } from "./_shortsHelpers.mjs";
import { getAuthUser } from "./auth.mjs";

const ALERT_THRESHOLDS = [3, 6, 10];
const VALID_SIGNALS = new Set(["view", "complete", "fast_skip", "rewatch"]);

export async function handleShortsRoute(req, res, pathname, { db, config, shortsIndex, ipHash, fetchImpl }) {
  const method = req.method || "GET";

  if (pathname === "/api/shorts/events" && method === "GET") {
    subscribeShortsEvents(req, res);
    return true;
  }

  if (pathname === "/api/shorts/summary" && method === "GET") {
    const user = getAuthUser(req, db);
    const actorKey = sanitizeActorKey(req, user);
    sendJson(res, 200, {
      guestMode: getGuestMode(db),
      summary: buildSummaryMap(db, actorKey),
    });
    return true;
  }

  const reactMatch = pathname.match(/^\/api\/shorts\/([a-z0-9_]+)\/react$/);
  if (reactMatch && method === "POST") {
    const shortId = reactMatch[1];
    if (!shortsIndex.has(shortId)) {
      sendJson(res, 404, { error: "Nieznany short." });
      return true;
    }
    if (isBanned(db, ipHash)) {
      sendJson(res, 403, { error: "Zablokowano." });
      return true;
    }
    if (!checkRateLimit("react", ipHash, 30, 60_000)) {
      sendJson(res, 429, { error: "Zwolnij trochę z klikaniem." });
      return true;
    }
    const body = await readJsonBody(req, 4096);
    const kind = body.kind === "like" || body.kind === "confused" ? body.kind : null;
    if (!kind) {
      sendJson(res, 400, { error: "Nieprawidłowa reakcja." });
      return true;
    }
    const user = getAuthUser(req, db);
    const actorKey = sanitizeActorKey(req, user, body.deviceId);
    if (!actorKey) {
      sendJson(res, 400, { error: "Brak identyfikatora urządzenia." });
      return true;
    }
    const existing = db
      .prepare("SELECT 1 FROM short_reactions WHERE target_id = ? AND actor_key = ? AND kind = ?")
      .get(shortId, actorKey, kind);
    let active = false;
    if (existing) {
      db.prepare("DELETE FROM short_reactions WHERE target_id = ? AND actor_key = ? AND kind = ?").run(shortId, actorKey, kind);
    } else {
      db.prepare("INSERT INTO short_reactions (target_id, actor_key, kind, created_at) VALUES (?, ?, ?, ?)").run(
        shortId,
        actorKey,
        kind,
        new Date().toISOString(),
      );
      active = true;
    }
    const likes = db.prepare("SELECT COUNT(*) AS c FROM short_reactions WHERE target_id = ? AND kind = 'like'").get(shortId).c;
    const confused = db.prepare("SELECT COUNT(*) AS c FROM short_reactions WHERE target_id = ? AND kind = 'confused'").get(shortId).c;
    if (kind === "confused" && active && ALERT_THRESHOLDS.includes(confused)) {
      const seen = db.prepare("SELECT 1 FROM quality_alerts WHERE short_id = ? AND threshold = ?").get(shortId, confused);
      if (!seen) {
        db.prepare("INSERT INTO quality_alerts (short_id, threshold, sent_at) VALUES (?, ?, ?)").run(shortId, confused, new Date().toISOString());
        notifyQualityAlert(config, shortId, shortsIndex.get(shortId)?.title, confused, fetchImpl);
      }
    }
    broadcastReaction(shortId, likes, confused);
    sendJson(res, 200, { ok: true, kind, active, likes, confused });
    return true;
  }

  const sigMatch = pathname.match(/^\/api\/shorts\/([a-z0-9_]+)\/signal$/);
  if (sigMatch && method === "POST") {
    const shortId = sigMatch[1];
    if (!shortsIndex.has(shortId)) {
      sendJson(res, 404, { error: "Nieznany short." });
      return true;
    }
    if (!checkRateLimit("signal", ipHash, 120, 60_000)) {
      sendJson(res, 200, { ok: true, throttled: true });
      return true;
    }
    const body = await readJsonBody(req, 2048);
    const ev = String(body.event || "");
    if (!VALID_SIGNALS.has(ev)) {
      sendJson(res, 400, { error: "Nieznany sygnał." });
      return true;
    }
    const col = ev === "view" ? "views" : ev === "complete" ? "completions" : ev === "fast_skip" ? "fast_skips" : "rewatches";
    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO short_metrics (short_id, ${col}, updated_at) VALUES (?, 1, ?)
       ON CONFLICT(short_id) DO UPDATE SET ${col} = ${col} + 1, updated_at = excluded.updated_at`,
    ).run(shortId, now);
    sendJson(res, 200, { ok: true });
    return true;
  }

  const commMatch = pathname.match(/^\/api\/shorts\/([a-z0-9_]+)\/comments$/);
  if (commMatch && method === "GET") {
    const shortId = commMatch[1];
    const user = getAuthUser(req, db);
    const rows = db
      .prepare(
        `SELECT id, short_id, user_id, author_nick, is_author_badge, body, status, created_at
         FROM comments
         WHERE short_id = ? AND (status = 'visible' OR (status = 'pending' AND (ip_hash = ? OR (? IS NOT NULL AND user_id = ?))))
         ORDER BY id ASC LIMIT 200`,
      )
      .all(shortId, ipHash, user?.id ?? null, user?.id ?? null)
      .map((r) => ({
        id: r.id,
        nick: r.author_nick,
        isAccount: Boolean(r.user_id),
        isAuthorBadge: Boolean(r.is_author_badge),
        body: r.body,
        status: r.status,
        createdAt: r.created_at,
        canDelete: Boolean(user && (user.id === r.user_id || user.isAdmin)),
      }));
    sendJson(res, 200, { guestMode: getGuestMode(db), comments: rows });
    return true;
  }

  if (commMatch && method === "POST") {
    const shortId = commMatch[1];
    if (!shortsIndex.has(shortId)) {
      sendJson(res, 404, { error: "Nieznany short." });
      return true;
    }
    const body = await readJsonBody(req, 8192);
    if (body.website) {
      sendJson(res, 201, { ok: true });
      return true;
    }
    if (isBanned(db, ipHash)) {
      sendJson(res, 403, { error: "Twoje połączenie jest zablokowane." });
      return true;
    }
    const user = getAuthUser(req, db);
    const mode = getGuestMode(db);
    if (mode === "off" && !user?.isAdmin) {
      sendJson(res, 403, { error: "Komentarze są tymczasowo wyłączone." });
      return true;
    }
    if (mode === "accounts_only" && !user) {
      sendJson(res, 403, { error: "Tryb tylko dla zalogowanych. Zaloguj się, aby skomentować." });
      return true;
    }
    if (user) {
      if (!checkRateLimit("c_user", `u:${user.id}`, 4, 5 * 60_000)) {
        sendJson(res, 429, { error: "Limit komentarzy: max 4 na 5 minut." });
        return true;
      }
    } else if (
      !checkRateLimit("c_guest_5m", ipHash, 2, 5 * 60_000) ||
      !checkRateLimit("c_guest_1h", ipHash, 6, 60 * 60_000)
    ) {
      sendJson(res, 429, { error: "Limit gości: max 2 komentarze na 5 min (6/godz.). Załóż konto dla wyższego limitu." });
      return true;
    }
    const textRes = validateUserText(body.body, { min: 3, max: 500, blockUrls: true });
    if (!textRes.ok) {
      sendJson(res, 400, { error: textRes.error });
      return true;
    }
    let nick = user?.nick || "";
    if (!user) {
      const nickRes = validateGuestNick(body.nick);
      if (!nickRes.ok) {
        sendJson(res, 400, { error: nickRes.error });
        return true;
      }
      nick = nickRes.value;
    }
    if (isDuplicateComment(db, ipHash, shortId, textRes.value)) {
      sendJson(res, 409, { error: "Ten sam komentarz został już dodany." });
      return true;
    }
    const status = !user && mode === "queue" ? "pending" : "visible";
    const now = new Date().toISOString();
    const ins = db
      .prepare(
        "INSERT INTO comments (short_id, user_id, author_nick, is_author_badge, body, ip_hash, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
      )
      .run(shortId, user?.id ?? null, nick, user?.isAdmin ? 1 : 0, textRes.value, ipHash, status, now);
    const comment = {
      id: Number(ins.lastInsertRowid),
      short_id: shortId,
      user_id: user?.id ?? null,
      author_nick: nick,
      is_author_badge: Boolean(user?.isAdmin),
      body: textRes.value,
      status,
      created_at: now,
    };
    if (status === "visible") {
      broadcastCommentCreated(shortId, countVisibleComments(db, shortId), {
        id: comment.id,
        nick,
        isAccount: Boolean(user),
        isAuthorBadge: Boolean(user?.isAdmin),
        body: textRes.value,
        status: "visible",
        createdAt: now,
      });
    }
    notifyNewComment(config, comment, shortsIndex.get(shortId)?.title, fetchImpl);
    sendJson(res, 201, {
      ok: true,
      comment: {
        id: comment.id,
        nick,
        isAccount: Boolean(user),
        isAuthorBadge: Boolean(user?.isAdmin),
        body: textRes.value,
        status,
        createdAt: now,
        canDelete: Boolean(user),
      },
    });
    return true;
  }

  const delMatch = pathname.match(/^\/api\/shorts\/comments\/(\d+)$/);
  if (delMatch && method === "DELETE") {
    const user = getAuthUser(req, db);
    if (!user) {
      sendJson(res, 401, { error: "Brak autoryzacji." });
      return true;
    }
    const id = Number(delMatch[1]);
    const row = db.prepare("SELECT user_id, short_id FROM comments WHERE id = ?").get(id);
    if (!row) {
      sendJson(res, 404, { error: "Nie znaleziono komentarza." });
      return true;
    }
    if (row.user_id !== user.id && !user.isAdmin) {
      sendJson(res, 403, { error: "Nie możesz usunąć cudzego komentarza." });
      return true;
    }
    db.prepare("UPDATE comments SET status = 'deleted' WHERE id = ?").run(id);
    broadcastCommentDeleted(row.short_id, id, countVisibleComments(db, row.short_id));
    sendJson(res, 200, { ok: true });
    return true;
  }

  return false;
}
