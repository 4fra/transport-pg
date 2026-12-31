function mkBtn(label: string, cls: string, onClick: () => void): HTMLButtonElement {
  const b = document.createElement("button");
  b.type = "button";
  b.className = `btn small ${cls}`.trim();
  b.textContent = label;
  b.addEventListener("click", onClick);
  return b;
}

export function renderCommentsList(
  el: HTMLElement,
  comments: Array<{ id: number; shortTitle: string; short_id: string; author_nick: string; user_id: number | null; body: string; ip_hash: string; status: string; created_at: string }>,
  refresh: () => void,
  setMsg: (t: string, err?: boolean) => void,
) {
  el.textContent = "";
  for (const c of comments) {
    if (c.status === "deleted") continue;
    const li = document.createElement("li");
    li.style.cssText = "flex-direction:column;align-items:stretch;gap:6px;";
    const head = document.createElement("div");
    head.className = "row-meta";
    head.textContent = `#${c.id} | ${c.status.toUpperCase()} | ${c.shortTitle} (${c.short_id}) | ${c.author_nick}${c.user_id ? " [konto]" : " [gość]"} | ip:${c.ip_hash.slice(0, 8)} | ${c.created_at.slice(5, 16).replace("T", " ")}`;
    const body = document.createElement("div");
    body.style.fontSize = "0.9rem";
    body.textContent = c.body;
    const actions = document.createElement("div");
    actions.style.cssText = "display:flex;gap:6px;flex-wrap:wrap;";
    if (c.status === "pending") {
      actions.appendChild(mkBtn("Zatwierdź", "primary", async () => {
        await fetch(`/api/admin/comments/${c.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "approve" }) });
        refresh();
      }));
    }
    actions.appendChild(mkBtn("Odpowiedz jako Autor", "", async () => {
      const txt = window.prompt(`Odpowiedź pod komentarzem #${c.id}:`);
      if (!txt || txt.trim().length < 2) return;
      const r = await fetch(`/api/admin/comments/${c.id}/reply`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ body: txt.trim() }) });
      setMsg(r.ok ? "Dodano odpowiedź Autora." : "Błąd odpowiedzi.", !r.ok);
      refresh();
    }));
    actions.appendChild(mkBtn("Usuń", "", async () => {
      await fetch(`/api/admin/comments/${c.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "delete" }) });
      refresh();
    }));
    if (!c.ip_hash.startsWith("admin-")) {
      actions.appendChild(mkBtn("Usuń + Ban IP", "", async () => {
        await fetch("/api/admin/ban", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ipHash: c.ip_hash, reason: `Ban z komentarza #${c.id}`, deleteAllComments: true }) });
        setMsg(`Zbanowano ip:${c.ip_hash.slice(0, 8)} i usunięto jego komentarze.`);
        refresh();
      }));
    }
    li.append(head, body, actions);
    el.appendChild(li);
  }
  if (!el.children.length) {
    const li = document.createElement("li");
    li.textContent = "Brak aktywnych komentarzy.";
    el.appendChild(li);
  }
}

export function renderSuggestionsList(
  el: HTMLElement,
  items: Array<{ id: number; category: string; title: string; body: string; author_nick: string; votes: number; status: string; admin_reply: string; context_path: string }>,
  refresh: () => void,
) {
  el.textContent = "";
  for (const s of items) {
    const li = document.createElement("li");
    li.style.cssText = "flex-direction:column;align-items:stretch;gap:6px;";
    const head = document.createElement("div");
    head.className = "row-meta";
    head.textContent = `#${s.id} | +${s.votes} | ${s.category} | ${s.status} | ${s.author_nick}${s.context_path ? ` | ${s.context_path}` : ""}`;
    const title = document.createElement("strong");
    title.textContent = s.title;
    const body = document.createElement("div");
    body.style.fontSize = "0.88rem";
    body.textContent = s.body;
    const actions = document.createElement("div");
    actions.style.cssText = "display:flex;gap:6px;flex-wrap:wrap;align-items:center;";
    const sel = document.createElement("select");
    sel.className = "btn small";
    for (const st of ["new", "planned", "in_progress", "done", "rejected"]) {
      const opt = document.createElement("option");
      opt.value = st;
      opt.textContent = st;
      if (s.status === st) opt.selected = true;
      sel.appendChild(opt);
    }
    sel.addEventListener("change", async () => {
      await fetch(`/api/admin/suggestions/${s.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status: sel.value }) });
      refresh();
    });
    actions.appendChild(sel);
    actions.appendChild(mkBtn("Odpowiedź", "", async () => {
      const txt = window.prompt("Publiczna odpowiedź Autora:", s.admin_reply || "");
      if (txt === null) return;
      await fetch(`/api/admin/suggestions/${s.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ adminReply: txt }) });
      refresh();
    }));
    actions.appendChild(mkBtn("Usuń", "", async () => {
      await fetch(`/api/admin/suggestions/${s.id}`, { method: "DELETE" });
      refresh();
    }));
    li.append(head, title, body, actions);
    el.appendChild(li);
  }
}

export function renderRadarTable(
  tbody: HTMLElement,
  items: Array<{ num: number; id: string; subject: string; title: string; likes: number; confused: number; comments: number; views: number; completionPct: number; fastSkipPct: number }>,
) {
  tbody.textContent = "";
  for (const r of items) {
    const tr = document.createElement("tr");
    const cells = [
      `#${r.num}`,
      r.title,
      r.subject,
      String(r.confused),
      String(r.likes),
      String(r.comments),
      String(r.views),
      `${r.completionPct}%`,
      `${r.fastSkipPct}%`,
    ];
    for (const c of cells) {
      const td = document.createElement("td");
      td.style.cssText = "padding:6px 8px;border-top:1px solid var(--line);font-size:0.82rem;";
      td.textContent = c;
      tr.appendChild(td);
    }
    tbody.appendChild(tr);
  }
}
