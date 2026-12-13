/* محرك الدفتر اليومي: يحسب كل حصة تلقائياً ليتماشى مع التدرج السنوي */
(function (root) {
  'use strict';
  const DAY = 86400000;
  const P = s => { const a = s.split('-').map(Number); return new Date(Date.UTC(a[0], a[1]-1, a[2])); };
  const ISO = d => d.toISOString().slice(0, 10);
  const FMT = d => { const i = typeof d === 'string' ? d : ISO(d); return i.slice(8,10)+'/'+i.slice(5,7)+'/'+i.slice(0,4); };
  const sundayISO = d => ISO(new Date(d.getTime() - d.getUTCDay() * DAY));
  const DAYN = ['الأحد','الإثنين','الثلاثاء','الأربعاء','الخميس','الجمعة','السبت'];
  const TL = { D:'تقويم تشخيصي', P:'وضعية مشكلة انطلاقية أم', I1:'حصة إدماجية 01', I2:'حصة إدماجية 02', K:'حصة الإدماج الكلي', T:'تقويم تحصيلي' };
  const group = lv => (+lv <= 3 ? 'g13' : 'g45');
  const typeOf = c => c.split(':')[1];
  function label(code, lv) {
    const p = code.split(':'), t = p[1];
    if (t === 'U') return +lv <= 3 ? 'وحدة ' + p[2].replace(/^(\d+)(.+)$/, '$1 $2') : 'الحصة ' + p[2];
    return TL[t];
  }
  function skipSet(S, key) {
    const s = S.settings, cs = (s.classSkip || {})[key] || {}, r = new Set();
    if (s.skipI1 || cs.I1) r.add('I1'); if (s.skipI2 || cs.I2) r.add('I2'); if (s.skipK || cs.K) r.add('K');
    return r;
  }
  const planOf = (S, g) => (S && S.plan && S.plan[g] && S.plan[g].length ? S.plan[g] : PLAN[g]);
  function planItems(g, skips, S) {
    const out = [];
    planOf(S, g).forEach((row, wi) => {
      for (let sl = 1; sl < row.length; sl++) {
        const c = row[sl];
        if (!/^\d:/.test(c)) continue;
        if (skips.has(typeOf(c))) continue;
        out.push({ code: c, sun: row[0], slot: sl - 1, week: wi + 1 });
      }
    });
    return out;
  }
  const target = (items, sun, slotIdx) => items.filter(i => i.sun < sun || (i.sun === sun && i.slot <= slotIdx)).length;
  function classInfo(tt) {
    const m = {};
    for (let d = 0; d < 7; d++) (tt[d] || []).forEach(s => {
      const k = s.lv + s.lt; (m[k] = m[k] || { lv: +s.lv, lt: s.lt, slots: [] }).slots.push({ day: d, t1: s.t1 });
    });
    Object.values(m).forEach(c => c.slots.sort((a, b) => a.day - b.day || a.t1.localeCompare(b.t1)));
    return m;
  }
  function unit(S, lv, code) {
    const u = ((S.units || {})[lv] || {})[code] || (BASE_UNITS[lv] || {})[code];
    return u || null;
  }
  function matchEvent(S, iso, slot) {
    const key = slot.lv + slot.lt + '@' + slot.t1;
    return (S.events || []).find(e => e.date === iso && (e.scope === 'all' || (e.scope === 'am' && slot.t1 < '12:00') ||
      (e.scope === 'pm' && slot.t1 >= '12:00') || (e.scope === 'custom' && (e.keys || []).includes(key)))) || null;
  }
  function planSession(S, items, c, T, lv) {
    const maxM = +S.settings.maxMerge || 2;
    let n = Math.max(1, Math.min(maxM, T - c));
    n = Math.min(n, items.length - c);
    if (typeOf(items[c].code) !== 'U') n = 1;
    else { let k = 1; while (k < n && typeOf(items[c + k].code) === 'U') k++; n = k; }
    const s = { labels: [], obj: [], cnt: [], codes: [], missing: false, n: n, merged: n >= 2 };
    for (let k = c; k < c + n; k++) {
      const code = items[k].code, u = unit(S, lv, code);
      s.labels.push(label(code, lv)); s.codes.push(code);
      if (!u || (!u.o && !u.c)) s.missing = true;
      else { if (u.o && !s.obj.includes(u.o)) s.obj.push(u.o); if (u.c && !s.cnt.includes(u.c)) s.cnt.push(u.c); }
    }
    return s;
  }
  function simulate(S, today) {
    const cfg = S.settings, start = P(cfg.startDate), end = P(cfg.endDate), classes = classInfo(S.timetable);
    const covered = {}, behind = {}, hist = {}, align = {}, pages = [], cache = {};
    const itemsFor = key => { const lv = classes[key].lv, sk = skipSet(S, key), ck = group(lv) + [...sk].sort().join(); return cache[ck] || (cache[ck] = planItems(group(lv), sk, S)); };
    if (cfg.introFrom && cfg.startDate > cfg.introFrom) pages.push({ type: 'intro', from: cfg.introFrom, to: ISO(new Date(start.getTime() - DAY)), note: cfg.introNote });
    let pend = null;
    const flush = () => { if (pend) { pages.push(pend); pend = null; } };
    for (let d = start; d <= end; d = new Date(d.getTime() + DAY)) {
      const dow = d.getUTCDay(), slots = (S.timetable[dow] || []).slice().sort((a, b) => a.t1.localeCompare(b.t1));
      if (!slots.length) continue;
      const iso = ISO(d), sun = sundayISO(d), br = (S.breaks || []).find(b => iso >= b.from && iso <= b.to);
      if (br) { if (!pend || pend.label !== br.label) { flush(); pend = { type: 'break', label: br.label, days: [] }; } pend.days.push({ date: iso, name: DAYN[dow] }); continue; }
      flush();
      const wk = planOf(S, 'g13').findIndex(r => r[0] === sun) + 1;
      const page = { type: 'day', date: iso, name: DAYN[dow], week: wk || null, slots: [], future: iso > today, domains: [] };
      slots.forEach(sl => {
        const key = sl.lv + sl.lt, info = classes[key], items = itemsFor(key), c = covered[key] || 0;
        const pos = info.slots.findIndex(x => x.day === dow && x.t1 === sl.t1);
        const sIdx = info.slots.length === 1 ? 1 : Math.min(pos, 1), T = target(items, sun, sIdx);
        const s = { t1: sl.t1, t2: sl.t2, lv: +sl.lv, lt: sl.lt, key, status: 'done', T };
        const ev = matchEvent(S, iso, sl);
        hist[key] = hist[key] || [];
        if (ev) {
          s.reason = ev.reason;
          if (ev.showContent && c < items.length) { s.status = 'sick'; Object.assign(s, planSession(S, items, c, T, sl.lv)); s.merged = false; }
          else s.status = 'missed';
          behind[key] = c < T;
        } else if (c >= items.length) { s.status = 'end'; }
        else {
          Object.assign(s, planSession(S, items, c, T, sl.lv));
          const after = c + s.n; covered[key] = after;
          if (behind[key] === true && after >= T) { (align[key] = align[key] || []).push(iso); s.aligned = true; }
          behind[key] = after < T;
        }
        if (s.codes && s.status !== 'missed') s.codes.forEach(cd => { const dm = cd.split(':')[0]; if (!page.domains.includes(dm)) page.domains.push(dm); });
        if (s.status !== 'end') hist[key].push({ date: iso, covered: covered[key] || 0, T });
        page.slots.push(s);
      });
      if (!page.domains.length) { const row = planOf(S, 'g13')[wk - 1]; const cd = row && [row[1], row[2]].find(x => /^\d:/.test(x)); if (cd) page.domains.push(cd.split(':')[0]); }
      pages.push(page);
    }
    flush();
    const summary = Object.keys(classes).sort().map(key => {
      const items = itemsFor(key), c = covered[key] || 0, h = (hist[key] || []).filter(x => x.date <= today), last = h[h.length - 1];
      return { key, lv: classes[key].lv, lt: classes[key].lt, total: items.length, covered: c, next: c < items.length ? label(items[c].code, classes[key].lv) : null,
        diff: last ? last.covered - last.T : null, align: align[key] || [] };
    });
    return { pages, align, summary };
  }
  root.Engine = { simulate, label, planItems, FMT, ISO, P, DAYN, group, unit, planOf };
  if (typeof module !== 'undefined') module.exports = root.Engine;
})(typeof window !== 'undefined' ? window : globalThis);
