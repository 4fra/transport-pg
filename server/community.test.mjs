import assert from "node:assert/strict";
import test from "node:test";
import { EventEmitter } from "node:events";
import { injectShortOg } from "./_shortOg.mjs";
import { openDatabase } from "./db.mjs";
import {
  broadcastCommentCreated,
  broadcastCommentDeleted,
  broadcastReaction,
  closeAllLiveClients,
  getLiveClientCount,
  subscribeShortsEvents,
} from "./services/liveEvents.mjs";
import {
  getGuestMode,
  isBanned,
  isDuplicateComment,
  resetRateLimitsForTest,
  setGuestMode,
  validateUserText,
} from "./middleware/guard.mjs";
import { handleTelegramUpdate } from "./services/telegramBot.mjs";
import { generateRecoveryCode, hashPassword, verifyPassword } from "./api/auth.mjs";

test("password hashing and recovery codes work reliably", () => {
  const h = hashPassword("superSecret123");
  assert.equal(verifyPassword("superSecret123", h), true);
  assert.equal(verifyPassword("wrong", h), false);
  const code = generateRecoveryCode();
  assert.match(code, /^TPG-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/);
});

test("spam filter blocks URLs, flood, profanity, and short inputs", () => {
  assert.equal(validateUserText("ok").ok, false);
  assert.equal(validateUserText("Sprawdź https://spam.example").ok, false);
  assert.equal(validateUserText("aaaaaaaaaaaaaaaaaaaa").ok, false);
  assert.equal(validateUserText("Świetny short o rzutach Monge'a!").ok, true);
});

test("guest mode switching, duplicate detection, and telegram moderation actions", async () => {
  resetRateLimitsForTest();
  const db = openDatabase(":memory:");
  const config = { telegramBotToken: "fake", telegramChatId: "12345", publicOrigin: "https://transport.404fra.pl" };
  const shortsIndex = new Map([["ep23_geometria_transformacja", { title: "Cofanie transformacji" }]]);
  const calls = [];
  const mockFetch = async (url, opts) => {
    calls.push({ url, body: JSON.parse(opts.body) });
    return { ok: true, json: async () => ({ ok: true, result: {} }) };
  };

  assert.equal(getGuestMode(db), "open");
  setGuestMode(db, "queue");
  assert.equal(getGuestMode(db), "queue");

  const now = new Date().toISOString();
  const ins = db
    .prepare(
      "INSERT INTO comments (short_id, user_id, author_nick, is_author_badge, body, ip_hash, status, created_at) VALUES (?, NULL, 'Spammer', 0, 'test spamu', 'iphash1234', 'pending', ?)",
    )
    .run("ep23_geometria_transformacja", now);
  const cid = Number(ins.lastInsertRowid);
  assert.equal(isDuplicateComment(db, "iphash1234", "ep23_geometria_transformacja", "test spamu"), true);

  // Unauthorized chat must be ignored
  const unauth = await handleTelegramUpdate(
    { callback_query: { id: "q0", data: `del_c:${cid}`, message: { chat: { id: 99999 }, message_id: 1, text: "x" } } },
    { db, config, shortsIndex, fetchImpl: mockFetch },
  );
  assert.equal(unauth.ignored, true);

  // Authorized admin chat approves comment
  const okRes = await handleTelegramUpdate(
    { callback_query: { id: "q1", data: `ok_c:${cid}`, message: { chat: { id: 12345 }, message_id: 2, text: "c" } } },
    { db, config, shortsIndex, fetchImpl: mockFetch },
  );
  assert.equal(okRes.handled, true);
  assert.equal(db.prepare("SELECT status FROM comments WHERE id = ?").get(cid).status, "visible");

  // Authorized admin chat bans IP & deletes comments
  await handleTelegramUpdate(
    { callback_query: { id: "q2", data: `ban_c:${cid}`, message: { chat: { id: 12345 }, message_id: 3, text: "c" } } },
    { db, config, shortsIndex, fetchImpl: mockFetch },
  );
  assert.equal(isBanned(db, "iphash1234"), true);
  assert.equal(db.prepare("SELECT status FROM comments WHERE id = ?").get(cid).status, "deleted");

  // Admin slash command /mode accounts_only
  await handleTelegramUpdate(
    { message: { chat: { id: 12345 }, text: "/mode accounts_only" } },
    { db, config, shortsIndex, fetchImpl: mockFetch },
  );
  assert.equal(getGuestMode(db), "accounts_only");
  assert.ok(calls.length >= 4);

  // Admin /reply posts Author badge comment
  await handleTelegramUpdate(
    { message: { chat: { id: 12345 }, text: `/reply ${cid} Poprawione w v2!` } },
    { db, config, shortsIndex, fetchImpl: mockFetch },
  );
  const replyRow = db.prepare("SELECT author_nick, is_author_badge, body FROM comments WHERE is_author_badge = 1").get();
  assert.equal(replyRow.author_nick, "Autor");
  assert.equal(replyRow.body, "Poprawione w v2!");
});

