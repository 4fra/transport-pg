import { getClientIp, hashIp, sendJson } from "../middleware/guard.mjs";
import { handleAdminRoute } from "./admin.mjs";
import { handleAuthRoute } from "./auth.mjs";
import { handleFeedbackRoute } from "./feedback.mjs";
import { handleShortsRoute } from "./shorts.mjs";

export async function handleApiRequest(req, res, url, { db, config, shortsIndex, fetchImpl = fetch }) {
  const pathname = url.pathname;
  if (!pathname.startsWith("/api/") || pathname === "/api/radar.json") return false;

  const ipHash = hashIp(getClientIp(req), config.serverSecret);
  const ctx = { db, config, shortsIndex, ipHash, fetchImpl };

  try {
    if (await handleAuthRoute(req, res, pathname, ctx)) return true;
    if (await handleShortsRoute(req, res, pathname, ctx)) return true;
    if (await handleFeedbackRoute(req, res, pathname, ctx)) return true;
    if (await handleAdminRoute(req, res, pathname, ctx)) return true;
    sendJson(res, 404, { error: "Nie znaleziono endpointu API." });
    return true;
  } catch (err) {
    const code = Number(err?.statusCode) || 500;
    const msg = code >= 500 ? "Wewnętrzny błąd serwera." : err.message;
    if (code >= 500) console.error("API error:", pathname, err?.message || err);
    sendJson(res, code, { error: msg });
    return true;
  }
}
