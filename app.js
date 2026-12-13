(function () {
  'use strict';
  const E = Engine, KEY = 'cj_state_v1';
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => [].slice.call((r || document).querySelectorAll(s));
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const clone = o => JSON.parse(JSON.stringify(o));
  const todayISO = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  const fmtLong = iso => new Intl.DateTimeFormat('ar-DZ-u-nu-latn', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }).format(E.P(iso));
  const MONTHS = ['جانفي', 'فيفري', 'مارس', 'أفريل', 'ماي', 'جوان', 'جويلية', 'أوت', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
  const mon = iso => MONTHS[+iso.slice(5, 7) - 1];

  /* ---------------- الحالة ---------------- */
  let S = load();
  function load() {
    try { const raw = localStorage.getItem(KEY); if (raw) { const o = JSON.parse(raw); return Object.assign(clone(DEFAULT_STATE), o, { settings: Object.assign(clone(DEFAULT_STATE.settings), o.settings || {}) }); } } catch (e) {}
    return clone(DEFAULT_STATE);
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} }
  const classesOf = () => { const m = {}; Object.keys(S.timetable).forEach(d => (S.timetable[d] || []).forEach(s => { m[s.lv + s.lt] = { lv: +s.lv, lt: s.lt }; })); return Object.keys(m).sort().map(k => Object.assign({ key: k }, m[k])); };

  /* ---------------- أيقونات ---------------- */
  const ICON = {
    home: '<path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
    book: '<path d="M4 4.5A1.5 1.5 0 0 1 5.5 3H20v15H5.5A1.5 1.5 0 0 0 4 19.5z"/><path d="M4 19.5A1.5 1.5 0 0 0 5.5 21H20v-3"/><path d="M9 8h7M9 12h5"/>',
    calx: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M8 3v4M16 3v4M3 10h18M9.5 14.5l5 5M14.5 14.5l-5 5"/>',
    layers: '<path d="m12 3 9 5-9 5-9-5z"/><path d="m3 13 9 5 9-5"/><path d="m3 17.5 9 5 9-5" opacity=".5"/>',
    sliders: '<path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>',
    plus: '<path d="M12 5v14M5 12h14"/>', trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
    pencil: '<path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16z"/>', print: '<path d="M7 8V3h10v5M7 17H4v-7h16v7h-3"/><rect x="7" y="14" width="10" height="7" rx="1"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>', check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
    alert: '<path d="M12 4 2.5 20h19z"/><path d="M12 10v4.5M12 17.5v.01"/>', x: '<path d="M6 6l12 12M18 6 6 18"/>',
    down: '<path d="M12 4v11m0 0-4-4m4 4 4-4M5 20h14"/>', up: '<path d="M12 16V5m0 0-4 4m4-4 4 4M5 20h14"/>',
    chev: '<path d="m15 6-6 6 6 6"/>', sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.4 1.4M17.6 17.6 19 19M5 19l1.4-1.4M17.6 6.4 19 5"/>',
    bell: '<path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4z"/><path d="M10 21h4"/>', phone: '<rect x="7" y="2" width="10" height="20" rx="3"/><path d="M11 18h2"/>'
  };
  const ic = (n, s) => `<svg class="ic" width="${s || 22}" height="${s || 22}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${ICON[n]}</svg>`;

  /* ---------------- التنقل ---------------- */
  let tab = 'home';
  const TABS = [['home', 'الرئيسية', 'home'], ['journal', 'الدفتر', 'book'], ['events', 'الغيابات', 'calx'], ['units', 'المقاطع', 'layers'], ['settings', 'الإعدادات', 'sliders']];
  const jf = { from: '', to: '', mode: 'all', cls: '', q: '' };
  function go(t) { tab = t; window.scrollTo(0, 0); render(); }
  function render() {
    $('#nav').innerHTML = TABS.map(t => `<button data-t="${t[0]}" class="${t[0] === tab ? 'on' : ''}" aria-label="${t[1]}">${ic(t[2], 23)}<span>${t[1]}</span></button>`).join('');
    $$('#nav button').forEach(b => b.onclick = () => go(b.dataset.t));
    ({ home: vHome, journal: vJournal, events: vEvents, units: vUnits, settings: vSettings })[tab]();
  }
  function toast(msg) { const t = document.createElement('div'); t.className = 'toast'; t.textContent = msg; $('#toast').appendChild(t); setTimeout(() => t.remove(), 2600); }

  /* ---------------- ورقة الدفتر ---------------- */
  const HEADER = dom => `<div class="gov">الجمهورية الجزائرية الديمقراطية الشعبية — وزارة التربية الوطنية</div>
<div class="titlebar">الدفتر اليومي</div>
<table class="info"><tr><td style="width:34%"><span class="lb">اسم المؤسسة :</span> ${esc(S.settings.school)}</td>
<td style="width:38%"><span class="lb">الميدان :</span> ${esc(dom || '')}</td>
<td style="width:28%"><span class="lb">السنة الدراسية :</span> <bdi dir="ltr">${esc(S.settings.year)}</bdi></td></tr></table><div class="gap"></div>`;
  const THEAD = '<colgroup><col style="width:19%"><col style="width:13%"><col style="width:29%"><col style="width:24%"><col style="width:15%"></colgroup><thead><tr><th>التاريخ والساعة</th><th>رقم الوحدة</th><th>الأهداف التعليمية</th><th>محتوى التعلم</th><th>ملاحظات</th></tr></thead>';
  const FOOT = () => `<div class="foot"><table class="sign"><tr>
<td><span class="box"></span><div class="sl">الأستاذ(ة)</div><div class="sn">${esc(S.settings.teacher)}</div></td>
<td><span class="box"></span><div class="sl">المدير(ة)</div><div class="sn"></div></td>
<td><span class="box"></span><div class="sl">المفتش</div><div class="sn"></div></td></tr></table></div>`;
  const bdi = d => `<bdi dir="ltr">${E.FMT(d)}</bdi>`;
  const bar = (name, extra, dateHtml, tag) => `<tr class="day"><td colspan="5"><div class="bar"><span class="rt"><span class="dn">${name}</span><span class="dx">${extra || ''}</span>${tag || ''}</span><span class="dd">${dateHtml}</span></div></td></tr>`;
  const chips = (lv, lt) => `<div class="cls"><span class="chip y">سنة</span><span class="chip n">${lv}</span><span class="chip l">${esc(lt)}</span></div>`;
  const paper = (dom, inner) => `<section class="page">${HEADER(dom)}<table class="main">${THEAD}<tbody>${inner}</tbody></table>${FOOT()}</section>`;
  function slotRow(s, hl) {
    const left = `<td class="slot">${chips(s.lv, s.lt)}<div class="time"><bdi dir="ltr">${s.t1} - ${s.t2}</bdi></div></td>`;
    const blank = '<td class="blank"></td><td class="blank"></td><td class="blank"></td>';
    const cls = 'r' + (hl && hl === s.key ? ' hl' : '');
    if (s.status === 'end') return `<tr class="${cls}">${left}${blank}<td class="n">انتهت الحصص المبرمجة</td></tr>`;
    if (s.status === 'missed') return `<tr class="${cls}">${left}${blank}<td class="n red">لم تنجز الحصة بسبب ${esc(s.reason)}</td></tr>`;
    const lab = s.labels.map(x => `<div class="lab">${esc(x)}</div>`).join('<div class="plus">+</div>');
    const bul = L => L.map(x => `<div class="it">${L.length > 1 ? '• ' : ''}${esc(x)}</div>`).join('') || (s.missing ? '<div class="nodata">لم تُدخل بيانات هذه الحصة (تبويب «المقاطع»)</div>' : '');
    if (s.status === 'sick') return `<tr class="${cls}">${left}<td class="u">${lab}</td><td class="t">${bul(s.obj)}</td><td class="t">${bul(s.cnt)}</td><td class="n red">لم تنجز الحصة بسبب ${esc(s.reason)}</td></tr>`;
    const notes = [];
    if (s.merged) notes.push(s.lv <= 3 ? 'دمج وحدتين لمواكبة التدرج السنوي' : 'دمج حصتين لمواكبة التدرج السنوي');
    if (s.aligned) notes.push('✔ تطابق مع التدرج السنوي ابتداءً من هذه الحصة');
    return `<tr class="${cls}">${left}<td class="u">${lab}</td><td class="t">${bul(s.obj)}</td><td class="t">${bul(s.cnt)}</td><td class="n">${notes.map(x => `<div class="nt${x[0] === '✔' ? ' ok' : ''}">${esc(x)}</div>`).join('')}</td></tr>`;
  }
  function pageHTML(p, hl) {
    if (p.type === 'intro') return paper('', bar('الفترة السابقة لبدء العمل', '', `من <bdi dir="ltr">${E.FMT(p.from)}</bdi> إلى <bdi dir="ltr">${E.FMT(p.to)}</bdi>`) + `<tr class="big"><td colspan="5" class="bigtxt red">${esc(p.note)}</td></tr>`);
    if (p.type === 'break') return paper('', p.days.map(d => bar(d.name, '', bdi(d.date)) + `<tr class="big short"><td colspan="5" class="bigtxt">${esc(p.label)}</td></tr>`).join(''));
    const dom = p.domains.map(d => PLAN.domains[d]).join(' / ');
    return paper(dom, bar(p.name, p.week ? '· الأسبوع ' + p.week : '', bdi(p.date), p.future ? '<span class="future-tag">حصة مقررة</span>' : '') + p.slots.map(s => slotRow(s, hl)).join(''));
  }
  const dateOf = p => p.date || (p.days ? p.days[0].date : p.from);
  const zoomFor = () => Math.min(1, (Math.min(document.documentElement.clientWidth || window.innerWidth, 1080) - 32) / (210 * 96 / 25.4));
  function fitSheets() { const w = $('.sheets'); if (w) w.style.zoom = zoomFor(); }
  window.addEventListener('resize', fitSheets);

  /* ---------------- مساعدات العرض ---------------- */
  function statusOf(x) { return x.diff == null ? { c: '#a59f95', t: '—', k: '' } : x.diff >= 0 ? { c: '#43d98a', t: x.diff === 0 ? 'مطابق' : 'متقدم ' + x.diff, k: 'ok' } : x.diff === -1 ? { c: '#ffb340', t: 'متأخر 1', k: 'or' } : { c: '#ff6257', t: 'متأخر ' + (-x.diff), k: 'bad' }; }
  function ring(pct, color, txt) {
    const r = 22, c = 2 * Math.PI * r;
    return `<svg class="ring" viewBox="0 0 56 56"><circle cx="28" cy="28" r="${r}" class="rt"/><circle cx="28" cy="28" r="${r}" class="rp" stroke="${color}" stroke-dasharray="${(c * Math.max(.02, pct)).toFixed(1)} ${c.toFixed(1)}" transform="rotate(-90 28 28)"/><text x="28" y="34" text-anchor="middle">${esc(txt)}</text></svg>`;
  }
  const classChip = (lv, lt) => `${lv}${lt}`;

  /* ---------------- الرئيسية ---------------- */
  function vHome() {
    const t = todayISO(), r = E.simulate(S, t), days = r.pages.filter(p => p.type === 'day');
    const today = days.find(p => p.date === t), upcoming = days.filter(p => p.date > t).slice(0, 8);
    const brk = r.pages.find(p => p.type === 'break' && p.days.some(d => d.date === t));
    const h = new Date().getHours(), greet = h < 12 ? 'صباح الخير' : h < 18 ? 'نهارك سعيد' : 'مساء الخير';
    const first = (S.settings.teacher || '').split(' ').slice(-1)[0] || '';
    const miss = {};
    days.filter(p => p.date >= t).forEach(p => p.slots.forEach(s => { if (s.missing && s.status !== 'missed') (miss['سنة ' + s.lv + ' — ' + p.domains.map(d => PLAN.domains[d]).join('/')] = 1); }));
    const missKeys = Object.keys(miss);
    const sum = r.summary, nOk = sum.filter(x => x.diff != null && x.diff >= 0).length, nBad = sum.filter(x => x.diff != null && x.diff < 0).length;
    let hero;
    if (today) {
      const done = today.slots.filter(s => s.status === 'done' || s.status === 'sick').length;
      hero = `<div><span class="eyebrow">${ic('sun', 15)} حصص اليوم</span><h3>${today.slots.length} حصص<em>${fmtLong(t)}</em></h3>
<div class="mute sm">${done ? 'مبرمجة وفق التدرج السنوي' : 'سُجّل اليوم كله كغياب'}</div>
<div class="actions"><button class="btn-or" id="hAbs">${ic('calx', 19)} لم أعمل اليوم</button><button class="btn-gl" id="hSheet">${ic('book', 19)} ورقة اليوم</button></div></div>
<div class="slots">${today.slots.map(s => `<div class="srow ${s.status === 'missed' ? 'miss' : ''}"><span class="t">${s.t1} - ${s.t2}</span><span class="c">${classChip(s.lv, s.lt)}</span><span class="l">${s.status === 'missed' ? esc(s.reason) : s.status === 'end' ? 'انتهت الحصص المبرمجة' : esc(s.labels.join(' + '))}</span></div>`).join('')}</div>`;
    } else {
      const nx = upcoming[0];
      hero = `<div><span class="eyebrow">${ic('sun', 15)} اليوم</span><h3>${brk ? esc(brk.label) : 'لا حصص اليوم'}<em>${fmtLong(t)}</em></h3>
<div class="mute sm">${nx ? 'الحصص القادمة: ' + fmtLong(nx.date) : 'استرح قليلاً'}</div>
<div class="actions"><button class="btn-or" id="hAbs">${ic('calx', 19)} تسجيل يوم غياب</button></div></div>
<div class="slots">${nx ? nx.slots.map(s => `<div class="srow"><span class="t">${s.t1} - ${s.t2}</span><span class="c">${classChip(s.lv, s.lt)}</span><span class="l">${s.labels ? esc(s.labels.join(' + ')) : ''}</span></div>`).join('') : ''}</div>`;
    }
    $('#view').innerHTML = `
<div class="top"><div class="who"><div class="avatar">${esc((S.settings.teacher || 'د').trim().charAt(0))}</div><div><div class="hello">${greet} 👋</div><b>${esc(first ? 'أ. ' + S.settings.teacher : 'أستاذ')}</b></div></div>
<div class="glass datepill">${E.FMT(t)}</div></div>
<h1 class="hero">دفتر منظّم،<br><span>تدرّج مضبوط!</span></h1>
<div class="glass searchbar">${ic('search', 20)}<input id="hq" placeholder="ابحث في الدفتر: قسم، وحدة، سبب غياب…"><button class="ibtn sm2 or" id="hqb" aria-label="بحث">${ic('chev', 18)}</button></div>
<div class="sec-h"><h2>أقسامي</h2><span class="mute sm">اضغط لعرض أوراق القسم</span></div>
<div class="tiles">${sum.map(x => { const st = statusOf(x); return `<button class="tile" data-k="${esc(x.key)}">${ring(x.total ? x.covered / x.total : 0, st.c, x.lv + x.lt)}<div class="nm">${x.covered}/${x.total}</div><div class="nm" style="color:${st.c}">${st.t}</div></button>`; }).join('')}</div>
<div class="glass promo mt">${hero}</div>
<div class="stat3 mt"><div class="glass stat ok"><b>${nOk}</b><span>أقسام مطابقة</span></div><div class="glass stat bad"><b>${nBad}</b><span>أقسام متأخرة</span></div><div class="glass stat or"><b>${S.events.length}</b><span>أيام غياب</span></div></div>
${missKeys.length ? `<div class="warnbar mt">${ic('alert', 24)}<div class="grow"><b>ينقصك محتوى بعض الحصص القادمة</b><br><span class="sm">${esc(missKeys.slice(0, 4).join('، '))}${missKeys.length > 4 ? '…' : ''}</span></div><button class="btn-or" id="hUnits" style="padding:8px 16px">أضِفه</button></div>` : ''}
<div class="sec-h"><h2>الحصص القادمة</h2><button class="lnk" id="hAll">عرض الكل</button></div>
<div class="hscroll">${upcoming.map(p => `<div class="dcard"><div class="dh"><span class="dn">${+p.date.slice(8)}</span><span class="dm">${mon(p.date)} · ${p.name}</span></div>
${p.slots.map(s => `<div class="ln"><b>${classChip(s.lv, s.lt)}</b><span>${s.status === 'missed' ? esc(s.reason) : s.labels ? esc(s.labels.join(' + ')) : '—'}</span></div>`).join('')}
<button class="add" data-d="${p.date}" aria-label="تسجيل غياب">${ic('plus', 18)}</button></div>`).join('') || '<div class="glass empty" style="width:100%">لا توجد حصص قادمة ضمن الفترة المحسوبة (راجع «آخر يوم يُحسب» في الإعدادات)</div>'}</div>`;
    $('#hAbs').onclick = () => openAbsence({ date: t });
    if ($('#hSheet')) $('#hSheet').onclick = () => { Object.assign(jf, { from: t, to: t, mode: 'all', cls: '', q: '' }); go('journal'); };
    if ($('#hUnits')) $('#hUnits').onclick = () => go('units');
    $('#hAll').onclick = () => { Object.assign(jf, { from: t, to: S.settings.endDate, mode: 'future', cls: '', q: '' }); go('journal'); };
    const sq = () => { Object.assign(jf, { from: S.settings.startDate, to: S.settings.endDate, mode: 'all', cls: '', q: $('#hq').value.trim() }); go('journal'); };
    $('#hqb').onclick = sq; $('#hq').onkeydown = e => { if (e.key === 'Enter') sq(); };
    $$('.tile').forEach(b => b.onclick = () => { Object.assign(jf, { from: S.settings.startDate, to: S.settings.endDate, mode: 'all', cls: b.dataset.k, q: '' }); go('journal'); });
    $$('.dcard .add').forEach(b => b.onclick = () => openAbsence({ date: b.dataset.d }));
  }

  /* ---------------- الدفتر ---------------- */
  function vJournal() {
    const t = todayISO(), r = E.simulate(S, t);
    if (!jf.from) { jf.from = S.settings.startDate; jf.to = S.settings.endDate; }
    const q = jf.q.toLowerCase();
    const text = p => p.slots ? p.slots.map(s => ['سنة', s.lv, s.lt, (s.labels || []).join(' '), (s.obj || []).join(' '), (s.cnt || []).join(' '), s.reason || ''].join(' ')).join(' ').toLowerCase() : '';
    const pages = r.pages.filter(p => {
      const d = dateOf(p); if (d < jf.from || d > jf.to) return false;
      if (jf.mode === 'past' && d > t) return false; if (jf.mode === 'future' && d <= t) return false;
      if (jf.cls && !(p.slots && p.slots.some(s => s.key === jf.cls))) return false;
      if (q && !text(p).includes(q)) return false;
      return true;
    });
    const cl = classesOf();
    $('#view').innerHTML = `
<div class="page-h no-print"><div><h1>الدفتر</h1><p>${pages.length} صفحة · كل يوم صفحة A4</p></div><button class="btn-or" id="jp">${ic('print', 19)} طباعة / PDF</button></div>
<div class="glass fbar no-print">
<div class="glass searchbar" style="height:46px;box-shadow:none">${ic('search', 19)}<input id="jq" value="${esc(jf.q)}" placeholder="ابحث: وحدة، هدف، سبب غياب…"></div>
<div class="chiprow"><button class="chipb ${jf.cls ? '' : 'on'}" data-c="">كل الأقسام</button>${cl.map(c => `<button class="chipb ${jf.cls === c.key ? 'on' : ''}" data-c="${esc(c.key)}">سنة ${c.lv} ${esc(c.lt)}</button>`).join('')}</div>
<div class="row"><div class="seg" id="jm">${[['all', 'الكل'], ['past', 'الماضي'], ['future', 'القادم']].map(m => `<button data-m="${m[0]}" class="${jf.mode === m[0] ? 'on' : ''}">${m[1]}</button>`).join('')}</div>
<label class="f grow" style="min-width:140px">من<input type="date" class="inp" id="jf1" value="${jf.from}"></label><label class="f grow" style="min-width:140px">إلى<input type="date" class="inp" id="jf2" value="${jf.to}"></label></div>
<div class="mute sm">للحفظ كـ PDF: اضغط «طباعة»، اختر «حفظ بصيغة PDF»، الحجم A4، وأزل «الرأس والتذييل».</div></div>
<div class="sheets" style="zoom:${zoomFor()}">${pages.map(p => pageHTML(p, jf.cls)).join('') || '<div class="glass empty" style="width:100%">لا صفحات مطابقة للتصفية</div>'}</div>`;
    $('#jp').onclick = () => window.print();
    $$('.chipb').forEach(b => b.onclick = () => { jf.cls = b.dataset.c; vJournal(); });
    $$('#jm button').forEach(b => b.onclick = () => { jf.mode = b.dataset.m; vJournal(); });
    $('#jf1').onchange = e => { jf.from = e.target.value; vJournal(); }; $('#jf2').onchange = e => { jf.to = e.target.value; vJournal(); };
    let tm; $('#jq').oninput = e => { clearTimeout(tm); tm = setTimeout(() => { jf.q = e.target.value.trim(); const pos = e.target.selectionStart; vJournal(); const i = $('#jq'); i.focus(); try { i.setSelectionRange(pos, pos); } catch (x) {} }, 350); };
    fitSheets();
  }

  /* ---------------- الغيابات ---------------- */
  const REASONS = ['المرض', 'اجتماع تنسيقي', 'حضور نصف يوم تكويني', 'الانتخابات (المؤسسة مركز اقتراع)', 'إضراب', 'ظروف جوية', 'نشاط مدرسي'];
  const SCOPE = { all: 'اليوم كله', am: 'صباحاً', pm: 'بعد الظهر', custom: 'أقسام محددة' };
  function vEvents() {
    const evs = S.events.map((e, i) => ({ e, i })).sort((a, b) => b.e.date.localeCompare(a.e.date));
    $('#view').innerHTML = `
<div class="page-h"><div><h1>الغيابات</h1><p>أيام لم تعمل فيها — تُسجَّل في الملاحظات وتُعوَّض بدمج الوحدات تلقائياً</p></div><button class="btn-or" id="eAdd">${ic('plus', 19)} إضافة</button></div>
<div style="display:flex;flex-direction:column;gap:12px">${evs.map(({ e, i }) => `<div class="glass ev"><div class="dt"><b>${+e.date.slice(8)}</b><small>${mon(e.date)}</small></div>
<div class="bd"><h4>${esc(e.reason)}</h4><div class="tags"><span class="tag">${SCOPE[e.scope]}${e.scope === 'custom' ? ' (' + (e.keys || []).length + ')' : ''}</span>${e.showContent ? '<span class="tag or">يُكتب المقرر</span>' : ''}<span class="tag dim">${E.DAYN[E.P(e.date).getUTCDay()]}</span></div></div>
<button class="ibtn sm2" data-ed="${i}" aria-label="تعديل">${ic('pencil', 17)}</button><button class="ibtn sm2" data-dl="${i}" aria-label="حذف" style="color:var(--bad)">${ic('trash', 17)}</button></div>`).join('') || '<div class="glass empty">لا شيء بعد. اضغط «إضافة» لتسجيل يوم لم تعمل فيه.</div>'}</div>`;
    $('#eAdd').onclick = () => openAbsence({});
    $$('[data-ed]').forEach(b => b.onclick = () => openAbsence({ idx: +b.dataset.ed }));
    $$('[data-dl]').forEach(b => b.onclick = () => { if (confirm('حذف هذا اليوم؟ ستُعاد الحصص إلى جدولها.')) { S.events.splice(+b.dataset.dl, 1); save(); toast('تم الحذف'); render(); } });
  }
  function openAbsence(init) {
    const cur = init.idx != null ? S.events[init.idx] : null;
    const ev = cur ? clone(cur) : { date: init.date || todayISO(), scope: 'all', reason: '', showContent: false, keys: [] };
    ev.keys = ev.keys || [];
    const root = $('#sheet-root');
    function draw() {
      const dow = E.P(ev.date).getUTCDay(), sl = (S.timetable[dow] || []).slice().sort((a, b) => a.t1.localeCompare(b.t1));
      root.innerHTML = `<div class="ov" id="ov"><div class="sheet"><div class="grab"></div>
<h3>${cur ? 'تعديل يوم' : 'يوم لم أعمل فيه'}</h3><div class="mute sm">${fmtLong(ev.date)}</div>
<div class="fld"><label class="f">التاريخ<input type="date" class="inp" id="aD" value="${ev.date}"></label></div>
${sl.length ? '' : '<div class="warnbar fld sm">لا حصص في هذا اليوم حسب استعمال الزمن، لن يتأثر الدفتر.</div>'}
<div class="fld"><label class="f">الحصص التي لم تُنجز</label><div class="seg" id="aS">${Object.keys(SCOPE).map(k => `<button data-s="${k}" class="${ev.scope === k ? 'on' : ''}">${SCOPE[k]}</button>`).join('')}</div></div>
${ev.scope === 'custom' ? `<div class="fld chiprow" style="flex-wrap:wrap">${sl.map(s => { const k = s.lv + s.lt + '@' + s.t1; return `<button class="chipb ${ev.keys.includes(k) ? 'on' : ''}" data-k="${esc(k)}">سنة ${s.lv} ${esc(s.lt)} · ${s.t1}</button>`; }).join('') || '<span class="mute sm">لا حصص</span>'}</div>` : ''}
<div class="fld"><label class="f">السبب</label><div class="chiprow" style="flex-wrap:wrap;margin-bottom:8px">${REASONS.map(r => `<button class="chipb ${ev.reason === r ? 'on' : ''}" data-r="${esc(r)}">${esc(r)}</button>`).join('')}</div><input class="inp" id="aR" value="${esc(ev.reason)}" placeholder="أو اكتب سبباً آخر"></div>
<div class="tgl fld"><div><b>اكتب المحتوى الذي كان مقرراً</b><small>مثل أيام المرض: تظهر التعلمات مع ملاحظة الغياب</small></div><span class="switch"><input type="checkbox" id="aC" ${ev.showContent ? 'checked' : ''}><i></i></span></div>
<div class="row fld" style="margin-top:18px"><button class="btn-or grow" id="aSave">${ic('check', 19)} حفظ</button><button class="btn-gl" id="aCancel">إلغاء</button></div></div></div>`;
      $('#ov').onclick = e => { if (e.target.id === 'ov') root.innerHTML = ''; };
      $('#aCancel').onclick = () => { root.innerHTML = ''; };
      $('#aD').onchange = e => { ev.reason = $('#aR').value; ev.showContent = $('#aC').checked; ev.date = e.target.value; ev.keys = []; draw(); };
      $$('#aS button').forEach(b => b.onclick = () => { ev.reason = $('#aR').value; ev.showContent = $('#aC').checked; ev.scope = b.dataset.s; draw(); });
      $$('[data-k]', root).forEach(b => b.onclick = () => { const k = b.dataset.k, i = ev.keys.indexOf(k); i < 0 ? ev.keys.push(k) : ev.keys.splice(i, 1); b.classList.toggle('on'); });
      $$('[data-r]', root).forEach(b => b.onclick = () => { $('#aR').value = b.dataset.r; $$('[data-r]', root).forEach(x => x.classList.toggle('on', x === b)); if (b.dataset.r === 'المرض') $('#aC').checked = true; });
      $('#aSave').onclick = () => {
        const reason = $('#aR').value.trim(); if (!ev.date || !reason) { toast('أدخل التاريخ والسبب'); return; }
        if (ev.scope === 'custom' && !ev.keys.length) { toast('اختر حصة واحدة على الأقل'); return; }
        const out = { date: ev.date, scope: ev.scope, reason: reason, showContent: $('#aC').checked }; if (ev.scope === 'custom') out.keys = ev.keys;
        if (cur) S.events[init.idx] = out; else S.events.push(out);
        save(); root.innerHTML = ''; toast('تم التسجيل — أُعيد ضبط الحصص تلقائياً'); render();
      };
    }
    draw();
  }

  /* ---------------- المقاطع ---------------- */
  let uSel = { lv: 1, dom: 2 };
  /* قراءة نص منسوخ من Excel: يدعم الخلايا متعددة الأسطر (بين علامتي تنصيص) والتنصيص المزدوج */
  function parseTSV(text) {
    const rows = []; let row = [], cur = '', q = false;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (q) { if (ch === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += ch; }
      else if (ch === '"' && cur === '') q = true;
      else if (ch === '\t') { row.push(cur); cur = ''; }
      else if (ch === '\n') { row.push(cur); rows.push(row); row = []; cur = ''; }
      else if (ch !== '\r') cur += ch;
    }
    row.push(cur); rows.push(row);
    return rows.map(r => r.map(x => x.trim())).filter(r => r.some(x => x));
  }
  function domainCodes(lv, dom) {
    const rows = PLAN[E.group(lv)], seen = [];
    rows.forEach(r => { for (let i = 1; i < r.length; i++) if (/^\d:/.test(r[i]) && r[i].split(':')[0] == dom && seen.indexOf(r[i]) < 0) seen.push(r[i]); });
    return seen;
  }
  function vUnits() {
    const codes = domainCodes(uSel.lv, uSel.dom);
    const filled = codes.filter(c => { const u = E.unit(S, uSel.lv, c); return u && (u.o || u.c); }).length;
    $('#view').innerHTML = `
<div class="page-h"><div><h1>المقاطع</h1><p>التعلمات ومحتوى كل حصة، لكل سنة وميدان</p></div></div>
<div class="glass pad"><div class="chiprow" style="flex-wrap:wrap">${[1, 2, 3, 4, 5].map(v => `<button class="chipb ${uSel.lv === v ? 'on' : ''}" data-l="${v}">السنة ${v}</button>`).join('')}</div>
<div class="seg mt" id="uD" style="display:flex">${[1, 2, 3].map(v => `<button data-d="${v}" class="${uSel.dom === v ? 'on' : ''}" style="flex:1">${PLAN.domains[v]}</button>`).join('')}</div>
<div class="row mt" style="align-items:center"><div class="grow"><div class="prog"><i style="width:${codes.length ? filled / codes.length * 100 : 0}%"></i></div></div><b>${filled}/${codes.length}</b></div></div>
<details class="glass mt"><summary>لصق من Excel ${ic('chev', 18)}</summary><div class="in"><div class="mute sm" style="margin-bottom:8px">انسخ الأعمدة من Excel والصقها هنا؛ تُوزَّع الأسطر على الحصص بالترتيب الظاهر أدناه وتُحفظ مباشرة.</div>
<div class="row" style="flex-wrap:wrap;gap:8px;margin-bottom:8px"><select class="inp" id="ubo" style="flex:1;min-width:170px"><option value="oc">العمود 1: التعلمات · العمود 2: المحتوى</option><option value="co">العمود 1: المحتوى · العمود 2: التعلمات</option><option value="xoc">تجاهل العمود 1 · ثم التعلمات · ثم المحتوى</option><option value="xco">تجاهل العمود 1 · ثم المحتوى · ثم التعلمات</option></select>
<select class="inp" id="ubt" style="flex:1;min-width:150px"><option value="all">توزيع على كل الحصص</option><option value="U">الوحدات التعلمية فقط</option></select></div>
<label class="sm" style="display:flex;gap:8px;align-items:center;margin-bottom:8px"><input type="checkbox" id="ubh"> السطر الأول عناوين (تجاهله)</label>
<textarea class="inp" id="ub" placeholder="التعلمات ⇥ محتوى التعلم"></textarea><button class="btn-gl mt" id="ubb">تعبئة وحفظ</button></div></details>
<div style="display:flex;flex-direction:column;gap:12px;margin-top:14px">${codes.map((c, i) => { const u = E.unit(S, uSel.lv, c) || { o: '', c: '' }; return `<div class="glass ucard"><h3><span class="num">${i + 1}</span>${esc(E.label(c, uSel.lv))}</h3>
<label class="f">الأهداف التعليمية (التعلمات)<textarea class="inp" data-c="${esc(c)}" data-k="o">${esc(u.o)}</textarea></label>
<label class="f">محتوى التعلم<textarea class="inp" data-c="${esc(c)}" data-k="c" style="min-height:62px">${esc(u.c)}</textarea></label></div>`; }).join('')}</div>
<div class="stickysave"><button class="btn-or" id="us" style="padding:13px 34px">${ic('check', 20)} حفظ هذا الميدان</button></div>
<div class="glass pad mt"><div class="row"><button class="btn-gl" id="ue">${ic('down', 18)} تصدير المقاطع</button><label class="btn-gl" style="cursor:pointer">${ic('up', 18)} استيراد<input type="file" id="ui" accept=".json" hidden></label></div></div>`;
    $$('[data-l]').forEach(b => b.onclick = () => { uSel.lv = +b.dataset.l; vUnits(); });
    $$('#uD button').forEach(b => b.onclick = () => { uSel.dom = +b.dataset.d; vUnits(); });
    $('#us').onclick = () => {
      S.units[uSel.lv] = S.units[uSel.lv] || {};
      codes.forEach(c => { const o = $('textarea[data-c="' + c + '"][data-k="o"]').value.trim(), ct = $('textarea[data-c="' + c + '"][data-k="c"]').value.trim(); S.units[uSel.lv][c] = { o: o, c: ct }; });
      save(); toast('تم الحفظ'); vUnits();
    };
    $('#ubb').onclick = () => {
      const mode = $('#ubo').value, only = $('#ubt').value, skip = mode[0] === 'x' ? 1 : 0, order = mode.slice(skip);
      let rows = parseTSV($('#ub').value);
      if ($('#ubh').checked) rows = rows.slice(1);
      if (!rows.length) { toast('الصق البيانات أولاً'); return; }
      const targets = codes.filter(c => only !== 'U' || c.split(':')[1] === 'U'), n = Math.min(rows.length, targets.length);
      S.units[uSel.lv] = S.units[uSel.lv] || {};
      for (let i = 0; i < n; i++) { const a1 = rows[i][skip] || '', b1 = rows[i][skip + 1] || ''; S.units[uSel.lv][targets[i]] = order === 'oc' ? { o: a1, c: b1 } : { o: b1, c: a1 }; }
      save(); vUnits();
      toast(rows.length === targets.length ? 'عُبّئت وحُفظت ' + n + ' حصة' : 'عُبّئت ' + n + ' حصة — الأسطر: ' + rows.length + ' والحصص: ' + targets.length);
    };
    $('#ue').onclick = () => download('units.json', JSON.stringify(S.units, null, 1));
    $('#ui').onchange = ev => readFile(ev, t => { const o = JSON.parse(t); Object.keys(o).forEach(lv => { S.units[lv] = Object.assign(S.units[lv] || {}, o[lv]); }); save(); toast('تم الاستيراد'); vUnits(); });
  }

  /* ---------------- الإعدادات ---------------- */
  let deferred = null;
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferred = e; if (tab === 'settings') vSettings(); });
  const DN = ['الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس'];
  function vSettings() {
    const s = S.settings, cl = classesOf();
    $('#view').innerHTML = `
<div class="page-h"><div><h1>الإعدادات</h1><p>كل تغيير يُحفظ فوراً ويُعاد حساب الدفتر</p></div></div>
${deferred ? `<div class="glass pad" style="display:flex;gap:14px;align-items:center;margin-bottom:12px">${ic('phone', 28)}<div class="grow"><b>ثبّت التطبيق على هاتفك</b><div class="mute sm">يعمل دون اتصال وبشاشة كاملة</div></div><button class="btn-or" id="inst">تثبيت</button></div>` : ''}
<details class="glass" open><summary>عام ${ic('chev', 18)}</summary><div class="in"><div class="grid2">
<label class="f">اسم الأستاذ(ة)<input class="inp" id="sT" value="${esc(s.teacher)}"></label>
<label class="f">اسم المؤسسة<input class="inp" id="sc" value="${esc(s.school)}"></label>
<label class="f">السنة الدراسية<input class="inp" id="sy" value="${esc(s.year)}"></label>
<label class="f">أول يوم عمل فعلي<input type="date" class="inp" id="sd" value="${s.startDate}"></label>
<label class="f">آخر يوم يُحسب في الدفتر<input type="date" class="inp" id="se" value="${s.endDate}"></label>
<label class="f">أقصى وحدات في الحصة<select class="inp" id="sm">${[1, 2, 3].map(v => `<option ${v == s.maxMerge ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
<label class="f">بداية الأسابيع غير المنجزة<input type="date" class="inp" id="si" value="${s.introFrom}"></label>
<label class="f">ملاحظة تلك الأسابيع<input class="inp" id="sn" value="${esc(s.introNote)}"></label></div></div></details>
<details class="glass mt"><summary>استعمال الزمن ${ic('chev', 18)}</summary><div class="in">${DN.map((n, d) => `<div style="margin-bottom:14px"><div class="row" style="justify-content:space-between;align-items:center;margin-bottom:8px"><b>${n}</b><button class="btn-gl" data-add="${d}" style="padding:6px 14px">${ic('plus', 16)} حصة</button></div>
${(S.timetable[d] || []).map((x, i) => `<div class="tt-row"><input type="time" class="inp" data-f="t1" data-d="${d}" data-i="${i}" value="${x.t1}"><input type="time" class="inp" data-f="t2" data-d="${d}" data-i="${i}" value="${x.t2}"><select class="inp" data-f="lv" data-d="${d}" data-i="${i}">${[1, 2, 3, 4, 5].map(v => `<option ${v == x.lv ? 'selected' : ''}>${v}</option>`).join('')}</select><input class="inp" data-f="lt" data-d="${d}" data-i="${i}" value="${esc(x.lt)}"><button class="ibtn sm2" data-rm="${d}:${i}" style="color:var(--bad)">${ic('trash', 16)}</button></div>`).join('') || '<div class="mute sm">لا حصص</div>'}</div>`).join('')}
<div class="mute sm">القسم ذو الحصة الواحدة يُقارن بنهاية الأسبوع، وذو الحصتين تُقارن حصتاه بحصتي المخطط.</div></div></details>
<details class="glass mt"><summary>الحصص المحذوفة من التدرج ${ic('chev', 18)}</summary><div class="in">
<div class="tgl"><div><b>الإدماجية 01</b><small>لكل الأقسام</small></div><span class="switch"><input type="checkbox" id="k1" ${s.skipI1 ? 'checked' : ''}><i></i></span></div>
<div class="tgl"><div><b>الإدماجية 02</b><small>لكل الأقسام</small></div><span class="switch"><input type="checkbox" id="k2" ${s.skipI2 ? 'checked' : ''}><i></i></span></div>
<div class="tgl"><div><b>الإدماج الكلي</b><small>لكل الأقسام</small></div><span class="switch"><input type="checkbox" id="k3" ${s.skipK ? 'checked' : ''}><i></i></span></div>
<h4 style="margin:16px 0 8px">استثناءات حسب القسم</h4>
${cl.map(c => { const x = (s.classSkip || {})[c.key] || {}; return `<div class="row" style="justify-content:space-between;align-items:center;padding:8px 0;border-top:1px solid var(--line)"><b>سنة ${c.lv} ${esc(c.lt)}</b><div class="row" style="gap:16px">${[['I1', 'إدماجية 01'], ['I2', 'إدماجية 02'], ['K', 'إدماج كلي']].map(t => `<label class="chkrow sm"><input type="checkbox" data-ck="${esc(c.key)}" data-t="${t[0]}" ${x[t[0]] ? 'checked' : ''}> ${t[1]}</label>`).join('')}</div></div>`; }).join('')}</div></details>
<details class="glass mt"><summary>العطل ${ic('chev', 18)}</summary><div class="in">${S.breaks.map((b, i) => `<div class="tt-row" style="grid-template-columns:1fr 1fr 1.3fr 42px"><input type="date" class="inp" data-b="from" data-i="${i}" value="${b.from}"><input type="date" class="inp" data-b="to" data-i="${i}" value="${b.to}"><input class="inp" data-b="label" data-i="${i}" value="${esc(b.label)}"><button class="ibtn sm2" data-bd="${i}" style="color:var(--bad)">${ic('trash', 16)}</button></div>`).join('')}<button class="btn-gl mt" id="ba">${ic('plus', 16)} إضافة عطلة</button></div></details>
<details class="glass mt"><summary>نسخة احتياطية ${ic('chev', 18)}</summary><div class="in"><div class="row"><button class="btn-or" id="xe">${ic('down', 18)} تصدير كل البيانات</button><label class="btn-gl" style="cursor:pointer">${ic('up', 18)} استيراد<input type="file" id="xi" accept=".json" hidden></label><button class="btn-gl danger" id="xr">إعادة الضبط</button></div>
<p class="mute sm">البيانات محفوظة في هذا المتصفح فقط؛ صدّرها قبل تغيير الجهاز.</p></div></details>`;
    const bind = (id, fn) => { const el = $('#' + id); el.onchange = () => { fn(el); save(); }; };
    bind('sT', e => s.teacher = e.value); bind('sc', e => s.school = e.value); bind('sy', e => s.year = e.value); bind('sd', e => s.startDate = e.value); bind('se', e => s.endDate = e.value); bind('sm', e => s.maxMerge = +e.value);
    bind('si', e => s.introFrom = e.value); bind('sn', e => s.introNote = e.value);
    bind('k1', e => s.skipI1 = e.checked); bind('k2', e => s.skipI2 = e.checked); bind('k3', e => s.skipK = e.checked);
    $$('[data-ck]').forEach(el => el.onchange = () => { s.classSkip = s.classSkip || {}; (s.classSkip[el.dataset.ck] = s.classSkip[el.dataset.ck] || {})[el.dataset.t] = el.checked; save(); });
    $$('[data-f]').forEach(el => el.onchange = () => { const x = S.timetable[el.dataset.d][+el.dataset.i]; x[el.dataset.f] = el.dataset.f === 'lv' ? +el.value : el.value.trim(); save(); });
    $$('[data-add]').forEach(b => b.onclick = () => { (S.timetable[b.dataset.add] = S.timetable[b.dataset.add] || []).push({ t1: '08:00', t2: '09:00', lv: 1, lt: 'أ' }); save(); keepOpen(); });
    $$('[data-rm]').forEach(b => b.onclick = () => { const p = b.dataset.rm.split(':'); S.timetable[p[0]].splice(+p[1], 1); save(); keepOpen(); });
    $$('[data-b]').forEach(el => el.onchange = () => { S.breaks[+el.dataset.i][el.dataset.b] = el.value; save(); });
    $$('[data-bd]').forEach(b => b.onclick = () => { S.breaks.splice(+b.dataset.bd, 1); save(); keepOpen(); });
    $('#ba').onclick = () => { S.breaks.push({ from: s.endDate, to: s.endDate, label: 'عطلة' }); save(); keepOpen(); };
    $('#xe').onclick = () => download('cahier-journal-backup.json', JSON.stringify(S, null, 1));
    $('#xi').onchange = ev => readFile(ev, t => { S = Object.assign(clone(DEFAULT_STATE), JSON.parse(t)); save(); toast('تم الاستيراد'); vSettings(); });
    $('#xr').onclick = () => { if (confirm('سيتم مسح كل بياناتك والعودة للإعدادات الافتراضية. متأكد؟')) { S = clone(DEFAULT_STATE); save(); toast('أُعيد الضبط'); vSettings(); } };
    if ($('#inst')) $('#inst').onclick = () => { deferred.prompt(); deferred = null; };
  }
  function keepOpen() { const open = $$('#view details').map(d => d.open); vSettings(); $$('#view details').forEach((d, i) => d.open = open[i]); }

  function download(name, text) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' })); a.download = name; a.click(); }
  function readFile(ev, cb) { const f = ev.target.files[0]; if (!f) return; const r = new FileReader(); r.onload = () => { try { cb(r.result); } catch (e) { toast('ملف غير صالح'); } }; r.readAsText(f); }

  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) navigator.serviceWorker.register('sw.js').catch(() => {});
  render();
})();
