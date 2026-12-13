/* واجهة «استيراد من PDF» في تبويب المقاطع: تقرأ ملفات «مخطط الوحدة التعلمية» وتوزّع التعلمات ومحتوى التعلم
   على السنوات والحصص المناسبة، ثم تحفظها وتعيد تحميل التطبيق ليعرضها. */
(function () {
  'use strict';
  const KEY = 'cj_state_v1', AFTER = 'cj_after_pdf';
  const $ = (s, r) => (r || document).querySelector(s);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const view = $('#view');
  function toast(msg, ms) { const t = document.createElement('div'); t.className = 'toast'; t.textContent = msg; $('#toast').appendChild(t); setTimeout(() => t.remove(), ms || 2600); }
  function loadState() { try { const raw = localStorage.getItem(KEY); if (raw) return JSON.parse(raw); } catch (e) {} return JSON.parse(JSON.stringify(DEFAULT_STATE)); }
  const domName = d => (typeof PLAN !== 'undefined' && PLAN.domains[d]) || 'ميدان ' + d;

  function inject() {
    if (!view || $('#pdfimp') || !$('#ubb')) return;
    const anchor = $('#view details'); if (!anchor) return;
    const box = document.createElement('div'); box.className = 'glass pad mt'; box.id = 'pdfimp';
    box.innerHTML = '<b>استيراد من ملفات PDF</b>' +
      '<div class="mute sm" style="margin:6px 0 10px">ارفع ملفات «مخطط الوحدة التعلمية» (يمكنك اختيار عدة ملفات معاً، مثلاً ملف لكل سنة). يُقرأ المستوى والميدان من ترويسة كل ملف، وتُوزَّع «التعلمات» و«محتوى التعلم» على حصص السنة المعنية تلقائياً.</div>' +
      '<label class="btn-or" style="cursor:pointer">اختيار ملفات PDF<input type="file" id="pdfin" accept="application/pdf,.pdf" multiple hidden></label>' +
      '<div id="pdfout" class="sm mt"></div>';
    anchor.parentNode.insertBefore(box, anchor);
    $('#pdfin').onchange = onFiles;
  }

  async function onFiles(ev) {
    const files = [].slice.call(ev.target.files); ev.target.value = '';
    if (!files.length) return;
    const out = $('#pdfout'), ok = [], bad = [];
    for (let i = 0; i < files.length; i++) {
      out.textContent = 'جارٍ قراءة الملف ' + (i + 1) + ' من ' + files.length + '…';
      try { const r = await PdfUnits.parseFile(files[i]); if (!r.error && !r.units.length) r.error = 'لا حصص في الملف'; (r.error ? bad : ok).push(r); }
      catch (e) { bad.push({ name: files[i].name, error: 'تعذّرت قراءة الملف' }); }
    }
    const lines = ok.map(r => '✔ ' + esc(r.name) + ' ← السنة ' + r.lv + ' · ' + esc(domName(r.dom)) + ' (' + r.units.length + ' حصة)')
      .concat(bad.map(r => '<span style="color:var(--bad)">✖ ' + esc(r.name) + ': ' + esc(r.error) + '</span>'));
    out.innerHTML = lines.join('<br>');
    if (!ok.length) return;
    const st = loadState(); let overlap = 0;
    ok.forEach(r => r.units.forEach(u => { const x = st.units && st.units[r.lv] && st.units[r.lv][u.code]; if (x && (x.o || x.c)) overlap++; }));
    if (overlap && !confirm('سيُستبدل محتوى ' + overlap + ' حصة مُدخَل سابقاً بما في الملفات. متابعة؟')) { out.innerHTML += '<br>أُلغي الاستيراد.'; return; }
    st.units = st.units || {};
    ok.forEach(r => { st.units[r.lv] = st.units[r.lv] || {}; r.units.forEach(u => { st.units[r.lv][u.code] = { o: u.o, c: u.c }; }); });
    try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) { out.innerHTML += '<br>تعذّر الحفظ في المتصفح'; return; }
    const first = ok.slice().sort((a, b) => a.lv - b.lv)[0];
    const msg = 'تم استيراد ' + ok.length + ' ملف: ' + ok.map(r => 'السنة ' + r.lv + ' (' + r.units.length + ')').join(' · ') + (bad.length ? ' — تعذّر ' + bad.length : '');
    try { sessionStorage.setItem(AFTER, JSON.stringify([first.lv, first.dom, msg])); } catch (e) {}
    location.reload();
  }

  if (view) new MutationObserver(inject).observe(view, { childList: true });
  inject();

  /* بعد إعادة التحميل: افتح تبويب المقاطع على أول سنة مستوردة */
  let nx = null; try { nx = JSON.parse(sessionStorage.getItem(AFTER) || 'null'); sessionStorage.removeItem(AFTER); } catch (e) {}
  if (nx) {
    const b = $('#nav button[data-t="units"]');
    if (b) { b.click(); const l = $('[data-l="' + nx[0] + '"]'); if (l) l.click(); const d = $('#uD [data-d="' + nx[1] + '"]'); if (d) d.click(); }
    toast(nx[2], 7000);
  }
})();
