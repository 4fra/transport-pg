import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(__dirname, "..");

function loadDotEnvFile(filePath) {
  if (!fs.existsSync(filePath)) return;
  const raw = fs.readFileSync(filePath, "utf8");
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq <= 0) continue;
    const key = trimmed.slice(0, eq).trim();
    let val = trimmed.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (process.env[key] === undefined) {
      process.env[key] = val;
    }
  }
}

loadDotEnvFile(path.join(PROJECT_ROOT, ".env.local"));

let fallbackSecret = null;

export function getConfig() {
  const mediaDir = path.resolve(process.env.MEDIA_DIR || path.join(PROJECT_ROOT, "media"));
  const dataDir = path.resolve(process.env.DATA_DIR || path.join(mediaDir, "_db"));
  if (!fallbackSecret) {
    fallbackSecret = crypto.randomBytes(32).toString("hex");
  }
  return {
    projectRoot: PROJECT_ROOT,
    mediaDir,
    dataDir,
    serverSecret: process.env.SERVER_SECRET || fallbackSecret,
    adminPassword: process.env.ADMIN_PASSWORD || "",
    telegramBotToken: (process.env.TELEGRAM_BOT_TOKEN || "").trim(),
    telegramChatId: (process.env.TELEGRAM_CHAT_ID || "").trim(),
    publicOrigin: (process.env.PUBLIC_ORIGIN || "https://transport.404fra.pl").replace(/\/$/, ""),
  };
}
