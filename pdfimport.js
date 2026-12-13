/* قراءة ملفات PDF داخل المتصفح (pdf.js) واستخراج المخطط السنوي والمقاطع */
(function (root) {
  'use strict';
  const clean = s => s.normalize('NFKC').replace(/[\u0000-\u001f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, '');

  /* كل صفحة -> أسطر، وكل سطر -> خانات مرتبة من اليمين إلى اليسار */
  async function read(file) {
    const lib = await import('./vendor/pdf.min.mjs');
    lib.GlobalWorkerOptions.workerSrc = new URL('vendor/pdf.worker.min.mjs', location.href).href;
    const doc = await lib.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
    const pages = [];
    for (let n = 1; n <= doc.numPages; n++) {
      const items = (await (await doc.getPage(n)).getTextContent()).items
        .map(i => ({ s: clean(i.str), x: i.transform[4], y: i.transform[5], w: i.width, h: i.height || 10 }))
        .filter(i => i.s.trim()).sort((a, b) => b.y - a.y);
      const rows = [];
      items.forEach(i => { const r = rows[rows.length - 1]; if (r && Math.abs(r.y - i.y) <= 3) r.items.push(i); else rows.push({ y: i.y, items: [i] }); });
      pages.push(rows.map(r => {
        const cells = []; let cur = null;
        r.items.sort((a, b) => (b.x + b.w) - (a.x + a.w)).forEach(i => {
          const gap = cur ? cur.x0 - (i.x + i.w) : Infinity;
          if (gap > i.h * 1.1) { cur = { s: i.s, x0: i.x, x1: i.x + i.w }; cells.push(cur); }
          else { cur.s += (gap > i.h * 0.18 ? ' ' : '') + i.s; cur.x0 = Math.min(cur.x0, i.x); }
        });
        cells.forEach(c => c.s = c.s.replace(/\s+/g, ' ').trim());
        return { y: r.y, cells };
      }));
    }
    return pages;
  }

  const sundayOf = (y, m, d) => { const t = new Date(Date.UTC(y, m - 1, d)); t.setUTCDate(t.getUTCDate() - t.getUTCDay()); return t.toISOString().slice(0, 10); };
  function classify(text) {
    const t = text.replace(/[()]/g, ' ').replace(/\s+/g, ' ');
    if (/عطلة|عيد/.test(t)) return { k: 'H' };
    if (/معالجة/.test(t)) return { k: 'R' };
    if (/اتصال|تعارف|تنظيم القسم/.test(t)) return { k: '-' };
    if (/تشخي/.test(t)) return { k: 'D' };
    if (/مشكلة|انطلاق|انطالق/.test(t)) return { k: 'P' };
    if (/تحصيلي/.test(t)) return { k: 'T' };
    if (/كلي/.test(t)) return { k: 'K' };
    const num = (t.match(/\d+/) || [])[0];
    if (/دماج/.test(t)) return { k: +num === 2 ? 'I2' : 'I1' };
    if (/تعليمية/.test(t) && num) { const ab = (t.match(/(?:^| )([أاب])(?= |$)/) || [])[1]; return { k: 'U', n: +num + (ab ? (ab === 'ب' ? 'ب' : 'أ') : '') }; }
    return null;
  }

  /* المخطط السنوي: كل سطر فيه تاريخان «من .. إلى ..» هو أسبوع */
  function parsePlan(pages) {
    const out = { g13: [], g45: [] };
    pages.forEach(lines => {
      const all = lines.map(l => l.cells.map(c => c.s).join(' ')).join(' ');
      const g = /الرابعة|الخامسة/.test(all) ? 'g45' : 'g13';
      let dom = 1, seenP = false;
      lines.forEach(l => {
        const text = l.cells.map(c => c.s).join(' | ');
        const dates = [...text.matchAll(/(20\d\d)\s*\/\s*(\d\d)\s*\/\s*(\d\d)/g)];
        if (dates.length < 2 || /عطلة.*من/.test(text)) return;
        const first = dates.map(m => m.slice(1, 4).map(Number)).sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2])[0];
        const found = l.cells.filter(c => !/20\d\d/.test(c.s)).map(c => classify(c.s)).filter(Boolean);
        if (!found.length) return;
        const codes = found.map(f => {
          if (f.k === 'H' || f.k === 'R' || f.k === '-') return f.k;
          if (f.k === 'P') { if (seenP) dom = Math.min(3, dom + 1); seenP = true; }
          return dom + ':' + f.k + (f.k === 'U' ? ':' + f.n : '');
        });
        const size = g === 'g13' ? 2 : 1;
        while (codes.length < size) codes.push('-');
        out[g].push([sundayOf(...first)].concat(codes.slice(0, size)));
      });
    });
    Object.values(out).forEach(a => a.sort((x, y) => x[0].localeCompare(y[0])));
    return out;
  }

  /* المقاطع: سطر لكل حصة «التعلمات ⇥ محتوى التعلم» */
  /* أسطر الترويسة والتوقيع ليست حصصاً */
  const META = /المؤسس|الأستاذ|األستاذ|الجمهور|مدير|المفتش|مفتش|وزارة|السنة الدراسية|المستوى\s*:|التوقيع/;
  function parseUnits(all) {
    const pages = all.map(p => p.filter(l => !META.test(l.cells.map(c => c.s).join(' '))));
    const recs = [];
    pages.forEach(lines => {
      let cur = null, lastY = 0;
      lines.forEach(l => {
        const goal = l.cells.find(c => /^[\s•\-–]*[أا]ن (ي|ت)/.test(c.s));
        if (goal) { cur = { o: goal.s, c: l.cells.filter(c => c !== goal && c.s.length > 3).sort((a, b) => b.s.length - a.s.length).map(c => c.s)[0] || '', x0: goal.x0, x1: goal.x1 }; recs.push(cur); lastY = l.y; }
        else if (cur && lastY - l.y < 24) {
          l.cells.forEach(c => { const over = Math.min(c.x1, cur.x1) - Math.max(c.x0, cur.x0); if (over > (c.x1 - c.x0) * .5) cur.o += ' ' + c.s; else if (c.s.length > 3) cur.c += (cur.c ? ' ' : '') + c.s; });
          lastY = l.y;
        }
      });
    });
    if (recs.length) return recs.map(r => r.o + '\t' + r.c);
    return [].concat(...pages).filter(l => l.cells.length > 1).map(l => { const a = l.cells.slice().sort((x, y) => y.s.length - x.s.length); return a[0].s + '\t' + a[1].s; });
  }
  /* دفعة واحدة: يفرز الأسطر حسب السنة والميدان اعتماداً على العناوين (واسم الملف) */
  const LV = [/ولى|ولي(?![ةه])/, /ثاني/, /ثالث/, /رابع/, /خامس/];
  const DOM = [/وضعيات\s*و\s*ال?تنق/, /الحركات القاعدية/, /الهيكلة\s*و/];
  function levelOf(t) {
    const m = t.match(/(?:السنة|سنة|المستوى)\s*[:：\-]?\s*(\S+)/);
    if (!m) return 0;
    const w = m[1]; if (/^[1-5]$/.test(w)) return +w;
    return LV.findIndex(r => r.test(w)) + 1;
  }
  const domainOf = t => DOM.findIndex(r => r.test(t)) + 1;
  function split(pages, name) {
    const file = name.replace(/\.pdf$/i, '').replace(/[_\-]+/g, ' ');
    let lv = levelOf(file) || +(file.match(/(?:^| )(?:س|as|annee)? ?([1-5])(?= |$)/i) || [])[1] || 0, dom = domainOf(file);
    const groups = new Map();
    pages.forEach(lines => lines.forEach(l => {
      const t = l.cells.map(c => c.s).join(' ');
      if (!/(^|[\s|])[أا]ن (ي|ت)/.test(t)) { lv = levelOf(t) || lv; dom = domainOf(t) || dom; }
      const k = lv + ':' + dom;
      if (!groups.has(k)) groups.set(k, { lv, dom, lines: [] });
      groups.get(k).lines.push(l);
    }));
    return [...groups.values()].map(g => ({ lv: g.lv, dom: g.dom, file: name, rows: parseUnits([g.lines]) })).filter(g => g.rows.length);
  }

  const plain = pages => pages.map(p => p.map(l => l.cells.map(c => c.s).join('\t')).join('\n')).join('\n\n');

  root.PdfImport = { read, parsePlan, parseUnits, split, plain };
})(window);
