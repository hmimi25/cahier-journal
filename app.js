(function () {
  'use strict';
  const E = Engine, KEY = 'cj_state_v1';
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = s => [...document.querySelectorAll(s)];
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const clone = o => JSON.parse(JSON.stringify(o));
  const todayISO = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  const addDays = (iso, n) => E.ISO(new Date(E.P(iso).getTime() + n * 86400000));
  let S = load();
  const pageHTML = makeSheet(() => S, esc);

  function normalize(o) {
    const n = Object.assign(clone(DEFAULT_STATE), o, { settings: Object.assign(clone(DEFAULT_STATE.settings), o.settings || {}) });
    /* ترقية من النسخة 1: آخر يوم الافتراضي القديم يصبح نهاية السنة */
    if (!(o.v >= 2) && n.settings.endDate === '2026-12-16') n.settings.endDate = DEFAULT_STATE.settings.endDate;
    n.v = 2;
    /* تنظيف ما حُفظ خطأً من ترويسة الصفحات */
    Object.values(n.units || {}).forEach(u => Object.keys(u).forEach(k => { if (/^\s*(المؤسسة|الأستاذ|الجمهورية)/.test(u[k].o || '')) delete u[k]; }));
    return n;
  }
  function load() {
    try { const raw = localStorage.getItem(KEY); if (raw) return normalize(JSON.parse(raw)); } catch (e) {}
    return clone(DEFAULT_STATE);
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { toast('تعذّر الحفظ في هذا المتصفح'); } }
  let toastT;
  function toast(msg) { const t = $('#toast'); t.textContent = msg; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => t.hidden = true, 3000); }
  const classesOf = () => { const m = {}; Object.values(S.timetable).forEach(a => a.forEach(s => { m[s.lv + s.lt] = { lv: +s.lv, lt: s.lt }; })); return Object.keys(m).sort().map(k => Object.assign({ key: k }, m[k])); };

  /* ---------------- التبويبات والمظهر ---------------- */
  let tab = 'journal';
  const render = () => ({ journal: rJournal, events: rEvents, timetable: rTimetable, plan: rPlan, units: rUnits, settings: rSettings })[tab]();
  function show(t) {
    tab = t;
    $$('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === t));
    $$('.tab').forEach(s => s.hidden = s.id !== 'tab-' + t);
    window.scrollTo(0, 0); render();
  }
  $$('#tabs button').forEach(b => b.onclick = () => show(b.dataset.tab));
  function paintTheme() { const d = document.documentElement.dataset.theme === 'dark'; $('#theme').textContent = d ? '☀️' : '🌙'; $('meta[name=theme-color]').content = d ? '#0d1310' : '#0a5c37'; }
  $('#theme').onclick = () => { const h = document.documentElement; h.dataset.theme = h.dataset.theme === 'dark' ? 'light' : 'dark'; try { localStorage.setItem('cj_theme', h.dataset.theme); } catch (e) {} paintTheme(); };
  paintTheme();

  /* ---------------- التثبيت كتطبيق ---------------- */
  let prompt_ = null;
  const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  if (standalone()) $('#install').hidden = true;
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); prompt_ = e; $('#install').hidden = false; });
  window.addEventListener('appinstalled', () => { prompt_ = null; $('#install').hidden = true; toast('تم تثبيت التطبيق'); });
  $('#install').onclick = async () => {
    if (prompt_) { prompt_.prompt(); await prompt_.userChoice; prompt_ = null; return; }
    const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
    $('#helpbody').innerHTML = ios ? '<b>على الآيفون (Safari):</b><br>1. اضغط زر المشاركة ⬆️<br>2. اختر «إضافة إلى الشاشة الرئيسية»<br>3. اضغط «إضافة»'
      : '<b>على أندرويد (Chrome):</b><br>1. افتح قائمة المتصفح ⋮<br>2. اختر «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية»<br><span class="muted">افتح الرابط في Chrome مباشرة، لا من داخل تطبيق آخر.</span>';
    $('#help').showModal();
  };
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});

  /* ---------------- الدفتر ---------------- */
  const view = { range: 'week', anchor: todayISO(), from: '', to: '', layout: innerWidth < 760 ? 'cards' : 'sheet' };
  const dateOf = p => p.date || (p.days ? p.days[0].date : p.from);
  function bounds() {
    const a = view.anchor, s = S.settings;
    if (view.range === 'day') return [a, a];
    if (view.range === 'week') { const sun = addDays(a, -E.P(a).getUTCDay()); return [sun, addDays(sun, 6)]; }
    if (view.range === 'month') { const m = a.slice(0, 7), n = E.P(m + '-01'); n.setUTCMonth(n.getUTCMonth() + 1); return [m + '-01', addDays(E.ISO(n), -1)]; }
    if (view.range === 'year') return [s.introFrom || s.startDate, s.endDate];
    return [view.from || s.startDate, view.to || s.endDate];
  }
  function move(dir) {
    if (view.range === 'month') { const d = E.P(view.anchor.slice(0, 7) + '-01'); d.setUTCMonth(d.getUTCMonth() + dir); view.anchor = E.ISO(d); }
    else view.anchor = addDays(view.anchor, dir * (view.range === 'week' ? 7 : 1));
    rJournal();
  }
  function cardHTML(p, from, to) {
    if (p.type === 'intro') return `<div class="day-h">من ${E.FMT(p.from)} إلى ${E.FMT(p.to)}</div><div class="card ses missed">${esc(p.note)}</div>`;
    if (p.type === 'break') { const d = p.days.filter(x => x.date >= from && x.date <= to); return d.length ? `<div class="card"><h2>${esc(p.label)}</h2><div class="muted">${E.FMT(d[0].date)} — ${E.FMT(d[d.length - 1].date)}</div></div>` : ''; }
    const ses = p.slots.map(s => {
      const head = `<header><span>سنة ${s.lv} ${esc(s.lt)}</span><bdi dir="ltr" class="muted">${esc(s.t1)} - ${esc(s.t2)}</bdi></header>`;
      if (s.status === 'end') return `<div class="card ses">${head}<p class="muted">انتهت الحصص المبرمجة</p></div>`;
      const why = `<div class="note">لم تنجز الحصة بسبب ${esc(s.reason)}</div>`;
      if (s.status === 'missed') return `<div class="card ses missed">${head}${why}</div>`;
      const txt = (t, a) => a.length ? `<p><b>${t}:</b> ${a.map(esc).join('<br>• ')}</p>` : '';
      return `<div class="card ses${s.status === 'sick' ? ' missed' : ''}">${head}<h3>${s.labels.map(esc).join(' + ')}</h3>${txt('الهدف', s.obj)}${txt('المحتوى', s.cnt)}${s.missing ? '<p class="muted">لم تُدخل بيانات هذه الحصة (تبويب «المقاطع»)</p>' : ''}${s.status === 'sick' ? why : ''}${s.merged ? '<div class="note good">دمج حصتين لمواكبة التدرج السنوي</div>' : ''}${s.aligned ? '<div class="note good">✔ تطابق مع التدرج السنوي</div>' : ''}</div>`;
    }).join('');
    return `<div class="day-h"><span>${p.name} <bdi dir="ltr">${E.FMT(p.date)}</bdi>${p.week ? ` <span class="muted">· الأسبوع ${p.week}</span>` : ''}</span><button class="b sec" data-miss="${p.date}">لم أعمل</button></div>${ses}`;
  }
  function rJournal() {
    const t = todayISO(), r = E.simulate(S, t), [from, to] = bounds();
    const inR = p => p.type === 'break' ? p.days.some(d => d.date >= from && d.date <= to) : p.type === 'intro' ? p.from <= to && p.to >= from : p.date >= from && p.date <= to;
    const pages = r.pages.filter(inR);
    const sumRows = r.summary.map(x => {
      const st = x.diff == null ? '—' : x.diff === 0 ? '<span class="ok">مطابق</span>' : x.diff > 0 ? `<span class="ok">متقدم ${x.diff}</span>` : `<span class="bad">متأخر ${-x.diff}</span>`;
      return `<tr><td>سنة ${x.lv} ${esc(x.lt)}</td><td>${x.covered}/${x.total}</td><td>${x.next ? esc(x.next) : 'انتهى'}</td><td>${st}</td></tr>`;
    }).join('');
    const seg = (id, cur, list) => `<div class="seg" id="${id}">${list.map(([v, n]) => `<button data-v="${v}" class="${v === cur ? 'on' : ''}">${n}</button>`).join('')}</div>`;
    const nav = ['day', 'week', 'month'].includes(view.range);
    $('#tab-journal').innerHTML = `
<div class="no-print">
<div class="card">${seg('vr', view.range, [['day', 'اليوم'], ['week', 'الأسبوع'], ['month', 'الشهر'], ['year', 'السنة'], ['custom', 'فترة']])}
${view.range === 'custom' ? `<div class="row"><label class="f">من<input type="date" id="vf" value="${from}"></label><label class="f">إلى<input type="date" id="vt" value="${to}"></label></div>` : ''}
${nav ? `<div class="row" style="justify-content:space-between;align-items:center;flex-wrap:nowrap"><button class="b sec" id="prev" aria-label="السابق">›</button><b><bdi dir="ltr">${E.FMT(from)}${from !== to ? ' – ' + E.FMT(to) : ''}</bdi></b><button class="b sec" id="next" aria-label="التالي">‹</button></div>` : ''}
${seg('vl', view.layout, [['cards', 'بطاقات'], ['sheet', 'ورقة A4']])}
<button class="b wide" id="pr">🖨️ طباعة / حفظ PDF (${pages.length} صفحة)</button></div>
<details class="card"><summary>وضع الأقسام مقارنة بالتدرج</summary><div class="scroll"><table class="t"><tr><th>القسم</th><th>المنجز</th><th>القادمة</th><th>الوضع</th></tr>${sumRows}</table></div></details>
${view.layout === 'cards' ? pages.map(p => cardHTML(p, from, to)).join('') : ''}
${pages.length ? '' : '<div class="card muted">لا توجد حصص في هذه الفترة.</div>'}
</div>
<div class="sheetwrap${view.layout === 'cards' ? ' off' : ''}" id="sheets">${pages.map(pageHTML).join('')}</div>`;
    $$('#vr button').forEach(b => b.onclick = () => { view.range = b.dataset.v; view.anchor = todayISO(); rJournal(); });
    $$('#vl button').forEach(b => b.onclick = () => { view.layout = b.dataset.v; rJournal(); });
    $$('#vf,#vt').forEach(el => el.onchange = () => { view.from = $('#vf').value; view.to = $('#vt').value; rJournal(); });
    if (nav) { $('#prev').onclick = () => move(-1); $('#next').onclick = () => move(1); }
    $$('[data-miss]').forEach(b => b.onclick = () => { newDate = b.dataset.miss; editIdx = -1; show('events'); });
    $('#pr').onclick = () => window.print();
    fit();
  }
  function fit() { const w = $('#sheets'); if (!w) return; const px = 210 * 96 / 25.4; w.style.zoom = Math.min(1, ($('main').clientWidth - 24) / px); }
  window.addEventListener('resize', fit);

  /* ---------------- أيام لم أعمل فيها ---------------- */
  const REASONS = ['المرض', 'الاجتماع التنسيقي لأساتذة التربية البدنية والرياضية', 'حضور نصف يوم تكويني', 'الانتخابات (المؤسسة مركز اقتراع)', 'سباق العدو الريفي المدرسي', 'إضراب', 'ظروف جوية', 'غياب شخصي'];
  let editIdx = -1, newDate = '';
  function rEvents() {
    const evs = S.events.map((e, i) => ({ e, i })).sort((a, b) => b.e.date.localeCompare(a.e.date));
    const scopeTxt = { all: 'اليوم كله', am: 'الفترة الصباحية', pm: 'بعد الظهر', custom: 'أقسام محددة' };
    $('#tab-events').innerHTML = `
<div class="card"><h2>${editIdx >= 0 ? 'تعديل يوم' : 'إضافة يوم لم أعمل فيه'}</h2>
<div class="row"><label class="f">التاريخ<input type="date" id="ed"></label>
<label class="f">الحصص التي لم تُنجز<select id="es">${Object.entries(scopeTxt).map(([v, n]) => `<option value="${v}">${n}</option>`).join('')}</select></label></div>
<div class="row"><label class="f">السبب<input id="er" list="rs" placeholder="مثال: المرض"></label><datalist id="rs">${REASONS.map(r => `<option value="${esc(r)}">`).join('')}</datalist></div>
<div id="ec" class="chips" style="margin-bottom:8px"></div>
<label class="c"><input type="checkbox" id="ek"> اكتب المحتوى المقرر مع الملاحظة (مثل أيام المرض)</label>
<div class="row" style="margin-top:8px"><button class="b" id="ea" style="flex:1">${editIdx >= 0 ? 'حفظ التعديل' : 'إضافة'}</button>${editIdx >= 0 ? '<button class="b sec" id="ex">إلغاء</button>' : ''}</div>
<p class="muted">تُعوَّض الحصص الفائتة تلقائياً بدمج حصتين (دون دمج الإدماجية أو التقويم).</p></div>
${evs.map(({ e, i }) => `<div class="card ses missed"><header><bdi dir="ltr">${E.FMT(e.date)}</bdi><span class="muted">${scopeTxt[e.scope] || ''}${e.scope === 'custom' ? ' (' + (e.keys || []).length + ')' : ''}</span></header><p>${esc(e.reason)}${e.showContent ? ' <span class="muted">· يُعرض المحتوى</span>' : ''}</p><div class="row"><button class="b sec" data-ed="${i}">تعديل</button><button class="b del" data-dl="${i}">حذف</button></div></div>`).join('')}`;
    const cur = editIdx >= 0 ? S.events[editIdx] : null;
    if (cur) { $('#ed').value = cur.date; $('#es').value = cur.scope; $('#er').value = cur.reason; $('#ek').checked = !!cur.showContent; }
    else if (newDate) { $('#ed').value = newDate; newDate = ''; }
    const drawC = () => {
      const d = $('#ed').value, box = $('#ec'); box.innerHTML = '';
      if ($('#es').value !== 'custom' || !d) return;
      const dow = E.P(d).getUTCDay(), sel = (cur && cur.date === d && cur.keys) || [];
      (S.timetable[dow] || []).forEach(s => { const k = s.lv + s.lt + '@' + s.t1; box.insertAdjacentHTML('beforeend', `<label class="pill"><input type="checkbox" value="${esc(k)}" ${sel.includes(k) ? 'checked' : ''}> سنة ${esc(s.lv)} ${esc(s.lt)} (${esc(s.t1)})</label>`); });
      if (!box.children.length) box.innerHTML = '<span class="muted">لا حصص في هذا اليوم حسب استعمال الزمن</span>';
    };
    $('#es').onchange = drawC; $('#ed').onchange = drawC; drawC();
    $('#ea').onclick = () => {
      const date = $('#ed').value, reason = $('#er').value.trim();
      if (!date || !reason) return toast('أدخل التاريخ والسبب');
      const ev = { date, scope: $('#es').value, reason, showContent: $('#ek').checked };
      if (ev.scope === 'custom') { ev.keys = $$('#ec input:checked').map(x => x.value); if (!ev.keys.length) return toast('حدّد حصة واحدة على الأقل'); }
      if (editIdx >= 0) S.events[editIdx] = ev; else S.events.push(ev);
      editIdx = -1; save(); rEvents(); toast('تم الحفظ');
    };
    if ($('#ex')) $('#ex').onclick = () => { editIdx = -1; rEvents(); };
    $$('[data-dl]').forEach(b => b.onclick = () => { if (confirm('حذف هذا اليوم؟')) { S.events.splice(+b.dataset.dl, 1); editIdx = -1; save(); rEvents(); } });
    $$('[data-ed]').forEach(b => b.onclick = () => { editIdx = +b.dataset.ed; rEvents(); window.scrollTo(0, 0); });
  }

  /* ---------------- استعمال الزمن ---------------- */
  const DN = ['الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس'];
  function rTimetable() {
    $('#tab-timetable').innerHTML = DN.map((n, d) => `<div class="card"><h2>${n}</h2>
${(S.timetable[d] || []).map((s, i) => { const at = `data-d="${d}" data-i="${i}"`; return `<div class="slot-ed">
<label class="f">من<input type="time" data-f="t1" ${at} value="${esc(s.t1)}"></label><label class="f">إلى<input type="time" data-f="t2" ${at} value="${esc(s.t2)}"></label>
<label class="f">السنة<select data-f="lv" ${at}>${[1, 2, 3, 4, 5].map(v => `<option ${v == s.lv ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
<label class="f">القسم<input data-f="lt" ${at} value="${esc(s.lt)}"></label><button class="b del" data-rm="${d}:${i}" style="grid-column:1/-1">حذف الحصة</button></div>`; }).join('')}
<button class="b sec wide" data-add="${d}" style="margin-top:8px">+ إضافة حصة</button></div>`).join('') + '<p class="muted">الحصة الواحدة في الأسبوع تُقارن بنهاية الأسبوع؛ والقسم ذو الحصتين تُقارن حصتاه بـ A وB حسب ترتيب الأيام.</p>';
    $$('#tab-timetable [data-f]').forEach(el => el.onchange = () => { const s = S.timetable[el.dataset.d][+el.dataset.i]; s[el.dataset.f] = el.dataset.f === 'lv' ? +el.value : el.value.trim(); save(); });
    const keep = () => { const y = scrollY; save(); rTimetable(); scrollTo(0, y); };
    $$('[data-add]').forEach(b => b.onclick = () => { (S.timetable[b.dataset.add] = S.timetable[b.dataset.add] || []).push({ t1: '08:00', t2: '09:00', lv: 1, lt: 'أ' }); keep(); });
    $$('[data-rm]').forEach(b => b.onclick = () => { if (!confirm('حذف هذه الحصة؟')) return; const [d, i] = b.dataset.rm.split(':'); S.timetable[d].splice(+i, 1); keep(); });
  }

  /* ---------------- المخطط السنوي ---------------- */
  let planG = 'g13', draft = null;
  function codeName(c) {
    if (c === '-') return '—'; if (c === 'H') return 'عطلة'; if (c === 'R') return 'معالجة';
    const [d, k, n] = c.split(':');
    return `م${d} · ` + (k === 'U' ? 'حصة ' + n : { D: 'تشخيصي', P: 'وضعية الانطلاق', I1: 'إدماجية 01', I2: 'إدماجية 02', K: 'إدماج كلي', T: 'تحصيلي' }[k]);
  }
  function allCodes(rows) {
    const set = ['-', 'H', 'R'];
    [1, 2, 3].forEach(d => { set.push(d + ':D', d + ':P'); (planG === 'g13' ? [1, 2, 3, 4, 5, 6, 7].flatMap(n => [n + 'أ', n + 'ب']) : [1, 2, 3, 4, 5, 6, 7]).forEach(n => set.push(d + ':U:' + n)); ['I1', 'I2', 'K', 'T'].forEach(k => set.push(d + ':' + k)); });
    rows.forEach(r => r.slice(1).forEach(c => { if (!set.includes(c)) set.push(c); }));
    return set;
  }
  function rPlan() {
    const rows = E.planOf(S, planG), codes = allCodes(rows), sunNow = addDays(todayISO(), -E.P(todayISO()).getUTCDay());
    const count = draft ? `${draft.g13.length} أسبوعاً (سنوات 1-3) و ${draft.g45.length} أسبوعاً (سنوات 4-5)` : '';
    $('#tab-plan').innerHTML = `
<div class="card"><h2>المخطط السنوي لبناء التعلمات</h2>
<p class="muted">تُبنى منه حصص السنة كاملة حسب استعمال الزمن. ${S.plan ? 'تستعمل الآن مخططاً معدَّلاً.' : 'تستعمل الآن المخطط الرسمي المدمج 2026/2027.'}</p>
<label class="f">استيراد مخطط من ملف PDF<input type="file" id="pf" accept="application/pdf"></label>
${draft ? `<div class="warn" style="margin-top:8px">استُخرج: ${count}. راجِع الأسابيع أدناه بعد الاعتماد.</div><div class="row"><button class="b" id="pok">اعتماد المخطط المستورد</button><button class="b sec" id="pno">إلغاء</button></div>` : ''}
<div class="row" style="margin-top:8px"><button class="b" id="pall" style="flex:1">بناء دفتر السنة كاملة</button>${S.plan ? '<button class="b del" id="preset">استرجاع الرسمي</button>' : ''}</div></div>
<div class="seg" id="pg"><button data-v="g13" class="${planG === 'g13' ? 'on' : ''}">السنوات 1-2-3</button><button data-v="g45" class="${planG === 'g45' ? 'on' : ''}">السنتان 4-5</button></div>
<div class="card">${rows.map((r, i) => `<div class="wk${r.length < 3 ? ' one' : ''}${r[0] === sunNow ? ' now' : ''}"><span><b>${i + 1}</b><br><bdi dir="ltr" class="muted">${r[0].slice(8)}/${r[0].slice(5, 7)}</bdi></span>${r.slice(1).map((c, j) => `<select data-w="${i}" data-s="${j + 1}">${codes.map(x => `<option value="${esc(x)}" ${x === c ? 'selected' : ''}>${esc(codeName(x))}</option>`).join('')}</select>`).join('')}</div>`).join('')}</div>`;
    $$('#pg button').forEach(b => b.onclick = () => { planG = b.dataset.v; rPlan(); });
    const own = () => { if (!S.plan) S.plan = { g13: clone(PLAN.g13), g45: clone(PLAN.g45) }; if (!S.plan[planG] || !S.plan[planG].length) S.plan[planG] = clone(PLAN[planG]); };
    $$('[data-w]').forEach(el => el.onchange = () => { own(); S.plan[planG][+el.dataset.w][+el.dataset.s] = el.value; save(); toast('تم الحفظ'); });
    $('#pf').onchange = async ev => {
      const f = ev.target.files[0]; if (!f) return; toast('جارٍ قراءة الملف…');
      try { const p = PdfImport.parsePlan(await PdfImport.read(f)); if (!p.g13.length && !p.g45.length) return toast('لم أجد جدولاً بتواريخ في هذا الملف'); draft = p; rPlan(); }
      catch (e) { console.error(e); toast('تعذّرت قراءة الملف'); }
    };
    if (draft) {
      $('#pok').onclick = () => { S.plan = { g13: draft.g13.length ? draft.g13 : clone(E.planOf(S, 'g13')), g45: draft.g45.length ? draft.g45 : clone(E.planOf(S, 'g45')) }; draft = null; save(); rPlan(); toast('تم اعتماد المخطط'); };
      $('#pno').onclick = () => { draft = null; rPlan(); };
    }
    if ($('#preset')) $('#preset').onclick = () => { if (confirm('العودة إلى المخطط الرسمي؟')) { S.plan = null; save(); rPlan(); } };
    $('#pall').onclick = () => {
      const all = [...E.planOf(S, 'g13'), ...E.planOf(S, 'g45')].map(r => r[0]).sort();
      S.settings.endDate = addDays(all[all.length - 1], 4); save(); view.range = 'year'; view.layout = 'sheet'; show('journal'); toast('بُني دفتر السنة كاملة');
    };
  }

  /* ---------------- المقاطع ---------------- */
  let uSel = { lv: 1, dom: 1 }, pasted = '', batch = [], report = '';
  function domainCodes(lv, dom) {
    const seen = [];
    E.planOf(S, E.group(lv)).forEach(r => { for (let i = 1; i < r.length; i++) if (/^\d:/.test(r[i]) && r[i].split(':')[0] == dom && !seen.includes(r[i])) seen.push(r[i]); });
    return seen;
  }
  function rUnits() {
    const codes = domainCodes(uSel.lv, uSel.dom);
    const opts = (list, cur) => `<option value="0">— اختر —</option>` + list.map(([v, n]) => `<option value="${v}" ${v == cur ? 'selected' : ''}>${n}</option>`).join('');
    const bulk = `<div class="card"><h2>📚 رفع مقاطع كل السنوات دفعة واحدة</h2>
<label class="f">اختر ملف PDF (أو عدة ملفات)<input type="file" id="bf" accept="application/pdf" multiple></label>
<p class="muted">ملف «مخطط الوحدة التعلمية» يُقرأ ويُحفظ تلقائياً لكل سنة وميدان. الملفات ذات الشكل المختلف تظهر هنا للمراجعة قبل الحفظ (سطر لكل حصة: التعلمات ثم Tab ثم المحتوى).</p>
${report ? `<div class="note good">${report}</div>` : ''}
${batch.map((g, i) => { const need = g.lv && g.dom ? domainCodes(g.lv, g.dom).length : 0; return `<details style="border-top:1px solid var(--bd);padding:8px 0" ${need && need === g.rows.length ? '' : 'open'}><summary>${g.lv ? 'سنة ' + g.lv : 'سنة ؟'} · ${g.dom ? PLAN.domains[g.dom] : 'ميدان ؟'} — ${g.rows.length}${need ? ' من ' + need : ''} حصة</summary>
<div class="muted">${esc(g.file)}</div>
<div class="row"><label class="f">السنة<select data-bl="${i}">${opts([1, 2, 3, 4, 5].map(v => [v, v]), g.lv)}</select></label><label class="f">الميدان<select data-bm="${i}">${opts([1, 2, 3].map(v => [v, PLAN.domains[v]]), g.dom)}</select></label></div>
${need && need !== g.rows.length ? '<div class="warn">العدد لا يطابق المخطط: تأكد من ترتيب الأسطر (أضف سطراً فارغاً للحصة التي لا بيانات لها).</div>' : ''}
<textarea data-bt="${i}">${esc(g.rows.join('\n'))}</textarea></details>`; }).join('')}
${batch.length ? '<div class="row"><button class="b" id="bs" style="flex:1">حفظ الكل</button><button class="b sec" id="bx">إلغاء</button></div>' : ''}</div>`;
    $('#tab-units').innerHTML = bulk + `<div class="card"><h2>تعديل سنة وميدان</h2><div class="row"><label class="f">السنة<select id="ul">${[1, 2, 3, 4, 5].map(v => `<option ${v == uSel.lv ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
<label class="f">الميدان<select id="ud">${[1, 2, 3].map(v => `<option value="${v}" ${v == uSel.dom ? 'selected' : ''}>${PLAN.domains[v]}</option>`).join('')}</select></label></div>
<p class="muted">للتعديل اليدوي: عدّل الحقول أدناه، أو الصق جدولاً من Excel (التعلمات ثم Tab ثم المحتوى) واضغط «تعبئة الحقول» ثم «حفظ».</p>
<textarea id="ub" style="min-height:130px" placeholder="التعلمات ⇥ محتوى التعلم">${esc(pasted)}</textarea>
<div class="row" style="margin-top:8px"><button class="b sec" id="ubb" style="flex:1">تعبئة الحقول</button><button class="b" id="us" style="flex:1">حفظ الميدان</button></div>
<button class="b del wide" id="ur">مسح المحفوظ لهذه السنة والميدان</button></div>
${codes.map((c, i) => { const u = E.unit(S, uSel.lv, c) || { o: '', c: '' }; return `<details class="card" ${u.o || u.c ? '' : 'open'} data-card="${i}"><summary>${i + 1}. ${esc(E.label(c, uSel.lv))} ${u.o || u.c ? '✔' : ''}</summary>
<label class="f">الأهداف التعليمية (التعلمات)<textarea data-c="${esc(c)}" data-k="o">${esc(u.o)}</textarea></label>
<label class="f" style="margin-top:6px">محتوى التعلم<textarea data-c="${esc(c)}" data-k="c">${esc(u.c)}</textarea></label></details>`; }).join('')}
<div class="card"><h2>نسخ احتياطي للمقاطع</h2><div class="row"><button class="b sec" id="ue">تصدير JSON</button><label class="f">استيراد JSON<input type="file" id="ui" accept=".json"></label></div></div>`;
    $('#bf').onchange = async ev => {
      const files = [...ev.target.files]; if (!files.length) return; toast('جارٍ قراءة الملفات…');
      const found = [], failed = [];
      for (const f of files) {
        try { const g = PdfImport.split(await PdfImport.read(f), f.name); if (g.length) found.push(...g); else failed.push(f.name); }
        catch (e) { console.error(e); failed.push(f.name); }
      }
      /* الجداول المعروفة تُحفظ مباشرة حسب نوع كل حصة */
      const auto = found.filter(g => g.units && g.lv && g.dom), done = [];
      auto.forEach(g => {
        S.units[g.lv] = S.units[g.lv] || {};
        g.units.forEach(u => { S.units[g.lv][u.code] = { o: u.o, c: u.c }; });
        done.push(`✔ سنة ${g.lv} · ${PLAN.domains[g.dom]}: ${g.units.length} حصة`);
      });
      if (auto.length) { save(); uSel = { lv: auto[0].lv, dom: auto[0].dom }; }
      report = done.join('<br>'); batch = found.filter(g => !auto.includes(g)); rUnits();
      if (failed.length) alert('لم أستخرج حصصاً من: ' + failed.join('، ') + '\n(قد تكون ملفات مصوّرة)'); else toast(batch.length ? 'راجع الأجزاء ثم احفظ' : 'تم الاستخراج والحفظ');
    };
    $$('[data-bl]').forEach(el => el.onchange = () => { batch[el.dataset.bl].lv = +el.value; rUnits(); });
    $$('[data-bm]').forEach(el => el.onchange = () => { batch[el.dataset.bm].dom = +el.value; rUnits(); });
    $$('[data-bt]').forEach(el => el.oninput = () => batch[el.dataset.bt].rows = el.value.split('\n'));
    if (batch.length) {
      $('#bx').onclick = () => { batch = []; rUnits(); };
      $('#bs').onclick = () => {
        if (batch.some(g => !g.lv || !g.dom)) return toast('حدّد السنة والميدان لكل جزء');
        const used = {}; let n = 0;
        batch.forEach(g => {
          const k = g.lv + ':' + g.dom, codes = domainCodes(g.lv, g.dom), at = used[k] || 0;
          S.units[g.lv] = S.units[g.lv] || {};
          g.rows.slice(0, codes.length - at).forEach((l, i) => { const [o, c] = l.split('\t'); if (!l.trim()) return; S.units[g.lv][codes[at + i]] = { o: (o || '').trim(), c: (c || '').trim() }; n++; });
          used[k] = at + g.rows.length;
        });
        batch = []; save(); rUnits(); toast(`تم حفظ ${n} حصة`);
      };
    }
    $('#ul').onchange = $('#ud').onchange = () => { uSel = { lv: +$('#ul').value, dom: +$('#ud').value }; rUnits(); };
    const field = (c, k) => $(`textarea[data-c="${c}"][data-k="${k}"]`);
    $('#us').onclick = () => {
      S.units[uSel.lv] = S.units[uSel.lv] || {};
      codes.forEach(c => { S.units[uSel.lv][c] = { o: field(c, 'o').value.trim(), c: field(c, 'c').value.trim() }; });
      save(); pasted = ''; rUnits(); toast('تم الحفظ');
    };
    $('#ur').onclick = () => {
      if (!confirm('مسح ما حفظته لهذه السنة وهذا الميدان؟')) return;
      codes.forEach(c => { if (S.units[uSel.lv]) delete S.units[uSel.lv][c]; });
      save(); rUnits(); toast('تم المسح');
    };
    $('#ub').oninput = () => pasted = $('#ub').value;
    $('#ubb').onclick = () => {
      const lines = $('#ub').value.split('\n').filter(l => l.trim());
      if (!lines.length) return toast('لا يوجد نص');
      lines.slice(0, codes.length).forEach((l, i) => { const [o, ct] = l.split('\t'); field(codes[i], 'o').value = (o || '').trim(); field(codes[i], 'c').value = (ct || '').trim(); $(`[data-card="${i}"]`).open = true; });
      toast(`عُبّئت ${Math.min(lines.length, codes.length)} من ${codes.length} — راجعها ثم احفظ`);
    };
    $('#ue').onclick = () => download('units.json', JSON.stringify(S.units, null, 1));
    $('#ui').onchange = ev => readFile(ev, t => { const o = JSON.parse(t); Object.keys(o).forEach(lv => { S.units[lv] = Object.assign(S.units[lv] || {}, o[lv]); }); save(); rUnits(); toast('تم الاستيراد'); });
  }

  /* ---------------- الإعدادات ---------------- */
  function rSettings() {
    const s = S.settings, cl = classesOf(), chk = (id, v, t) => `<label class="c"><input type="checkbox" id="${id}" ${v ? 'checked' : ''}> ${t}</label>`;
    $('#tab-settings').innerHTML = `
<div class="card"><h2>عام</h2><div class="row"><label class="f">اسم المؤسسة<input id="sc" value="${esc(s.school)}"></label></div>
<div class="row"><label class="f">أول يوم عمل فعلي<input type="date" id="sd" value="${esc(s.startDate)}"></label>
<label class="f">آخر يوم في الدفتر<input type="date" id="se" value="${esc(s.endDate)}"></label></div>
<div class="row"><label class="f">أقصى عدد وحدات في الحصة<select id="sm">${[1, 2, 3].map(v => `<option ${v == s.maxMerge ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
<label class="f">بداية الأسابيع غير المنجزة<input type="date" id="si" value="${esc(s.introFrom)}"></label></div>
<div class="row"><label class="f">ملاحظة تلك الأسابيع<input id="sn" value="${esc(s.introNote)}"></label></div></div>
<div class="card"><h2>الحصص المحذوفة من التدرج</h2>${chk('k1', s.skipI1, 'حذف الإدماجية 01 لكل الأقسام')}${chk('k2', s.skipI2, 'حذف الإدماجية 02 لكل الأقسام')}${chk('k3', s.skipK, 'حذف الإدماج الكلي لكل الأقسام')}
<h2 style="margin-top:12px">استثناءات حسب القسم</h2><table class="t"><tr><th>القسم</th><th>إد. 01</th><th>إد. 02</th><th>كلي</th></tr>
${cl.map(c => { const x = (s.classSkip || {})[c.key] || {}; return `<tr><td>سنة ${c.lv} ${esc(c.lt)}</td>${['I1', 'I2', 'K'].map(t => `<td><input type="checkbox" data-ck="${esc(c.key)}" data-t="${t}" ${x[t] ? 'checked' : ''}></td>`).join('')}</tr>`; }).join('')}</table></div>
<div class="card"><h2>العطل</h2>${S.breaks.map((b, i) => `<div class="slot-ed"><label class="f">من<input type="date" data-b="from" data-i="${i}" value="${esc(b.from)}"></label><label class="f">إلى<input type="date" data-b="to" data-i="${i}" value="${esc(b.to)}"></label><input data-b="label" data-i="${i}" value="${esc(b.label)}"><button class="b del" data-bd="${i}">حذف</button></div>`).join('')}
<button class="b sec wide" id="ba" style="margin-top:8px">+ إضافة عطلة</button></div>
<div class="card"><h2>نسخة احتياطية</h2><div class="row"><button class="b" id="xe">تصدير كل البيانات</button><button class="b del" id="xr">إعادة الضبط</button></div><label class="f">استيراد نسخة<input type="file" id="xi" accept=".json"></label>
<p class="muted">البيانات محفوظة في هذا الهاتف/المتصفح فقط؛ صدّرها بانتظام.</p></div>`;
    const bind = (id, fn) => $('#' + id).onchange = () => { fn($('#' + id)); save(); };
    bind('sc', e => s.school = e.value); bind('sd', e => s.startDate = e.value || s.startDate); bind('se', e => s.endDate = e.value || s.endDate); bind('sm', e => s.maxMerge = +e.value);
    bind('si', e => s.introFrom = e.value); bind('sn', e => s.introNote = e.value);
    bind('k1', e => s.skipI1 = e.checked); bind('k2', e => s.skipI2 = e.checked); bind('k3', e => s.skipK = e.checked);
    $$('[data-ck]').forEach(el => el.onchange = () => { s.classSkip = s.classSkip || {}; (s.classSkip[el.dataset.ck] = s.classSkip[el.dataset.ck] || {})[el.dataset.t] = el.checked; save(); });
    $$('[data-b]').forEach(el => el.onchange = () => { S.breaks[+el.dataset.i][el.dataset.b] = el.value; save(); });
    const keep = () => { const y = scrollY; save(); rSettings(); scrollTo(0, y); };
    $$('[data-bd]').forEach(b => b.onclick = () => { if (confirm('حذف هذه العطلة؟')) { S.breaks.splice(+b.dataset.bd, 1); keep(); } });
    $('#ba').onclick = () => { S.breaks.push({ from: todayISO(), to: todayISO(), label: 'عطلة' }); keep(); };
    $('#xe').onclick = () => download('cahier-journal-backup.json', JSON.stringify(S, null, 1));
    $('#xi').onchange = ev => readFile(ev, t => { const o = JSON.parse(t); if (!o.timetable || !o.settings) throw new Error('bad'); S = normalize(o); save(); rSettings(); toast('تم الاستيراد'); });
    $('#xr').onclick = () => { if (confirm('سيتم مسح كل بياناتك والعودة للإعدادات الافتراضية. متأكد؟')) { S = clone(DEFAULT_STATE); save(); rSettings(); } };
  }

  function download(name, text) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); }
  function readFile(ev, cb) { const f = ev.target.files[0]; if (!f) return; const r = new FileReader(); r.onload = () => { try { cb(r.result); } catch (e) { toast('ملف غير صالح'); } }; r.readAsText(f); }

  show('journal');
})();
