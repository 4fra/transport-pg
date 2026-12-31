import type { ShortSubjectSummary, ShortsProgressCounts } from "./_shortsSubjects.js";

export function renderSubjectChips(
  filtersEl: HTMLElement | null,
  orderedSubjects: ShortSubjectSummary[],
  activeSlug: string,
  onSelect: (slug: string) => void,
) {
  if (!filtersEl) return;
  filtersEl.textContent = "";
  const items = [{ slug: "all", label: "Dla Ciebie" }, ...orderedSubjects];
  for (const s of items) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `shorts-chip${s.slug === activeSlug ? " active" : ""}`;
    btn.dataset.subject = s.slug;
    btn.textContent = s.label;
    btn.addEventListener("click", () => onSelect(s.slug));
    filtersEl.appendChild(btn);
  }
}

export function renderOptsProgress(
  totalEl: HTMLElement | null,
  listEl: HTMLElement | null,
  orderedSubjects: ShortSubjectSummary[],
  counts: ShortsProgressCounts,
  activeSlug: string,
  onSelectSubject: (slug: string) => void,
) {
  if (totalEl) {
    totalEl.textContent = `${counts.totalWatched}/${counts.totalCount}`;
    totalEl.classList.toggle("is-done", counts.totalCount > 0 && counts.totalWatched >= counts.totalCount);
  }
  if (!listEl) return;
  listEl.textContent = "";
  for (const s of orderedSubjects) {
    const entry = counts.bySubject[s.slug] ?? { watched: 0, total: s.total };
    const pct = entry.total > 0 ? Math.min(100, Math.round((entry.watched / entry.total) * 100)) : 0;
    const isDone = entry.total > 0 && entry.watched >= entry.total;

    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `opts-prog-row${s.slug === activeSlug ? " is-active" : ""}${isDone ? " is-done" : ""}`;
    btn.addEventListener("click", () => onSelectSubject(s.slug));

    const meta = document.createElement("div");
    meta.className = "opts-prog-meta";
    const name = document.createElement("span");
    name.textContent = s.label;
    const frac = document.createElement("span");
    frac.className = "mono";
    frac.textContent = `${entry.watched}/${entry.total}`;
    meta.append(name, frac);

    const bar = document.createElement("div");
    bar.className = "opts-prog-bar";
    const fill = document.createElement("i");
    fill.style.width = `${pct}%`;
    bar.appendChild(fill);

    btn.append(meta, bar);
    listEl.appendChild(btn);
  }
}
