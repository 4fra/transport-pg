import type { CommentView } from "./_shortsComments.js";

export const MODE_LABELS: Record<string, string> = {
  queue: "Komentarze gości czekają na akceptację.",
  accounts_only: "Komentarze tylko dla zalogowanych.",
  off: "Komentarze są tymczasowo wyłączone.",
};

export function formatCommentTime(iso: string): string {
  const ts = Date.parse(iso);
  if (Number.isNaN(ts)) return "";
  const diffSec = Math.floor((Date.now() - ts) / 1000);
  if (diffSec < 60) return "teraz";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} min`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr} godz.`;
  return new Intl.DateTimeFormat("pl-PL", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(ts)).replace(",", "");
}

export function buildCommentNode(
  c: CommentView,
  onDelete: (card: HTMLElement) => void,
): HTMLElement {
  const card = document.createElement("div");
  card.className = "comment-item";
  card.dataset.commentId = String(c.id);
  const head = document.createElement("div");
  head.className = "comment-head";

  const author = document.createElement("strong");
  author.textContent = c.nick;
  head.appendChild(author);

  if (c.isAuthorBadge) {
    const b = document.createElement("span");
    b.className = "badge badge-tier-s";
    b.textContent = "AUTOR";
    head.appendChild(b);
  } else if (!c.isAccount) {
    const g = document.createElement("span");
    g.className = "comment-guest-lbl";
    g.textContent = "gość";
    head.appendChild(g);
  }
  if (c.status === "pending") {
    const p = document.createElement("span");
    p.className = "badge badge-poprawka";
    p.textContent = "OCZEKUJE";
    head.appendChild(p);
  }
  const when = document.createElement("span");
  when.textContent = formatCommentTime(c.createdAt);
  head.appendChild(when);

  if (c.canDelete) {
    const del = document.createElement("button");
    del.type = "button";
    del.className = "shorts-chip";
    del.style.cssText = "margin-left:auto;height:22px;padding:0 6px;font-size:0.7rem;";
    del.textContent = "Usuń";
    del.addEventListener("click", () => onDelete(card));
    head.appendChild(del);
  }
  const body = document.createElement("div");
  body.className = "comment-body";
  body.textContent = c.body;
  card.append(head, body);
  return card;
}

export function attachSwipeClose(
  el: HTMLElement | null,
  panel: HTMLElement | null,
  onClose: () => void,
) {
  if (!el || !panel) return;
  let startY: number | null = null;
  let deltaY = 0;
  el.addEventListener("touchstart", (e) => {
    if (window.innerWidth >= 1180) return;
    startY = e.touches[0]?.clientY ?? null;
    deltaY = 0;
  }, { passive: true });
  el.addEventListener("touchmove", (e) => {
    if (startY === null || window.innerWidth >= 1180) return;
    deltaY = Math.max(0, (e.touches[0]?.clientY ?? startY) - startY);
    if (deltaY > 0) panel.style.transform = `translateY(${deltaY}px)`;
  }, { passive: true });
  el.addEventListener("touchend", () => {
    if (startY === null) return;
    startY = null;
    if (deltaY > 70) onClose();
    else panel.style.transform = "";
  });
}