test("liveEvents formats SSE frames and cleans up closed clients", () => {
  closeAllLiveClients();
  const req = new EventEmitter();
  const res = new EventEmitter();
  const chunks = [];
  let head = null;
  res.writableEnded = false;
  res.destroyed = false;
  res.writeHead = (code, headers) => { head = { code, headers }; };
  res.write = (chunk) => { chunks.push(chunk); };
  res.end = () => { res.writableEnded = true; };

  subscribeShortsEvents(req, res);
  assert.equal(head.code, 200);
  assert.match(head.headers["Content-Type"], /text\/event-stream/);
  assert.equal(getLiveClientCount(), 1);
  assert.equal(chunks[0], ": connected\n\n");

  broadcastReaction("ep01_logistyka_7w", 3, 1);
  assert.equal(
    chunks[1],
    'event: reaction\ndata: {"shortId":"ep01_logistyka_7w","likes":3,"confused":1}\n\n',
  );

  broadcastCommentCreated("ep01_logistyka_7w", 2, { id: 9, nick: "Kuba", body: "Super" });
  assert.equal(
    chunks[2],
    'event: comment\ndata: {"shortId":"ep01_logistyka_7w","commentCount":2,"comment":{"id":9,"nick":"Kuba","body":"Super"}}\n\n',
  );

  broadcastCommentDeleted("ep01_logistyka_7w", 9, 1);
  assert.equal(
    chunks[3],
    'event: comment_deleted\ndata: {"shortId":"ep01_logistyka_7w","commentId":9,"commentCount":1}\n\n',
  );

  req.emit("close");
  assert.equal(getLiveClientCount(), 0);
  closeAllLiveClients();
});

test("injectShortOg rewrites title, OG, and Twitter tags for shared ?ep= links", () => {
  const sampleHtml = [
    '<title>Shortsy | Transport PG</title>',
    '<meta name="description" content="Old" />',
    '<meta property="og:title" content="Old" />',
    '<meta property="og:description" content="Old" />',
    '<meta property="og:type" content="website" />',
    '<meta property="og:url" content="https://transport.404fra.pl/shorts" />',
    '<meta property="og:image" content="https://transport.404fra.pl/og-default.png?v=5" />',
    '<meta property="og:image:secure_url" content="https://transport.404fra.pl/og-default.png?v=5" />',
    '<meta property="og:image:type" content="image/png" />',
    '<meta property="og:image:width" content="1200" />',
    '<meta property="og:image:height" content="630" />',
    '<meta property="og:image:alt" content="Old" />',
    '<meta name="twitter:title" content="Old" />',
    '<meta name="twitter:description" content="Old" />',
    '<meta name="twitter:image" content="https://transport.404fra.pl/og-default.png?v=5" />',
    '<meta name="twitter:image:alt" content="Old" />',
  ].join("\n");
  const out = injectShortOg(
    sampleHtml,
    {
      id: "ep24_geometria_slady",
      subjectTitle: "Geometria wykreślna",
      title: 'Ślady prostej "H" & V',
      summary: "Jak znaleźć ślady prostej na rzutniach.",
      posterPath: "/media/shorts/s1/ep24_geometria_slady.webp",
    },
    "https://transport.404fra.pl",
  );
  assert.match(out, /<title>Ślady prostej &quot;H&quot; &amp; V \(Geometria wykreślna\) \| Transport PG<\/title>/);
  assert.match(out, /property="og:image" content="https:\/\/transport\.404fra\.pl\/media\/shorts\/s1\/ep24_geometria_slady\.webp"/);
  assert.match(out, /property="og:type" content="video\.other"/);
  assert.match(out, /property="og:url" content="https:\/\/transport\.404fra\.pl\/shorts\/ep24_geometria_slady"/);
});
