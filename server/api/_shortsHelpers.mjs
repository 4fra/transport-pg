export function countVisibleComments(db, shortId) {
  return db
    .prepare("SELECT COUNT(*) AS c FROM comments WHERE short_id = ? AND status = 'visible'")
    .get(shortId).c;
}

export function buildSummaryMap(db, actorKey) {
  const map = {};
  const ensure = (id) => {
    if (!map[id]) {
      map[id] = {
        likes: 0,
        confused: 0,
        comments: 0,
        views: 0,
        completions: 0,
        fastSkips: 0,
        rewatches: 0,
        myLike: false,
        myConfused: false,
      };
    }
    return map[id];
  };

  for (const r of db.prepare("SELECT target_id, kind, COUNT(*) AS c FROM short_reactions GROUP BY target_id, kind").all()) {
    const item = ensure(r.target_id);
    if (r.kind === "like") item.likes = r.c;
    if (r.kind === "confused") item.confused = r.c;
  }
  if (actorKey) {
    for (const r of db.prepare("SELECT target_id, kind FROM short_reactions WHERE actor_key = ?").all(actorKey)) {
      const item = ensure(r.target_id);
      if (r.kind === "like") item.myLike = true;
      if (r.kind === "confused") item.myConfused = true;
    }
  }
  for (const r of db.prepare("SELECT short_id, COUNT(*) AS c FROM comments WHERE status = 'visible' GROUP BY short_id").all()) {
    ensure(r.short_id).comments = r.c;
  }
  for (const m of db.prepare("SELECT short_id, views, completions, fast_skips, rewatches FROM short_metrics").all()) {
    const item = ensure(m.short_id);
    item.views = m.views;
    item.completions = m.completions;
    item.fastSkips = m.fast_skips;
    item.rewatches = m.rewatches;
  }
  return map;
}

export function buildShortsRadarRows(db, shortsIndex) {
  const rows = [];
  const reacts = new Map();
  for (const r of db.prepare("SELECT target_id, kind, COUNT(*) AS c FROM short_reactions GROUP BY target_id, kind").all()) {
    const cur = reacts.get(r.target_id) || { likes: 0, confused: 0 };
    if (r.kind === "like") cur.likes = r.c;
    if (r.kind === "confused") cur.confused = r.c;
    reacts.set(r.target_id, cur);
  }
  const comms = new Map(
    db.prepare("SELECT short_id, COUNT(*) AS c FROM comments WHERE status = 'visible' GROUP BY short_id").all().map((r) => [r.short_id, r.c]),
  );
  const metrics = new Map(
    db.prepare("SELECT short_id, views, completions, fast_skips, rewatches FROM short_metrics").all().map((r) => [r.short_id, r]),
  );
  for (const [id, item] of shortsIndex.entries()) {
    const rc = reacts.get(id) || { likes: 0, confused: 0 };
    const m = metrics.get(id) || { views: 0, completions: 0, fast_skips: 0, rewatches: 0 };
    rows.push({
      id,
      num: item.num,
      subject: item.subjectSlug,
      title: item.title,
      likes: rc.likes,
      confused: rc.confused,
      comments: comms.get(id) || 0,
      views: m.views,
      completionPct: m.views ? Math.round((m.completions / m.views) * 100) : 0,
      fastSkipPct: m.views ? Math.round((m.fast_skips / m.views) * 100) : 0,
      rewatches: m.rewatches,
    });
  }
  rows.sort((a, b) => b.confused - a.confused || b.fastSkipPct - a.fastSkipPct || a.num - b.num);
  return rows;
}
