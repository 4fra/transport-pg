import type { ShortItem } from "../schemas/content.js";
import { MODE_LABELS, attachSwipeClose, buildCommentNode } from "./_shortsCommentsView.js";
import { GUEST_NICK_KEY } from "./_storageKeys.js";

export interface CommentView {
  id: number;
  nick: string;
  isAccount: boolean;
  isAuthorBadge: boolean;
  body: string;
  status: "visible" | "pending";
  createdAt: string;
  canDelete?: boolean;
}

export interface CommentsDrawerOpts {
  getDeviceId: () => string;
  getUserNick: () => string | null;
  onCountChange: (shortId: string, delta: number) => void;
  onCountSet: (shortId: string, count: number) => void;
}

export function createCommentsDrawer(opts: CommentsDrawerOpts) {
  const panel = document.getElementById("comments-drawer");
  const handleEl = document.getElementById("cd-handle");
  const headRow = document.getElementById("cd-head-row");
  const backdrop = document.getElementById("comments-backdrop");
  const tagEl = document.getElementById("cd-tag");
  const subjEl = document.getElementById("cd-subj") as HTMLAnchorElement | null;
  const titleEl = document.getElementById("cd-title");
  const mobileTitleEl = document.getElementById("cd-mobile-title");
  const summaryEl = document.getElementById("cd-summary");
  const countEl = document.getElementById("cd-count");
  const modeEl = document.getElementById("cd-mode");
  const listEl = document.getElementById("cd-list");
  const form = document.getElementById("cd-form") as HTMLFormElement | null;
  const nickInput = document.getElementById("cd-nick") as HTMLInputElement | null;
  const bodyInput = document.getElementById("cd-body") as HTMLInputElement | null;
  const sendBtn = document.getElementById("cd-send") as HTMLButtonElement | null;
  const charCountEl = document.getElementById("cd-char-count");
  const trapInput = document.getElementById("cd-trap") as HTMLInputElement | null;
  const msgEl = document.getElementById("cd-msg");
  const closeBtn = document.getElementById("cd-close");

  let activeShort: ShortItem | null = null;
  let loadTimer: number | null = null;
  let isSubmitting = false;

  const setMsg = (txt: string, isErr = false) => {
    if (!msgEl) return;
    msgEl.textContent = txt;
    msgEl.style.color = isErr ? "#ff7b72" : "#7ee787";
  };
  const syncCountFromDom = () => {
    if (countEl && listEl) countEl.textContent = String(listEl.querySelectorAll(".comment-item").length);
  };
  const updateEmptyState = () => {
    if (!listEl) return;
    const hasItems = Boolean(listEl.querySelector(".comment-item"));
    const existingEmpty = listEl.querySelector(".cd-empty");
    if (!hasItems && !existingEmpty) {
      const empty = document.createElement("p");
      empty.className = "cd-empty";
      empty.style.cssText = "font-size:0.84rem;color:#888;margin:10px 0;";
      empty.textContent = "Brak komentarzy.";
      listEl.appendChild(empty);
    } else if (hasItems && existingEmpty) {
      existingEmpty.remove();
    }
  };
  const createCard = (c: CommentView, shortId: string) =>
    buildCommentNode(c, async (card) => {
      const r = await fetch(`/api/shorts/comments/${c.id}`, { method: "DELETE" });
      if (r.ok) {
        card.remove();
        syncCountFromDom();
        updateEmptyState();
        opts.onCountChange(shortId, -1);
      }
    });

  function renderMeta(short: ShortItem, reasonTag: string) {
    if (tagEl) {
      const cls =
        reasonTag === "PILNE" ? "short-tag-pilne"
          : reasonTag === "HIT ROKU" ? "short-tag-hit"
            : reasonTag === "POWTÓRKA" ? "short-tag-powtorka" : "";
      tagEl.className = `short-tag ${cls}`;
      tagEl.textContent = reasonTag;
    }
    if (subjEl) { subjEl.href = `/s1/${short.subjectSlug}`; subjEl.textContent = `${short.subjectTitle} #${short.num} ↗`; }
    if (titleEl) titleEl.textContent = short.title;
    if (mobileTitleEl) mobileTitleEl.textContent = `#${short.num} ${short.title}`;
    if (summaryEl) summaryEl.textContent = short.summary;
  }

  function syncNickField() {
    if (!nickInput) return;
    const userNick = opts.getUserNick();
    if (userNick) { nickInput.value = userNick; nickInput.hidden = true; }
    else {
      nickInput.hidden = false;
      try { nickInput.value = localStorage.getItem(GUEST_NICK_KEY) || ""; } catch { nickInput.value = ""; }
    }
  }

  async function fetchComments(short: ShortItem) {
    try {
      const r = await fetch(`/api/shorts/${encodeURIComponent(short.id)}/comments`);
      const data = await r.json();
      if (activeShort?.id !== short.id || !listEl) return;
      if (modeEl) {
        const note = MODE_LABELS[data.guestMode] || "";
        modeEl.textContent = note;
        modeEl.hidden = !note;
      }
      listEl.textContent = "";
      for (const c of (data.comments || []) as CommentView[]) listEl.appendChild(createCard(c, short.id));
      syncCountFromDom();
      updateEmptyState();
    } catch {
      if (activeShort?.id === short.id) setMsg("Nie udało się pobrać komentarzy.", true);
    }
  }

  function appendLive(shortId: string, comment: CommentView, forceScroll = false) {
    if (!listEl || activeShort?.id !== shortId) return;
    if (listEl.querySelector(`[data-comment-id="${comment.id}"]`)) return;
    const nearBottom = listEl.scrollHeight - listEl.scrollTop - listEl.clientHeight < 64;
    listEl.querySelector(".cd-empty")?.remove();
    const node = createCard(comment, shortId);
    node.classList.add("is-new");
    listEl.appendChild(node);
    window.setTimeout(() => node.classList.remove("is-new"), 1800);
    syncCountFromDom();
    if (forceScroll || nearBottom) listEl.scrollTop = listEl.scrollHeight;
  }

  function removeLive(shortId: string, commentId: number) {
    if (!listEl || activeShort?.id !== shortId) return;
    const el = listEl.querySelector(`[data-comment-id="${commentId}"]`);
    if (!el) return;
    el.remove();
    syncCountFromDom();
    updateEmptyState();
  }

  const updateViewportInset = () => {
    if (!panel || panel.hidden || window.innerWidth >= 1180) return;
    const vv = window.visualViewport;
    if (!vv) return;
    const kb = Math.max(0, window.innerHeight - vv.height - vv.offsetTop);
    panel.style.bottom = kb > 0 ? `${kb}px` : "0px";
    panel.style.maxHeight = `${Math.max(260, vv.height - 44)}px`;
  };

  function close() {
    if (panel) { panel.hidden = true; panel.style.transform = ""; panel.style.bottom = ""; panel.style.maxHeight = ""; }
    if (backdrop) backdrop.hidden = true;
  }

  attachSwipeClose(handleEl, panel, close);
  attachSwipeClose(headRow, panel, close);
  window.visualViewport?.addEventListener("resize", updateViewportInset);
  closeBtn?.addEventListener("click", close);
  backdrop?.addEventListener("click", close);
  bodyInput?.addEventListener("input", () => {
    if (!charCountEl || !bodyInput) return;
    const len = bodyInput.value.length;
    charCountEl.hidden = len < 380;
    charCountEl.textContent = `${len}/500`;
  });

  form?.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!activeShort || !bodyInput || isSubmitting) return;
    const shortId = activeShort.id;
    const nick = (nickInput?.value || "").trim();
    const body = bodyInput.value.trim();
    if (!opts.getUserNick() && nick) { try { localStorage.setItem(GUEST_NICK_KEY, nick); } catch { /* ignore */ } }
    isSubmitting = true;
    if (sendBtn) sendBtn.disabled = true;
    try {
      const r = await fetch(`/api/shorts/${encodeURIComponent(shortId)}/comments`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-device-id": opts.getDeviceId() },
        body: JSON.stringify({ nick, body, website: trapInput?.value || "" }),
      });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) { setMsg(data.error || "Błąd dodawania komentarza.", true); return; }
      bodyInput.value = "";
      if (charCountEl) charCountEl.hidden = true;
      setMsg(data.comment?.status === "pending" ? "Komentarz czeka na akceptację." : "Dodano komentarz.");
      if (data.comment) appendLive(shortId, data.comment, true);
      if (data.comment?.status === "visible" && listEl) opts.onCountSet(shortId, listEl.querySelectorAll(".comment-item").length);
    } catch {
      setMsg("Brak połączenia z serwerem.", true);
    } finally {
      isSubmitting = false;
      if (sendBtn) sendBtn.disabled = false;
    }
  });

  return {
    open(short: ShortItem, reasonTag: string) {
      activeShort = short; renderMeta(short, reasonTag); syncNickField();
      if (loadTimer !== null) window.clearTimeout(loadTimer);
      void fetchComments(short);
      if (panel) panel.hidden = false;
      if (backdrop && window.innerWidth < 1180) backdrop.hidden = false;
      setMsg(""); updateViewportInset();
    },
    close,
    setActive(short: ShortItem, reasonTag: string, immediate = false) {
      activeShort = short; renderMeta(short, reasonTag); syncNickField();
      if (loadTimer !== null) window.clearTimeout(loadTimer);
      if (immediate) void fetchComments(short);
      else loadTimer = window.setTimeout(() => { void fetchComments(short); }, 250);
    },
    onLiveComment: (shortId: string, comment: CommentView) => appendLive(shortId, comment, false),
    onLiveCommentDeleted: (shortId: string, commentId: number) => removeLive(shortId, commentId),
    isDrawerOpen: () => Boolean(panel && !panel.hidden && window.innerWidth < 1180),
  };
}
