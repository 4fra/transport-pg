import { AUTH_NICK_KEY, DEVICE_ID_KEY, GUEST_NICK_KEY } from "./_storageKeys.js";

interface SuggestionItem {
  id: number;
  category: string;
  contextPath: string;
  title: string;
  body: string;
  nick: string;
  isAccount: boolean;
  status: string;
  adminReply: string;
  votes: number;
  myVote: boolean;
  createdAt: string;
}

const CAT_LABELS: Record<string, string> = {
  short: "SHORT",
  podcast: "PODCAST",
  blad: "BŁĄD",
  pomysl: "POMYSŁ",
};

const STATUS_LABELS: Record<string, { label: string; cls: string }> = {
  new: { label: "NOWE", cls: "badge-info" },
  planned: { label: "W PLANACH", cls: "badge-kolokwium" },
  in_progress: { label: "W TRAKCIE", cls: "badge-poprawka" },
  done: { label: "DODANE", cls: "badge-zaliczenie" },
  rejected: { label: "ODRZUCONE", cls: "badge-egzamin" },
};

function getDeviceId(): string {
  try {
    let id = localStorage.getItem(DEVICE_ID_KEY);
    if (!id || id.length < 8) {
      id = `tpg_${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36)}`;
      localStorage.setItem(DEVICE_ID_KEY, id);
    }
    return id;
  } catch {
    return "tpg_anon_fallback";
  }
}

