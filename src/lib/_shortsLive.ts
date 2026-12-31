import type { CommentView } from "./_shortsComments.js";
import { defaultStat } from "./_shortsState.js";
import type { ShortCrowdStat } from "./shortsFeedEngine.js";

export interface ReactionLiveEvent {
  shortId: string;
  likes: number;
  confused: number;
}

export interface CommentLiveEvent {
  shortId: string;
  commentCount: number;
  comment: CommentView;
}

export interface CommentDeletedLiveEvent {
  shortId: string;
  commentId: number;
  commentCount: number;
}

export interface ShortsLiveHandlers {
  onReaction: (ev: ReactionLiveEvent) => void;
  onComment: (ev: CommentLiveEvent) => void;
  onCommentDeleted: (ev: CommentDeletedLiveEvent) => void;
}

function parseEventData<T>(raw: string): T | null {
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export function connectShortsLive(handlers: ShortsLiveHandlers): () => void {
  if (typeof EventSource === "undefined") return () => {};
  const source = new EventSource("/api/shorts/events");

  source.addEventListener("reaction", (e) => {
    const data = parseEventData<ReactionLiveEvent>((e as MessageEvent).data);
    if (data && data.shortId) handlers.onReaction(data);
  });

  source.addEventListener("comment", (e) => {
    const data = parseEventData<CommentLiveEvent>((e as MessageEvent).data);
    if (data && data.shortId && data.comment) handlers.onComment(data);
  });

  source.addEventListener("comment_deleted", (e) => {
    const data = parseEventData<CommentDeletedLiveEvent>((e as MessageEvent).data);
    if (data && data.shortId && typeof data.commentId === "number") {
      handlers.onCommentDeleted(data);
    }
  });

  const cleanup = () => source.close();
  window.addEventListener("pagehide", cleanup);
  return () => {
    window.removeEventListener("pagehide", cleanup);
    source.close();
  };
}

export function bindShortsLive(opts: {
  feedEl: HTMLElement;
  getCrowdMap: () => Record<string, ShortCrowdStat>;
  setCommentBadge: (shortId: string, count: number) => void;
  onLiveComment: (shortId: string, comment: CommentView) => void;
  onLiveCommentDeleted: (shortId: string, commentId: number) => void;
}) {
  const popStatEl = (sel: string, val: number) => {
    const el = opts.feedEl.querySelector(sel);
    if (!el || el.textContent === String(val)) return;
    el.textContent = String(val);
    const btn = el.closest(".sact-btn");
    btn?.classList.add("is-pop");
    window.setTimeout(() => btn?.classList.remove("is-pop"), 200);
  };

  return connectShortsLive({
    onReaction: ({ shortId, likes, confused }) => {
      const map = opts.getCrowdMap();
      const st = (map[shortId] ||= defaultStat());
      st.likes = likes;
      st.confused = confused;
      popStatEl(`[data-like-count="${shortId}"]`, likes);
      popStatEl(`[data-confused-count="${shortId}"]`, confused);
    },
    onComment: ({ shortId, commentCount, comment }) => {
      opts.setCommentBadge(shortId, commentCount);
      opts.onLiveComment(shortId, comment);
    },
    onCommentDeleted: ({ shortId, commentId, commentCount }) => {
      opts.setCommentBadge(shortId, commentCount);
      opts.onLiveCommentDeleted(shortId, commentId);
    },
  });
}
