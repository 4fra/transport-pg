import { countVisibleComments } from "../api/_shortsHelpers.mjs";
import { getGuestMode, setGuestMode } from "../middleware/guard.mjs";
import { broadcastCommentCreated, broadcastCommentDeleted } from "./liveEvents.mjs";
import { callTelegramApi } from "./telegram.mjs";

export async function handleTelegramUpdate(update, { db, config, shortsIndex, fetchImpl = fetch }) {
  const allowedChatId = String(config.telegramChatId || "");
  if (!allowedChatId) return { ignored: true, reason: "no-chat-id" };

  if (update.callback_query) {
    const cq = update.callback_query;
    const chatId = String(cq.message?.chat?.id ?? "");
    if (chatId !== allowedChatId) return { ignored: true, reason: "unauthorized-chat" };

    const data = String(cq.data || "");
    const messageId = cq.message?.message_id;
    const originalText = cq.message?.text || "";
    let stamp = "";

    if (data.startsWith("del_c:")) {
      const id = Number(data.slice(6));
      const row = db.prepare("SELECT short_id, status FROM comments WHERE id = ?").get(id);
      db.prepare("UPDATE comments SET status = 'deleted' WHERE id = ?").run(id);
      if (row && row.status === "visible") {
        broadcastCommentDeleted(row.short_id, id, countVisibleComments(db, row.short_id));
      }
      stamp = `[USUNIETO #${id}]`;
    } else if (data.startsWith("ok_c:")) {
      const id = Number(data.slice(5));
      const row = db
        .prepare("SELECT id, short_id, user_id, author_nick, is_author_badge, body, status, created_at FROM comments WHERE id = ?")
        .get(id);
      db.prepare("UPDATE comments SET status = 'visible' WHERE id = ?").run(id);
      if (row && row.status !== "visible") {
        broadcastCommentCreated(row.short_id, countVisibleComments(db, row.short_id), {
          id: row.id,
          nick: row.author_nick,
          isAccount: Boolean(row.user_id),
          isAuthorBadge: Boolean(row.is_author_badge),
          body: row.body,
          status: "visible",
          createdAt: row.created_at,
        });
      }
      stamp = `[ZATWIERDZONO #${id}]`;
    } else if (data.startsWith("ban_c:")) {
      const id = Number(data.slice(6));
      const row = db.prepare("SELECT ip_hash FROM comments WHERE id = ?").get(id);
      if (row) {
        const now = new Date().toISOString();
        const removed = db
          .prepare("SELECT id, short_id FROM comments WHERE ip_hash = ? AND status = 'visible'")
          .all(row.ip_hash);
        db.prepare("INSERT OR REPLACE INTO bans (ip_hash, reason, created_at) VALUES (?, ?, ?)").run(row.ip_hash, `TG ban #${id}`, now);
        db.prepare("UPDATE comments SET status = 'deleted' WHERE ip_hash = ?").run(row.ip_hash);
        for (const r of removed) {
          broadcastCommentDeleted(r.short_id, r.id, countVisibleComments(db, r.short_id));
        }
        stamp = `[USUNIETO + ZBANOWANO IP z #${id}]`;
      } else {
        stamp = `[BRAK KOMENTARZA #${id}]`;
      }
    } else if (data === "mode_acc") {
      setGuestMode(db, "accounts_only");
      stamp = "[TRYB KOMENTARZY: TYLKO KONTA]";
    } else if (data.startsWith("sug_planned:")) {
      const id = Number(data.slice(12));
      db.prepare("UPDATE suggestions SET status = 'planned', updated_at = ? WHERE id = ?").run(new Date().toISOString(), id);
      stamp = `[PROPOZYCJA #${id}: W PLANACH]`;
    } else if (data.startsWith("sug_done:")) {
      const id = Number(data.slice(9));
      db.prepare("UPDATE suggestions SET status = 'done', updated_at = ? WHERE id = ?").run(new Date().toISOString(), id);
      stamp = `[PROPOZYCJA #${id}: DODANE]`;
    } else if (data.startsWith("sug_del:")) {
      const id = Number(data.slice(8));
      db.prepare("DELETE FROM suggestions WHERE id = ?").run(id);
      stamp = `[USUNIETO PROPOZYCJE #${id}]`;
    } else {
      return { ignored: true, reason: "unknown-callback" };
    }

    await callTelegramApi(config, "answerCallbackQuery", { callback_query_id: cq.id, text: stamp }, fetchImpl);
    if (messageId) {
      await callTelegramApi(
        config,
        "editMessageText",
        {
          chat_id: allowedChatId,
          message_id: messageId,
          text: `${originalText}\n\n${stamp}`,
          reply_markup: { inline_keyboard: [] },
        },
        fetchImpl,
      );
    }
    return { handled: true, stamp };
  }

  const msg = update.message;
  if (!msg || String(msg.chat?.id ?? "") !== allowedChatId) {
    return { ignored: true, reason: "unauthorized-or-empty" };
  }
  const text = String(msg.text || "").trim();
  if (!text.startsWith("/")) return { ignored: true, reason: "not-command" };

  let replyText = "";
  if (text === "/stats" || text === "/start") {
    const users = db.prepare("SELECT COUNT(*) AS c FROM users").get().c;
    const visC = db.prepare("SELECT COUNT(*) AS c FROM comments WHERE status = 'visible'").get().c;
    const penC = db.prepare("SELECT COUNT(*) AS c FROM comments WHERE status = 'pending'").get().c;
    const openS = db.prepare("SELECT COUNT(*) AS c FROM suggestions WHERE status IN ('new', 'planned', 'in_progress')").get().c;
    const topConf = db
      .prepare(
        "SELECT target_id, COUNT(*) AS c FROM short_reactions WHERE kind = 'confused' GROUP BY target_id ORDER BY c DESC LIMIT 3",
      )
      .all();
    const topLines = topConf.length
      ? topConf.map((r) => `- ${shortsIndex.get(r.target_id)?.title || r.target_id}: ${r.c}x`).join("\n")
      : "- brak";
    replyText = [
      `Transport PG stats`,
      `Konta: ${users}`,
      `Komentarze: ${visC} widocznych, ${penC} w kolejce`,
      `Otwarte propozycje: ${openS}`,
      `Tryb gosci: ${getGuestMode(db)}`,
      `Top "Nie czaje":`,
      topLines,
    ].join("\n");
  } else if (text.startsWith("/mode ")) {
    const mode = text.slice(6).trim();
    if (setGuestMode(db, mode)) {
      replyText = `Tryb komentarzy gosci zmieniony na: ${mode}`;
    } else {
      replyText = "Dozwolone tryby: open | queue | accounts_only | off";
    }
  } else if (text.startsWith("/reply ")) {
    const match = text.match(/^\/reply\s+(\d+)\s+([\s\S]+)$/);
    if (!match) {
      replyText = "Uzycie: /reply <id_komentarza> <tresc>";
    } else {
      const targetId = Number(match[1]);
      const replyBody = match[2].trim().slice(0, 500);
      const target = db.prepare("SELECT short_id FROM comments WHERE id = ?").get(targetId);
      if (!target) {
        replyText = `Nie znaleziono komentarza #${targetId}.`;
      } else {
        const now = new Date().toISOString();
        const res = db
          .prepare(
            "INSERT INTO comments (short_id, user_id, author_nick, is_author_badge, body, ip_hash, status, created_at) VALUES (?, NULL, 'Autor', 1, ?, 'admin-tg', 'visible', ?)",
          )
          .run(target.short_id, replyBody, now);
        const newId = Number(res.lastInsertRowid);
        broadcastCommentCreated(target.short_id, countVisibleComments(db, target.short_id), {
          id: newId,
          nick: "Autor",
          isAccount: false,
          isAuthorBadge: true,
          body: replyBody,
          status: "visible",
          createdAt: now,
        });
        replyText = `Dodano odpowiedz Autora (#${newId}) pod ${target.short_id}.`;
      }
    }
  } else {
    replyText = "Komendy: /stats, /mode <open|queue|accounts_only|off>, /reply <id> <tresc>";
  }

  await callTelegramApi(config, "sendMessage", { chat_id: allowedChatId, text: replyText }, fetchImpl);
  return { handled: true, replyText };
}

export function startTelegramBot({ db, config, shortsIndex }) {
  if (!config.telegramBotToken || !config.telegramChatId) {
    return { stop() {} };
  }
  const ac = new AbortController();
  let offset = 0;

  async function loop() {
    while (!ac.signal.aborted) {
      try {
        const url = `https://api.telegram.org/bot${config.telegramBotToken}/getUpdates?timeout=25&offset=${offset}&allowed_updates=${encodeURIComponent('["message","callback_query"]')}`;
        const res = await fetch(url, { signal: ac.signal });
        const data = await res.json().catch(() => ({}));
        if (data.ok && Array.isArray(data.result)) {
          for (const upd of data.result) {
            offset = Math.max(offset, (upd.update_id || 0) + 1);
            await handleTelegramUpdate(upd, { db, config, shortsIndex }).catch((e) => {
              console.error("telegram update error:", e?.message || e);
            });
          }
        } else {
          await new Promise((r) => setTimeout(r, 3000));
        }
      } catch (err) {
        if (ac.signal.aborted) break;
        await new Promise((r) => setTimeout(r, 4000));
      }
    }
  }

  loop();
  return {
    stop() {
      ac.abort();
    },
  };
}