export function initFeedbackPage() {
  const form = document.getElementById("sug-form") as HTMLFormElement | null;
  const ctxInput = document.getElementById("sug-ctx") as HTMLInputElement | null;
  const nickInput = document.getElementById("sug-nick") as HTMLInputElement | null;
  const userBadge = document.getElementById("sug-user-badge");
  const trapInput = document.getElementById("sug-trap") as HTMLInputElement | null;
  const msgEl = document.getElementById("sug-msg");
  const listEl = document.getElementById("sug-list");
  const filterBar = document.getElementById("sug-filters");
  if (!listEl) return;

  const qs = new URLSearchParams(window.location.search);
  const fromParam = qs.get("from");
  if (fromParam && fromParam.startsWith("/") && ctxInput) {
    ctxInput.value = fromParam;
  }
  let loggedInNick: string | null = null;
  function applyAuthUi(nick: string | null) {
    loggedInNick = nick;
    if (nick) {
      if (nickInput) nickInput.hidden = true;
      if (userBadge) {
        userBadge.textContent = `Jako: ${nick}`;
        userBadge.hidden = false;
      }
    } else {
      if (userBadge) userBadge.hidden = true;
      if (nickInput) {
        nickInput.hidden = false;
        try { nickInput.value = localStorage.getItem(GUEST_NICK_KEY) || ""; } catch { /* ignore */ }
      }
    }
  }
  try { applyAuthUi(localStorage.getItem(AUTH_NICK_KEY)); } catch { /* ignore */ }
  window.addEventListener("tpg:auth-change", (e) => {
    const user = (e as CustomEvent<{ nick?: string } | null>).detail;
    applyAuthUi(user?.nick ?? null);
  });
  fetch("/api/auth/me").then((r) => r.json()).then((d) => applyAuthUi(d?.user?.nick ?? null)).catch(() => {});

  let allItems: SuggestionItem[] = [];
  let activeCat = "all";

  const setMsg = (txt: string, isErr = false) => {
    if (!msgEl) return;
    msgEl.textContent = txt;
    msgEl.style.color = isErr ? "var(--danger)" : "var(--ok)";
  };

  function render() {
    if (!listEl) return;
    listEl.textContent = "";
    const filtered = activeCat === "all" ? allItems : allItems.filter((i) => i.category === activeCat);
    if (!filtered.length) {
      const li = document.createElement("li");
      const p = document.createElement("span");
      p.className = "muted";
      p.textContent = "Brak zgłoszeń w tej kategorii.";
      li.appendChild(p);
      listEl.appendChild(li);
      return;
    }

    for (const item of filtered) {
      const li = document.createElement("li");
      li.style.alignItems = "flex-start";

      const voteBtn = document.createElement("button");
      voteBtn.type = "button";
      voteBtn.className = `btn small${item.myVote ? " active" : ""}`;
      voteBtn.style.minWidth = "54px";
      voteBtn.textContent = `+1 (${item.votes})`;
      voteBtn.addEventListener("click", async () => {
        const r = await fetch(`/api/suggestions/${item.id}/vote`, {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-device-id": getDeviceId() },
          body: JSON.stringify({ deviceId: getDeviceId() }),
        });
        if (!r.ok) return;
        const d = await r.json();
        item.votes = d.votes;
        item.myVote = d.myVote;
        render();
      });

      const bodyWrap = document.createElement("div");
      const metaRow = document.createElement("div");
      metaRow.style.cssText = "display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin-bottom:4px;";
      const catB = document.createElement("span");
      catB.className = "badge";
      catB.textContent = CAT_LABELS[item.category] || item.category;
      const stInfo = STATUS_LABELS[item.status] ?? { label: "NOWE", cls: "badge-info" };
      const stB = document.createElement("span");
      stB.className = `badge ${stInfo.cls}`;
      stB.textContent = stInfo.label;
      const who = document.createElement("span");
      who.className = "row-meta";
      who.textContent = `${item.nick}${item.isAccount ? " (konto)" : ""} | ${item.createdAt.slice(0, 10)}`;
      metaRow.append(catB, stB, who);

      const title = document.createElement("strong");
      title.textContent = item.title;
      const desc = document.createElement("div");
      desc.style.cssText = "font-size:0.88rem;margin-top:2px;";
      desc.textContent = item.body;
      bodyWrap.append(metaRow, title, desc);

      if (item.contextPath && item.contextPath.startsWith("/")) {
        const ctxLink = document.createElement("a");
        ctxLink.href = item.contextPath;
        ctxLink.className = "row-meta";
        ctxLink.style.display = "inline-block";
        ctxLink.style.marginTop = "4px";
        ctxLink.textContent = `Dotyczy: ${item.contextPath}`;
        bodyWrap.appendChild(ctxLink);
      }

      if (item.adminReply) {
        const rep = document.createElement("div");
        rep.style.cssText = "margin-top:6px;padding:6px 8px;border-left:2px solid var(--ok);font-size:0.84rem;background:var(--soft);";
        rep.textContent = `Autor: ${item.adminReply}`;
        bodyWrap.appendChild(rep);
      }

      li.append(voteBtn, bodyWrap);
      listEl.appendChild(li);
    }
  }

  async function load() {
    const r = await fetch("/api/suggestions", { headers: { "x-device-id": getDeviceId() } });
    const data = await r.json().catch(() => ({ items: [] }));
    allItems = data.items || [];
    render();
  }

  filterBar?.querySelectorAll<HTMLButtonElement>("[data-cat]").forEach((btn) => {
    btn.addEventListener("click", () => {
      activeCat = btn.dataset.cat || "all";
      filterBar.querySelectorAll("[data-cat]").forEach((b) => b.classList.toggle("active", b === btn));
      render();
    });
  });

  form?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const fd = new FormData(form);
    const nick = loggedInNick ? "" : String(fd.get("nick") || "").trim();
    if (!loggedInNick && nick) {
      try { localStorage.setItem(GUEST_NICK_KEY, nick); } catch { /* ignore */ }
    }
    const r = await fetch("/api/suggestions", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-device-id": getDeviceId() },
      body: JSON.stringify({
        category: fd.get("category"),
        contextPath: fd.get("contextPath"),
        title: fd.get("title"),
        body: fd.get("body"),
        nick,
        website: trapInput?.value || "",
        deviceId: getDeviceId(),
      }),
    });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) { setMsg(data.error || "Nie udało się wysłać.", true); return; }
    form.reset();
    if (ctxInput && fromParam) ctxInput.value = fromParam;
    setMsg("Dodano! Dzięki za feedback.");
    await load();
  });

  void load();
}
