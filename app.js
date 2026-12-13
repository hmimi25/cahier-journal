(function () {
  'use strict';
  const E = Engine, KEY = 'cj_state_v1';
  const $ = (s, r) => (r || document).querySelector(s);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const clone = o => JSON.parse(JSON.stringify(o));
  const todayISO = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  let S = load();
  let view = { from: '', to: '', mode: 'all' };

  function load() {
    try { const raw = localStorage.getItem(KEY); if (raw) { const o = JSON.parse(raw); return Object.assign(clone(DEFAULT_STATE), o, { settings: Object.assign(clone(DEFAULT_STATE.settings), o.settings || {}) }); } } catch (e) {}
    return clone(DEFAULT_STATE);
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} }
  const classesOf = () => { const m = {}; Object.values(S.timetable).forEach(a => a.forEach(s => { m[s.lv + s.lt] = { lv: +s.lv, lt: s.lt }; })); return Object.keys(m).sort().map(k => Object.assign({ key: k }, m[k])); };

  /* ---------------- تبويبات ---------------- */
  document.querySelectorAll('#tabs button').forEach(b => b.onclick = () => show(b.dataset.tab));
  function show(t) {
    document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === t));
    document.querySelectorAll('.tab').forEach(s => s.hidden = s.id !== 'tab-' + t);
    ({ journal: rJournal, events: rEvents, timetable: rTimetable, units: rUnits, settings: rSettings })[t]();
  }

  /* ---------------- الدفتر ---------------- */
  const HEADER = dom => `<div class="gov">الجمهورية الجزائرية الديمقراطية الشعبية — وزارة التربية الوطنية</div>
<div class="titlebar">الدفتر اليومي</div>
<table class="info"><tr><td style="width:55%"><span class="lb">اسم المؤسسة :</span> ${esc(S.settings.school)}</td>
<td style="width:45%"><span class="lb">الميدان :</span> ${esc(dom || '')}</td></tr></table><div class="gap"></div>`;
  const THEAD = '<colgroup><col style="width:19%"><col style="width:13%"><col style="width:29%"><col style="width:24%"><col style="width:15%"></colgroup><thead><tr><th>التاريخ والساعة</th><th>رقم الوحدة</th><th>الأهداف التعليمية</th><th>محتوى التعلم</th><th>ملاحظات</th></tr></thead>';
  const FOOT = '<div class="foot"><div class="cap">للتوقيع</div><table class="sign"><tr><td><span class="box"></span>الأستاذ(ة)</td><td><span class="box"></span>المدير(ة)</td><td><span class="box"></span>المفتش</td></tr></table></div>';
  const bdi = d => `<bdi dir="ltr">${E.FMT(d)}</bdi>`;
  const bar = (name, extra, dateHtml, tag) => `<tr class="day"><td colspan="5"><div class="bar"><span class="rt"><span class="dn">${name}</span><span class="dx">${extra || ''}</span>${tag || ''}</span><span class="dd">${dateHtml}</span></div></td></tr>`;
  const chips = (lv, lt) => `<div class="cls"><span class="chip y">سنة</span><span class="chip n">${lv}</span><span class="chip l">${esc(lt)}</span></div>`;
  const page = (dom, inner) => `<section class="page">${HEADER(dom)}<table class="main">${THEAD}<tbody>${inner}</tbody></table>${FOOT}</section>`;
  function slotRow(s) {
    const left = `<td class="slot">${chips(s.lv, s.lt)}<div class="time"><bdi dir="ltr">${s.t1} - ${s.t2}</bdi></div></td>`;
    const blank = '<td class="blank"></td><td class="blank"></td><td class="blank"></td>';
    if (s.status === 'end') return `<tr class="r">${left}${blank}<td class="n">انتهت الحصص المبرمجة</td></tr>`;
    if (s.status === 'missed') return `<tr class="r">${left}${blank}<td class="n red">لم تنجز الحصة بسبب ${esc(s.reason)}</td></tr>`;
    const lab = s.labels.map(x => `<div class="lab">${esc(x)}</div>`).join('<div class="plus">+</div>');
    const bul = L => L.map(x => `<div class="it">${L.length > 1 ? '• ' : ''}${esc(x)}</div>`).join('') || (s.missing ? '<div class="nodata">لم تُدخل بيانات هذه الحصة (تبويب «المقاطع التعلمية»)</div>' : '');
    if (s.status === 'sick') return `<tr class="r">${left}<td class="u">${lab}</td><td class="t">${bul(s.obj)}</td><td class="t">${bul(s.cnt)}</td><td class="n red">لم تنجز الحصة بسبب ${esc(s.reason)}</td></tr>`;
    const notes = [];
    if (s.merged) notes.push(s.lv <= 3 ? 'دمج وحدتين لمواكبة التدرج السنوي' : 'دمج حصتين لمواكبة التدرج السنوي');
    if (s.aligned) notes.push('✔ تطابق مع التدرج السنوي ابتداءً من هذه الحصة');
    return `<tr class="r">${left}<td class="u">${lab}</td><td class="t">${bul(s.obj)}</td><td class="t">${bul(s.cnt)}</td><td class="n">${notes.map(x => `<div class="nt${x[0] === '✔' ? ' ok' : ''}">${esc(x)}</div>`).join('')}</td></tr>`;
  }
  function pageHTML(p) {
    if (p.type === 'intro') return page('', bar('الفترة السابقة لبدء العمل', '', `من <bdi dir="ltr">${E.FMT(p.from)}</bdi> إلى <bdi dir="ltr">${E.FMT(p.to)}</bdi>`) + `<tr class="big"><td colspan="5" class="bigtxt red">${esc(p.note)}</td></tr>`);
    if (p.type === 'break') return page('', p.days.map(d => bar(d.name, '', bdi(d.date)) + `<tr class="big short"><td colspan="5" class="bigtxt">${esc(p.label)}</td></tr>`).join(''));
    const dom = p.domains.map(d => PLAN.domains[d]).join(' / ');
    return page(dom, bar(p.name, p.week ? '· الأسبوع ' + p.week : '', bdi(p.date), p.future ? '<span class="future-tag">حصة مقررة</span>' : '') + p.slots.map(slotRow).join(''));
  }
  function rJournal() {
    const t = todayISO(), r = E.simulate(S, t);
    if (!view.from) { view.from = S.settings.startDate; view.to = S.settings.endDate; }
    const dateOf = p => p.date || (p.days ? p.days[0].date : p.from);
    let pages = r.pages.filter(p => { const d = dateOf(p); return d >= view.from && d <= view.to && (view.mode === 'all' || (view.mode === 'past' ? d <= t : d > t)); });
    const sumRows = r.summary.map(x => {
      const st = x.diff == null ? '—' : x.diff === 0 ? '<span class="ok">مطابق</span>' : x.diff > 0 ? `<span class="ok">متقدم بـ ${x.diff}</span>` : `<span class="bad">متأخر بـ ${-x.diff}</span>`;
      return `<tr><td>سنة ${x.lv} ${esc(x.lt)}</td><td>${x.covered} / ${x.total}</td><td>${x.next ? esc(x.next) : 'انتهى'}</td><td>${st}</td><td>${x.align.map(E.FMT).join('، ') || '—'}</td></tr>`;
    }).join('');
    $('#tab-journal').innerHTML = `
<div class="card no-print"><h2>وضع الأقسام اليوم (${E.FMT(t)})</h2>
<table class="t"><tr><th>القسم</th><th>الحصص المنجزة</th><th>الحصة القادمة</th><th>مقارنة بالتدرج السنوي</th><th>تواريخ التطابق</th></tr>${sumRows}</table>
<p class="muted">يُحسب كل شيء تلقائياً: عند إضافة يوم لم تعمل فيه تُسجَّل الملاحظة وتُعوَّض الحصص بدمج الوحدات حتى يتطابق كل قسم مع التدرج.</p></div>
<div class="card no-print"><div class="row">
<label class="f">من<input type="date" id="vf" value="${view.from}"></label>
<label class="f">إلى<input type="date" id="vt" value="${view.to}"></label>
<label class="f">العرض<select id="vm"><option value="all">كل الأيام</option><option value="past">الماضي فقط</option><option value="future">القادم فقط</option></select></label>
<button class="b" id="pr">طباعة / حفظ PDF</button></div>
<div class="muted">${pages.length} صفحة. عند الطباعة اختر «حفظ بصيغة PDF» وحجم A4 وأزل الرأس والتذييل.</div></div>
<div class="sheetwrap" id="sheets">${pages.map(pageHTML).join('')}</div>`;
    $('#vm').value = view.mode;
    ['vf', 'vt', 'vm'].forEach(id => $('#' + id).onchange = () => { view.from = $('#vf').value; view.to = $('#vt').value; view.mode = $('#vm').value; rJournal(); });
    $('#pr').onclick = () => window.print();
    fit();
  }
  function fit() { const w = $('#sheets'); if (!w) return; const px = 210 * 96 / 25.4, z = Math.min(1, (window.innerWidth - 16) / px); w.style.zoom = z; }
  window.addEventListener('resize', fit);

  /* ---------------- أيام لم أعمل فيها ---------------- */
  const REASONS = ['المرض', 'الاجتماع التنسيقي لأساتذة التربية البدنية والرياضية', 'حضور نصف يوم تكويني', 'الانتخابات (المؤسسة مركز اقتراع)', 'سباق العدو الريفي المدرسي', 'إضراب', 'ظروف جوية', 'غياب شخصي'];
  let editIdx = -1;
  function rEvents() {
    const evs = S.events.map((e, i) => ({ e, i })).sort((a, b) => a.e.date.localeCompare(b.e.date));
    const scopeTxt = { all: 'اليوم كله', am: 'الفترة الصباحية', pm: 'بعد الظهر', custom: 'أقسام محددة' };
    $('#tab-events').innerHTML = `
<div class="card"><h2>${editIdx >= 0 ? 'تعديل يوم' : 'إضافة يوم لم أعمل فيه'}</h2>
<div class="row"><label class="f">التاريخ<input type="date" id="ed"></label>
<label class="f">الحصص التي لم تُنجز<select id="es"><option value="all">اليوم كله</option><option value="am">الفترة الصباحية</option><option value="pm">بعد الظهر</option><option value="custom">أقسام محددة…</option></select></label>
<label class="f" style="flex:1;min-width:230px">السبب<input id="er" list="rs" placeholder="مثال: المرض"></label><datalist id="rs">${REASONS.map(r => `<option value="${esc(r)}">`).join('')}</datalist></div>
<div id="ec" class="chips" style="margin-bottom:8px"></div>
<label><input type="checkbox" id="ek"> اكتب المحتوى الذي كان مقرراً مع الملاحظة (مثل أيام المرض)</label>
<div class="row" style="margin-top:10px"><button class="b" id="ea">${editIdx >= 0 ? 'حفظ التعديل' : 'إضافة'}</button>${editIdx >= 0 ? '<button class="b sec" id="ex">إلغاء</button>' : ''}</div>
<p class="muted">تُكتب في خانة الملاحظات: «لم تنجز الحصة بسبب …» وتُعوَّض الحصص الفائتة تلقائياً بدمج وحدتين (دون دمج الإدماجية أو التقويم).</p></div>
<div class="card"><h2>الأيام المسجَّلة</h2><table class="t"><tr><th>التاريخ</th><th>الحصص</th><th>السبب</th><th>المحتوى</th><th></th></tr>
${evs.map(({ e, i }) => `<tr><td>${E.FMT(e.date)}</td><td>${scopeTxt[e.scope]}${e.scope === 'custom' ? ' (' + (e.keys || []).length + ')' : ''}</td><td>${esc(e.reason)}</td><td>${e.showContent ? 'يُعرض' : '—'}</td><td><button class="b sec" data-ed="${i}">تعديل</button> <button class="b del" data-dl="${i}">حذف</button></td></tr>`).join('') || '<tr><td colspan="5">لا شيء</td></tr>'}</table></div>`;
    const cur = editIdx >= 0 ? S.events[editIdx] : null;
    if (cur) { $('#ed').value = cur.date; $('#es').value = cur.scope; $('#er').value = cur.reason; $('#ek').checked = !!cur.showContent; }
    const drawC = () => {
      const d = $('#ed').value, box = $('#ec'); box.innerHTML = '';
      if ($('#es').value !== 'custom' || !d) return;
      const dow = E.P(d).getUTCDay(), sel = (cur && cur.date === d && cur.keys) || [];
      (S.timetable[dow] || []).forEach(s => { const k = s.lv + s.lt + '@' + s.t1; box.insertAdjacentHTML('beforeend', `<label class="pill"><input type="checkbox" value="${esc(k)}" ${sel.includes(k) ? 'checked' : ''}> سنة ${s.lv} ${esc(s.lt)} (${s.t1})</label>`); });
      if (!box.children.length) box.innerHTML = '<span class="muted">لا حصص في هذا اليوم حسب استعمال الزمن</span>';
      box.insertAdjacentHTML('afterbegin', '<span class="muted">حدّد الحصص التي لم تُنجز:</span>');
    };
    $('#es').onchange = drawC; $('#ed').onchange = drawC; drawC();
    $('#ea').onclick = () => {
      const date = $('#ed').value, reason = $('#er').value.trim();
      if (!date || !reason) return alert('أدخل التاريخ والسبب');
      const ev = { date, scope: $('#es').value, reason, showContent: $('#ek').checked };
      if (ev.scope === 'custom') ev.keys = [...document.querySelectorAll('#ec input:checked')].map(x => x.value);
      if (editIdx >= 0) S.events[editIdx] = ev; else S.events.push(ev);
      editIdx = -1; save(); rEvents();
    };
    if ($('#ex')) $('#ex').onclick = () => { editIdx = -1; rEvents(); };
    document.querySelectorAll('[data-dl]').forEach(b => b.onclick = () => { if (confirm('حذف هذا اليوم؟')) { S.events.splice(+b.dataset.dl, 1); save(); rEvents(); } });
    document.querySelectorAll('[data-ed]').forEach(b => b.onclick = () => { editIdx = +b.dataset.ed; rEvents(); window.scrollTo(0, 0); });
  }

  /* ---------------- استعمال الزمن ---------------- */
  const DN = ['الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس'];
  function rTimetable() {
    $('#tab-timetable').innerHTML = DN.map((n, d) => `<div class="card"><h2>${n}</h2><table class="t"><tr><th>من</th><th>إلى</th><th>السنة</th><th>القسم</th><th></th></tr>
${(S.timetable[d] || []).map((s, i) => `<tr><td><input type="time" data-f="t1" data-d="${d}" data-i="${i}" value="${s.t1}"></td><td><input type="time" data-f="t2" data-d="${d}" data-i="${i}" value="${s.t2}"></td>
<td><select data-f="lv" data-d="${d}" data-i="${i}">${[1, 2, 3, 4, 5].map(v => `<option ${v == s.lv ? 'selected' : ''}>${v}</option>`).join('')}</select></td>
<td><input size="3" data-f="lt" data-d="${d}" data-i="${i}" value="${esc(s.lt)}"></td><td><button class="b del" data-rm="${d}:${i}">حذف</button></td></tr>`).join('')}</table>
<button class="b sec" data-add="${d}" style="margin-top:8px">+ إضافة حصة</button></div>`).join('') + '<p class="muted">الحصة الواحدة في الأسبوع تُقارن بنهاية الأسبوع؛ والقسم ذو الحصتين تُقارن حصتاه بـ A وB حسب ترتيب الأيام. عدّل الجدول عند أي تغيير في استعمال الزمن.</p>';
    document.querySelectorAll('#tab-timetable [data-f]').forEach(el => el.onchange = () => { const s = S.timetable[el.dataset.d][+el.dataset.i]; s[el.dataset.f] = el.dataset.f === 'lv' ? +el.value : el.value.trim(); save(); });
    document.querySelectorAll('[data-add]').forEach(b => b.onclick = () => { (S.timetable[b.dataset.add] = S.timetable[b.dataset.add] || []).push({ t1: '08:00', t2: '09:00', lv: 1, lt: 'أ' }); save(); rTimetable(); });
    document.querySelectorAll('[data-rm]').forEach(b => b.onclick = () => { const [d, i] = b.dataset.rm.split(':'); S.timetable[d].splice(+i, 1); save(); rTimetable(); });
  }

  /* ---------------- المقاطع ---------------- */
  let uSel = { lv: 1, dom: 1 };
  function domainCodes(lv, dom) {
    const rows = PLAN[E.group(lv)], seen = [];
    rows.forEach(r => { for (let i = 1; i < r.length; i++) if (/^\d:/.test(r[i]) && r[i].split(':')[0] == dom && !seen.includes(r[i])) seen.push(r[i]); });
    return seen;
  }
  function rUnits() {
    const codes = domainCodes(uSel.lv, uSel.dom);
    $('#tab-units').innerHTML = `<div class="card"><div class="row"><label class="f">السنة<select id="ul">${[1, 2, 3, 4, 5].map(v => `<option ${v == uSel.lv ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
<label class="f">الميدان<select id="ud">${[1, 2, 3].map(v => `<option value="${v}" ${v == uSel.dom ? 'selected' : ''}>${PLAN.domains[v]}</option>`).join('')}</select></label>
<button class="b" id="us">حفظ هذا الميدان</button></div>
<div class="muted">املأ «الأهداف التعليمية» (التعلمات) و«محتوى التعلم» لكل حصة. يمكنك أيضاً لصق جدول من Excel (عمودان: التعلمات ثم محتوى التعلم) بالترتيب أدناه.</div>
<div class="row" style="margin-top:8px"><textarea id="ub" placeholder="الصق هنا أسطراً مفصولة بـ Tab: التعلمات ⇥ محتوى التعلم"></textarea><button class="b sec" id="ubb">تعبئة الحقول من اللصق</button></div></div>
${codes.map((c, i) => { const u = E.unit(S, uSel.lv, c) || { o: '', c: '' }; return `<div class="card"><h2>${i + 1}. ${esc(E.label(c, uSel.lv))}</h2>
<label class="f">الأهداف التعليمية (التعلمات)<textarea data-c="${esc(c)}" data-k="o">${esc(u.o)}</textarea></label>
<label class="f" style="margin-top:6px">محتوى التعلم<textarea data-c="${esc(c)}" data-k="c">${esc(u.c)}</textarea></label></div>`; }).join('')}
<div class="card"><h2>نسخ احتياطي للمقاطع</h2><div class="row"><button class="b sec" id="ue">تصدير JSON</button><label class="f">استيراد JSON<input type="file" id="ui" accept=".json"></label></div></div>`;
    $('#ul').onchange = $('#ud').onchange = () => { uSel = { lv: +$('#ul').value, dom: +$('#ud').value }; rUnits(); };
    $('#us').onclick = () => {
      S.units[uSel.lv] = S.units[uSel.lv] || {};
      codes.forEach(c => { const o = $(`textarea[data-c="${c}"][data-k="o"]`).value.trim(), ct = $(`textarea[data-c="${c}"][data-k="c"]`).value.trim(); S.units[uSel.lv][c] = { o, c: ct }; });
      save(); alert('تم الحفظ');
    };
    $('#ubb').onclick = () => { $('#ub').value.split('\n').filter(l => l.trim()).forEach((l, i) => { const [o, ct] = l.split('\t'); if (!codes[i]) return; $(`textarea[data-c="${codes[i]}"][data-k="o"]`).value = (o || '').trim(); $(`textarea[data-c="${codes[i]}"][data-k="c"]`).value = (ct || '').trim(); }); };
    $('#ue').onclick = () => download('units.json', JSON.stringify(S.units, null, 1));
    $('#ui').onchange = ev => readFile(ev, t => { const o = JSON.parse(t); Object.keys(o).forEach(lv => { S.units[lv] = Object.assign(S.units[lv] || {}, o[lv]); }); save(); rUnits(); alert('تم الاستيراد'); });
  }

  /* ---------------- الإعدادات ---------------- */
  function rSettings() {
    const s = S.settings, cl = classesOf();
    $('#tab-settings').innerHTML = `
<div class="card"><h2>عام</h2><div class="row">
<label class="f">اسم المؤسسة<input id="sc" value="${esc(s.school)}"></label>
<label class="f">أول يوم عمل فعلي<input type="date" id="sd" value="${s.startDate}"></label>
<label class="f">آخر يوم يُحسب في الدفتر<input type="date" id="se" value="${s.endDate}"></label>
<label class="f">أقصى عدد وحدات في الحصة<select id="sm">${[1, 2, 3].map(v => `<option ${v == s.maxMerge ? 'selected' : ''}>${v}</option>`).join('')}</select></label></div>
<div class="row"><label class="f">بداية الأسابيع غير المنجزة<input type="date" id="si" value="${s.introFrom}"></label>
<label class="f" style="flex:1;min-width:240px">ملاحظة تلك الأسابيع<input id="sn" value="${esc(s.introNote)}"></label></div></div>
<div class="card"><h2>الحصص المحذوفة من التدرج</h2>
<label><input type="checkbox" id="k1" ${s.skipI1 ? 'checked' : ''}> حذف الحصة الإدماجية 01 لكل الأقسام</label><br>
<label><input type="checkbox" id="k2" ${s.skipI2 ? 'checked' : ''}> حذف الحصة الإدماجية 02 لكل الأقسام</label><br>
<label><input type="checkbox" id="k3" ${s.skipK ? 'checked' : ''}> حذف الإدماج الكلي لكل الأقسام</label>
<h2 style="margin-top:12px">استثناءات حسب القسم</h2><table class="t"><tr><th>القسم</th><th>إدماجية 01</th><th>إدماجية 02</th><th>إدماج كلي</th></tr>
${cl.map(c => { const x = (s.classSkip || {})[c.key] || {}; return `<tr><td>سنة ${c.lv} ${esc(c.lt)}</td>${['I1', 'I2', 'K'].map(t => `<td><input type="checkbox" data-ck="${c.key}" data-t="${t}" ${x[t] ? 'checked' : ''}></td>`).join('')}</tr>`; }).join('')}</table></div>
<div class="card"><h2>العطل</h2><table class="t"><tr><th>من</th><th>إلى</th><th>الاسم</th><th></th></tr>
${S.breaks.map((b, i) => `<tr><td><input type="date" data-b="from" data-i="${i}" value="${b.from}"></td><td><input type="date" data-b="to" data-i="${i}" value="${b.to}"></td><td><input data-b="label" data-i="${i}" value="${esc(b.label)}"></td><td><button class="b del" data-bd="${i}">حذف</button></td></tr>`).join('')}</table>
<button class="b sec" id="ba" style="margin-top:8px">+ إضافة عطلة</button></div>
<div class="card"><h2>نسخة احتياطية</h2><div class="row"><button class="b" id="xe">تصدير كل البيانات</button><label class="f">استيراد<input type="file" id="xi" accept=".json"></label><button class="b del" id="xr">إعادة الضبط الافتراضي</button></div>
<p class="muted">البيانات محفوظة في هذا المتصفح فقط؛ صدّرها للنقل إلى جهاز آخر.</p></div>`;
    const bind = (id, fn) => $('#' + id).onchange = () => { fn($('#' + id)); save(); };
    bind('sc', e => s.school = e.value); bind('sd', e => s.startDate = e.value); bind('se', e => s.endDate = e.value); bind('sm', e => s.maxMerge = +e.value);
    bind('si', e => s.introFrom = e.value); bind('sn', e => s.introNote = e.value);
    bind('k1', e => s.skipI1 = e.checked); bind('k2', e => s.skipI2 = e.checked); bind('k3', e => s.skipK = e.checked);
    document.querySelectorAll('[data-ck]').forEach(el => el.onchange = () => { s.classSkip = s.classSkip || {}; (s.classSkip[el.dataset.ck] = s.classSkip[el.dataset.ck] || {})[el.dataset.t] = el.checked; save(); });
    document.querySelectorAll('[data-b]').forEach(el => el.onchange = () => { S.breaks[+el.dataset.i][el.dataset.b] = el.value; save(); });
    document.querySelectorAll('[data-bd]').forEach(b => b.onclick = () => { S.breaks.splice(+b.dataset.bd, 1); save(); rSettings(); });
    $('#ba').onclick = () => { S.breaks.push({ from: s.endDate, to: s.endDate, label: 'عطلة' }); save(); rSettings(); };
    $('#xe').onclick = () => download('cahier-journal-backup.json', JSON.stringify(S, null, 1));
    $('#xi').onchange = ev => readFile(ev, t => { S = Object.assign(clone(DEFAULT_STATE), JSON.parse(t)); save(); rSettings(); alert('تم الاستيراد'); });
    $('#xr').onclick = () => { if (confirm('سيتم مسح كل بياناتك والعودة للإعدادات الافتراضية. متأكد؟')) { S = clone(DEFAULT_STATE); save(); rSettings(); } };
  }

  function download(name, text) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' })); a.download = name; a.click(); }
  function readFile(ev, cb) { const f = ev.target.files[0]; if (!f) return; const r = new FileReader(); r.onload = () => { try { cb(r.result); } catch (e) { alert('ملف غير صالح'); } }; r.readAsText(f); }

  show('journal');
})();
