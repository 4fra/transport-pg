import { renderCommentsList, renderRadarTable, renderSuggestionsList } from "./_adminTabs.js";

export function initAdminPage() {
  const loginCard = document.getElementById("adm-login-card");
  const panel = document.getElementById("adm-panel");
  const loginForm = document.getElementById("adm-login-form") as HTMLFormElement | null;
  const loginMsg = document.getElementById("adm-login-msg");
  const msgEl = document.getElementById("adm-msg");
  const statsEl = document.getElementById("adm-stats");
  const modeSel = document.getElementById("adm-guest-mode") as HTMLSelectElement | null;
  const commList = document.getElementById("adm-comments-list");
  const sugList = document.getElementById("adm-suggestions-list");
  const bansList = document.getElementById("adm-bans-list");
  const radarBody = document.getElementById("adm-radar-body");
  const chList = document.getElementById("adm-changelog-list");
  const chForm = document.getElementById("adm-changelog-form") as HTMLFormElement | null;
  const tgTestBtn = document.getElementById("adm-tg-test");
  const logoutBtn = document.getElementById("adm-logout");
  const tabBtns = document.querySelectorAll<HTMLButtonElement>("[data-adm-tab]");
  const tabPanels = document.querySelectorAll<HTMLElement>("[data-adm-panel]");

  const setMsg = (txt: string, isErr = false) => {
    if (!msgEl) return;
    msgEl.textContent = txt;
    msgEl.style.color = isErr ? "var(--danger)" : "var(--ok)";
  };

  async function refresh() {
    const r = await fetch("/api/admin/overview");
    if (r.status === 401) {
      if (loginCard) loginCard.hidden = false;
      if (panel) panel.hidden = true;
      return;
    }
    const data = await r.json();
    if (loginCard) loginCard.hidden = true;
    if (panel) panel.hidden = false;
    if (modeSel) modeSel.value = data.guestMode || "open";
    if (statsEl) {
      const s = data.stats || {};
      statsEl.textContent = `Konta: ${s.users} | Komentarze: ${s.commentsVisible} wid. / ${s.commentsPending} kol. | Propozycje otwarte: ${s.suggestionsOpen} | Bany: ${s.bans} | Telegram: ${s.telegramConfigured ? "OK" : s.telegramTokenPresent ? "brak CHAT_ID" : "brak tokena"}`;
    }
    if (commList) renderCommentsList(commList, data.comments || [], () => { void refresh(); }, setMsg);
    if (sugList) renderSuggestionsList(sugList, data.suggestions || [], () => { void refresh(); });
    if (bansList) {
      bansList.textContent = "";
      for (const b of data.bans || []) {
        const li = document.createElement("li");
        const span = document.createElement("span");
        span.className = "row-meta";
        span.textContent = `${b.ip_hash.slice(0, 12)} | ${b.reason} | ${b.created_at.slice(0, 10)}`;
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "btn small";
        btn.textContent = "Odbanuj";
        btn.addEventListener("click", async () => {
          await fetch(`/api/admin/bans/${b.ip_hash}`, { method: "DELETE" });
          void refresh();
        });
        li.append(span, btn);
        bansList.appendChild(li);
      }
    }
    if (chList) {
      chList.textContent = "";
      for (const e of data.changelog || []) {
        const li = document.createElement("li");
        const span = document.createElement("span");
        span.textContent = `[${e.tag}] ${e.date} ${e.text}`;
        const del = document.createElement("button");
        del.type = "button";
        del.className = "btn small";
        del.textContent = "Usuń";
        del.addEventListener("click", async () => {
          await fetch(`/api/admin/changelog/${e.id}`, { method: "DELETE" });
          void refresh();
        });
        li.append(span, del);
        chList.appendChild(li);
      }
    }
    const rr = await fetch("/api/admin/shorts-radar");
    if (rr.ok && radarBody) {
      const rd = await rr.json();
      renderRadarTable(radarBody, rd.items || []);
    }
  }

  tabBtns.forEach((b) => {
    b.addEventListener("click", () => {
      const target = b.dataset.admTab;
      tabBtns.forEach((x) => x.classList.toggle("active", x === b));
      tabPanels.forEach((p) => { p.hidden = p.dataset.admPanel !== target; });
    });
  });

  loginForm?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const fd = new FormData(loginForm);
    const r = await fetch("/api/admin/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password: fd.get("password") }),
    });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) {
      if (loginMsg) loginMsg.textContent = d.error || "Błąd logowania.";
      return;
    }
    void refresh();
  });

  modeSel?.addEventListener("change", async () => {
    const r = await fetch("/api/admin/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ guestCommentsMode: modeSel.value }),
    });
    setMsg(r.ok ? `Zmieniono tryb gości na: ${modeSel.value}` : "Błąd zapisu trybu.", !r.ok);
  });

  chForm?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const fd = new FormData(chForm);
    const r = await fetch("/api/admin/changelog", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ tag: fd.get("tag"), text: fd.get("text"), href: fd.get("href") }),
    });
    if (r.ok) { chForm.reset(); setMsg("Dodano wpis do changeloga."); void refresh(); }
    else setMsg("Błąd dodawania wpisu.", true);
  });

  tgTestBtn?.addEventListener("click", async () => {
    const r = await fetch("/api/admin/telegram-test", { method: "POST" });
    const d = await r.json().catch(() => ({}));
    setMsg(r.ok ? "Wysłano test na Telegram!" : d.error || "Błąd Telegrama.", !r.ok);
  });

  logoutBtn?.addEventListener("click", async () => {
    await fetch("/api/admin/logout", { method: "POST" });
    void refresh();
  });

  void refresh();
}
