import { SYNC_META_KEY, isSyncableKey, mergeSyncPayloads, type SyncMeta } from "./_syncMerge.js";
import { AUTH_NICK_KEY } from "./_storageKeys.js";

declare global {
  interface Window {
    __tpgSyncHooked?: boolean;
  }
}

function readSyncableLocalKeys(): Record<string, string> {
  const keys: Record<string, string> = {};
  for (let i = 0; i < localStorage.length; i += 1) {
    const k = localStorage.key(i);
    if (!k || !isSyncableKey(k)) continue;
    const v = localStorage.getItem(k);
    if (v !== null) keys[k] = v;
  }
  return keys;
}

function formatSyncTime(ms: number): string {
  return new Intl.DateTimeFormat("pl-PL", {
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(ms));
}

export function initAccountModal() {
  const openBtn = document.getElementById("acc-open-btn");
  const dialog = document.getElementById("acc-dialog") as HTMLDialogElement | null;
  const closeBtn = document.getElementById("acc-close-btn");
  const statusEl = document.getElementById("acc-status");
  const syncMetaEl = document.getElementById("acc-sync-meta");
  const guestView = document.getElementById("acc-guest-view");
  const userView = document.getElementById("acc-user-view");
  const recoveryBox = document.getElementById("acc-recovery-box");
  const recoveryCodeEl = document.getElementById("acc-recovery-code");
  const copyBtn = document.getElementById("acc-copy-recovery");
  const nickLabel = document.getElementById("acc-user-nick");
  const syncBtn = document.getElementById("acc-sync-btn");
  const logoutBtn = document.getElementById("acc-logout-btn");
  const tabBtns = dialog?.querySelectorAll<HTMLButtonElement>("[data-acc-tab]");
  const panels = dialog?.querySelectorAll<HTMLElement>("[data-acc-panel]");
  const loginForm = document.getElementById("acc-login-form") as HTMLFormElement | null;
  const regForm = document.getElementById("acc-reg-form") as HTMLFormElement | null;
  const recForm = document.getElementById("acc-rec-form") as HTMLFormElement | null;
  if (!openBtn || !dialog) return;

  const rawSetItem = Storage.prototype.setItem;
  const rawRemoveItem = Storage.prototype.removeItem;
  let isLoggedIn = false;
  let isApplyingSync = false;
  let pushTimer: number | null = null;
  let lastPullAt = 0;
  let dirtySincePush = false;

  const readMeta = (): SyncMeta => {
    try {
      const parsed = JSON.parse(localStorage.getItem(SYNC_META_KEY) || "{}");
      return { dirtyAt: Number(parsed.dirtyAt || 0), syncedAt: Number(parsed.syncedAt || 0) };
    } catch {
      return { dirtyAt: 0, syncedAt: 0 };
    }
  };
  const writeMeta = (patch: Partial<SyncMeta>) => {
    try {
      const next = { ...readMeta(), ...patch };
      rawSetItem.call(localStorage, SYNC_META_KEY, JSON.stringify(next));
    } catch { /* ignore */ }
  };
  const setMetaLabel = (ms: number) => {
    if (syncMetaEl) syncMetaEl.textContent = `Auto-sync aktywny (ostatnio ${formatSyncTime(ms)})`;
  };
  const setMsg = (txt: string, isErr = false) => {
    if (!statusEl) return;
    statusEl.textContent = txt;
    statusEl.style.color = isErr ? "var(--danger)" : "var(--ok)";
  };
  const showTab = (name: string) => {
    tabBtns?.forEach((b) => b.classList.toggle("active", b.dataset.accTab === name));
    panels?.forEach((p) => { p.hidden = p.dataset.accPanel !== name; });
    setMsg("");
  };

  async function pushOnly(keepalive = false) {
    if (!isLoggedIn) return;
    if (pushTimer !== null) {
      window.clearTimeout(pushTimer);
      pushTimer = null;
    }
    const keys = readSyncableLocalKeys();
    const sentDirtyAt = readMeta().dirtyAt;
    try {
      const r = await fetch("/api/sync", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ keys }),
        keepalive,
      });
      if (!r.ok) return;
      const data = await r.json().catch(() => ({}));
      const syncedAt = data.updatedAt ? Date.parse(data.updatedAt) || Date.now() : Date.now();
      writeMeta({ syncedAt });
      if (readMeta().dirtyAt <= sentDirtyAt) dirtySincePush = false;
      setMetaLabel(syncedAt);
    } catch { /* retry on next change or tab hide */ }
  }

  function schedulePush() {
    if (pushTimer !== null) window.clearTimeout(pushTimer);
    pushTimer = window.setTimeout(() => {
      pushTimer = null;
      void pushOnly(false);
    }, 3500);
  }

  if (!window.__tpgSyncHooked) {
    window.__tpgSyncHooked = true;
    const onLocalMutate = (storage: Storage, key: string) => {
      if (storage !== window.localStorage || isApplyingSync || !isSyncableKey(key)) return;
      writeMeta({ dirtyAt: Date.now() });
      dirtySincePush = true;
      if (isLoggedIn) schedulePush();
    };
    Storage.prototype.setItem = function (key: string, value: string) {
      rawSetItem.call(this, key, value);
      onLocalMutate(this, String(key));
    };
    Storage.prototype.removeItem = function (key: string) {
      rawRemoveItem.call(this, key);
      onLocalMutate(this, String(key));
    };
  }

  async function pullAndPushSync(silent = false) {
    try {
      const r = await fetch("/api/sync");
      if (!r.ok) return;
      lastPullAt = Date.now();
      const data = await r.json();
      const remoteKeys = (data.keys || {}) as Record<string, string>;
      const remoteUpdatedAtMs = data.updatedAt ? Date.parse(data.updatedAt) || 0 : 0;
      const meta = readMeta();
      const result = mergeSyncPayloads({
        localKeys: readSyncableLocalKeys(),
        remoteKeys,
        localDirtyAtMs: meta.dirtyAt,
        remoteUpdatedAtMs,
      });

      if (result.changedLocalKeys.length > 0) {
        isApplyingSync = true;
        try {
          for (const k of result.changedLocalKeys) {
            rawSetItem.call(localStorage, k, result.merged[k]!);
          }
        } finally {
          isApplyingSync = false;
        }
        window.dispatchEvent(new CustomEvent("tpg:sync-applied"));
      }

      if (result.needsPush || !silent) {
        const put = await fetch("/api/sync", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ keys: result.merged }),
        });
        if (!put.ok) throw new Error("push failed");
        const putData = await put.json().catch(() => ({}));
        const syncedAt = putData.updatedAt ? Date.parse(putData.updatedAt) || Date.now() : Date.now();
        writeMeta({ syncedAt });
        dirtySincePush = false;
        setMetaLabel(syncedAt);
      } else {
        const syncedAt = remoteUpdatedAtMs || Date.now();
        writeMeta({ syncedAt });
        dirtySincePush = false;
        setMetaLabel(syncedAt);
      }
      if (!silent) setMsg(`Zsynchronizowano ${Object.keys(result.merged).length} sekcji postępu.`);
    } catch {
      if (!silent) setMsg("Błąd synchronizacji.", true);
    }
  }

  function applyUser(user: { nick: string } | null) {
    if (!openBtn) return;
    isLoggedIn = Boolean(user);
    if (user) {
      openBtn.textContent = user.nick;
      try { rawSetItem.call(localStorage, AUTH_NICK_KEY, user.nick); } catch { /* ignore */ }
      if (guestView) guestView.hidden = true;
      if (userView) userView.hidden = false;
      if (nickLabel) nickLabel.textContent = user.nick;
      void pullAndPushSync(true);
    } else {
      if (pushTimer !== null) { window.clearTimeout(pushTimer); pushTimer = null; }
      dirtySincePush = false;
      openBtn.textContent = "Konto";
      try { rawRemoveItem.call(localStorage, AUTH_NICK_KEY); } catch { /* ignore */ }
      if (guestView) guestView.hidden = false;
      if (userView) userView.hidden = true;
    }
    window.dispatchEvent(new CustomEvent("tpg:auth-change", { detail: user }));
  }

  openBtn.addEventListener("click", () => { setMsg(""); dialog.showModal(); });
  closeBtn?.addEventListener("click", () => dialog.close());
  tabBtns?.forEach((b) => b.addEventListener("click", () => showTab(b.dataset.accTab || "login")));
  copyBtn?.addEventListener("click", () => {
    const code = recoveryCodeEl?.textContent || "";
    if (!code) return;
    navigator.clipboard?.writeText(code).catch(() => {});
    setMsg("Skopiowano kod odzyskiwania.");
  });

  loginForm?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const fd = new FormData(loginForm);
    const r = await fetch("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ nick: fd.get("nick"), password: fd.get("password") }),
    });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) { setMsg(data.error || "Błąd logowania.", true); return; }
    applyUser(data.user);
    setMsg("Zalogowano i zsynchronizowano postęp.");
  });

  regForm?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const fd = new FormData(regForm);
    const r = await fetch("/api/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ nick: fd.get("nick"), password: fd.get("password") }),
    });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) { setMsg(data.error || "Błąd rejestracji.", true); return; }
    if (recoveryBox && recoveryCodeEl && data.recoveryCode) {
      recoveryCodeEl.textContent = data.recoveryCode;
      recoveryBox.hidden = false;
    }
    applyUser(data.user);
    setMsg("Konto utworzone. Zapisz kod odzyskiwania poniżej.");
  });

  recForm?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const fd = new FormData(recForm);
    const r = await fetch("/api/auth/recover", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ nick: fd.get("nick"), recoveryCode: fd.get("recoveryCode"), newPassword: fd.get("newPassword") }),
    });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) { setMsg(data.error || "Błąd odzyskiwania.", true); return; }
    if (recoveryBox && recoveryCodeEl && data.recoveryCode) {
      recoveryCodeEl.textContent = data.recoveryCode;
      recoveryBox.hidden = false;
    }
    applyUser(data.user);
    setMsg("Hasło zmienione. Zapisz nowy kod odzyskiwania.");
  });

  syncBtn?.addEventListener("click", () => { void pullAndPushSync(false); });
  logoutBtn?.addEventListener("click", async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    if (recoveryBox) recoveryBox.hidden = true;
    applyUser(null);
    setMsg("Wylogowano.");
  });

  const flushIfDirty = () => { if (isLoggedIn && dirtySincePush) void pushOnly(true); };
  const pullIfStale = () => { if (isLoggedIn && Date.now() - lastPullAt > 30_000) void pullAndPushSync(true); };

  fetch("/api/auth/me").then((r) => r.json()).then((d) => applyUser(d.user || null)).catch(() => {});
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") flushIfDirty();
    else if (document.visibilityState === "visible") pullIfStale();
  });
  window.addEventListener("pagehide", flushIfDirty);
  window.addEventListener("focus", pullIfStale);
}
