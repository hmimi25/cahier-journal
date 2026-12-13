/* صفحة الدفتر A4 (للطباعة وحفظ PDF) */
function makeSheet(getState, esc) {
  'use strict';
  const E = Engine;
  const HEADER = dom => `<div class="gov">الجمهورية الجزائرية الديمقراطية الشعبية — وزارة التربية الوطنية</div>
<div class="titlebar">الدفتر اليومي</div>
<table class="info"><tr><td style="width:55%"><span class="lb">اسم المؤسسة :</span> ${esc(getState().settings.school)}</td>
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
  return pageHTML;
}
