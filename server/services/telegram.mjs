function buildApiUrl(token, method) {
  return `https://api.telegram.org/bot${token}/${method}`;
}

export async function callTelegramApi(config, method, payload, fetchImpl = fetch) {
  if (!config.telegramBotToken) return { ok: false, error: "Brak TELEGRAM_BOT_TOKEN" };
  try {
    const res = await fetchImpl(buildApiUrl(config.telegramBotToken, method), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(4000),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) {
      return { ok: false, error: data.description || `HTTP ${res.status}` };
    }
    return { ok: true, result: data.result };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Telegram error" };
  }
}

export function notifyTelegram(config, text, inlineKeyboard = null, fetchImpl = fetch) {
  if (!config.telegramBotToken || !config.telegramChatId) return Promise.resolve({ ok: false, skipped: true });
  const payload = {
    chat_id: config.telegramChatId,
    text,
    disable_web_page_preview: true,
  };
  if (inlineKeyboard && inlineKeyboard.length > 0) {
    payload.reply_markup = { inline_keyboard: inlineKeyboard };
  }
  return callTelegramApi(config, "sendMessage", payload, fetchImpl).catch(() => ({ ok: false }));
}

export function notifyNewComment(config, comment, shortTitle, fetchImpl = fetch) {
  const who = comment.user_id ? "Konto" : "Gość";
  const statusTag = comment.status === "pending" ? " [KOLEJKA]" : "";
  const text = [
    `[KOMENTARZ #${comment.id}]${statusTag}`,
    `Short: ${shortTitle || comment.short_id} (${comment.short_id})`,
    `Autor: ${comment.author_nick} (${who})`,
    `Tresc: ${comment.body}`,
    `Admin: ${config.publicOrigin}/admin`,
  ].join("\n");

  const row1 = [];
  if (comment.status === "pending") {
    row1.push({ text: "Zatwierdz", callback_data: `ok_c:${comment.id}` });
  }
  row1.push({ text: "Usun", callback_data: `del_c:${comment.id}` });
  row1.push({ text: "Usun + Ban IP", callback_data: `ban_c:${comment.id}` });

  const row2 = [{ text: "Tryb: Tylko konta", callback_data: "mode_acc" }];
  return notifyTelegram(config, text, [row1, row2], fetchImpl);
}

export function notifyNewSuggestion(config, sug, fetchImpl = fetch) {
  const text = [
    `[PROPOZYCJA #${sug.id}] (${sug.category})`,
    `Autor: ${sug.author_nick}`,
    sug.context_path ? `Kontekst: ${sug.context_path}` : "",
    `Tytul: ${sug.title}`,
    `Opis: ${sug.body}`,
    `Admin: ${config.publicOrigin}/admin`,
  ]
    .filter(Boolean)
    .join("\n");

  const kb = [
    [
      { text: "W planach", callback_data: `sug_planned:${sug.id}` },
      { text: "Dodane", callback_data: `sug_done:${sug.id}` },
      { text: "Usun", callback_data: `sug_del:${sug.id}` },
    ],
  ];
  return notifyTelegram(config, text, kb, fetchImpl);
}

export function notifyQualityAlert(config, shortId, shortTitle, confusedCount, fetchImpl = fetch) {
  const text = [
    "[ALERT JAKOSCI SHORTSA]",
    `Short: ${shortTitle || shortId} (${shortId})`,
    `Liczba "Nie czaje": ${confusedCount}`,
    `Sprawdz: ${config.publicOrigin}/admin`,
  ].join("\n");
  return notifyTelegram(config, text, null, fetchImpl);
}

export async function sendTestTelegram(config, fetchImpl = fetch) {
  if (!config.telegramBotToken || !config.telegramChatId) {
    return { ok: false, error: "Ustaw TELEGRAM_BOT_TOKEN i TELEGRAM_CHAT_ID (wyslij /start do bota)." };
  }
  return callTelegramApi(
    config,
    "sendMessage",
    {
      chat_id: config.telegramChatId,
      text: `Test moderacji Transport PG OK.\nKomendy: /stats, /mode <open|queue|accounts_only|off>, /reply <id> <tresc>`,
    },
    fetchImpl,
  );
}
