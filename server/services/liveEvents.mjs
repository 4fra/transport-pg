const MAX_CLIENTS = 500;
const HEARTBEAT_MS = 25_000;

const clients = new Set();
let heartbeatTimer = null;

function ensureHeartbeat() {
  if (heartbeatTimer !== null) return;
  heartbeatTimer = setInterval(() => {
    if (clients.size === 0) {
      stopHeartbeat();
      return;
    }
    for (const res of clients) {
      if (res.writableEnded || res.destroyed) {
        clients.delete(res);
        continue;
      }
      try {
        res.write(": ping\n\n");
      } catch {
        clients.delete(res);
      }
    }
  }, HEARTBEAT_MS);
  if (typeof heartbeatTimer.unref === "function") {
    heartbeatTimer.unref();
  }
}

function stopHeartbeat() {
  if (heartbeatTimer !== null) {
    clearInterval(heartbeatTimer);
    heartbeatTimer = null;
  }
}

export function subscribeShortsEvents(req, res) {
  if (clients.size >= MAX_CLIENTS) {
    const oldest = clients.values().next().value;
    if (oldest) {
      clients.delete(oldest);
      try {
        oldest.end();
      } catch { /* ignore */ }
    }
  }

  res.writeHead(200, {
    "Content-Type": "text/event-stream; charset=utf-8",
    "Cache-Control": "no-cache, no-transform",
    Connection: "keep-alive",
    "X-Accel-Buffering": "no",
  });
  res.write(": connected\n\n");
  clients.add(res);
  ensureHeartbeat();

  const cleanup = () => {
    clients.delete(res);
    if (clients.size === 0) stopHeartbeat();
  };
  req.on("close", cleanup);
  res.on("close", cleanup);
}

export function broadcastShortsEvent(eventName, payload) {
  if (clients.size === 0) return;
  const frame = `event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const res of clients) {
    if (res.writableEnded || res.destroyed) {
      clients.delete(res);
      continue;
    }
    try {
      res.write(frame);
    } catch {
      clients.delete(res);
    }
  }
}

export function broadcastReaction(shortId, likes, confused) {
  broadcastShortsEvent("reaction", { shortId, likes, confused });
}

export function broadcastCommentCreated(shortId, commentCount, comment) {
  broadcastShortsEvent("comment", { shortId, commentCount, comment });
}

export function broadcastCommentDeleted(shortId, commentId, commentCount) {
  broadcastShortsEvent("comment_deleted", { shortId, commentId, commentCount });
}

export function closeAllLiveClients() {
  stopHeartbeat();
  for (const res of clients) {
    try {
      res.end();
    } catch { /* ignore */ }
  }
  clients.clear();
}

export function getLiveClientCount() {
  return clients.size;
}
