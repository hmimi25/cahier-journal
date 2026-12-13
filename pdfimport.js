/* قراءة ملفات PDF داخل المتصفح (pdf.js) واستخراج المخطط السنوي والمقاطع */
(function (root) {
  'use strict';
  const clean = s => s.normalize('NFKC').replace(/[\u0000-\u001f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, '');

  /* كل صفحة -> أسطر، وكل سطر -> خانات مرتبة من اليمين إلى اليسار */
  const ITEM = i => ({ s: clean(i.str), x: i.transform[4], y: i.transform[5], w: i.width, h: i.height || 10 });

  /* حدود الجدول: خطوط رفيعة أفقية وعمودية مرسومة في الصفحة */
  async function rules(page, OPS) {
    const { fnArray, argsArray } = await page.getOperatorList();
    let m = [1, 0, 0, 1, 0, 0]; const stack = [], H = [], V = [];
    const mul = (a, b) => [a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1], a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3], a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5]];
    fnArray.forEach((f, i) => {
      if (f === OPS.save) stack.push(m.slice());
      else if (f === OPS.restore) m = stack.pop() || m;
      else if (f === OPS.transform) m = mul(m, argsArray[i]);
      else if (f === OPS.constructPath) {
        const b = argsArray[i][2]; if (!b) return;
        const x = [m[0] * b[0] + m[4], m[0] * b[2] + m[4]].sort((p, q) => p - q), y = [m[3] * b[1] + m[5], m[3] * b[3] + m[5]].sort((p, q) => p - q);
        if (y[1] - y[0] < 2 && x[1] - x[0] > 8) H.push({ y: (y[0] + y[1]) / 2, x0: x[0], x1: x[1] });
        if (x[1] - x[0] < 2 && y[1] - y[0] > 8) V.push({ x: (x[0] + x[1]) / 2, y0: y[0], y1: y[1] });
      }
    });
    return { H, V };
  }

  /* إصلاح عيوب شائعة في نص PDF العربي */
  const tidy = s => s
    .replace(/[ً-ْ]/g, '')
    .replace(/(سر|طر|فر|تمر) (?=ي)/g, '$1')
    .replace(/فت ا/g, 'فتحا')
    .replace(/ة(?=[ء-ي])/g, 'ة ')
    .replace(/\)([^()]*)\(/g, '($1)')
    .replace(/»([^«»]*)«/g, '«$1»')
    .replace(/\s+/g, ' ').trim();

  /* نص خانة: الأسطر من الأعلى، وكل سطر من اليمين إلى اليسار */
  function textOf(items) {
    const rows = [];
    items.slice().sort((a, b) => b.y - a.y).forEach(i => { const r = rows[rows.length - 1]; if (r && r.y - i.y < 5) r.items.push(i); else rows.push({ y: i.y, items: [i] }); });
    return rows.map(r => {
      let out = '', left = null;
      r.items.sort((a, b) => (b.x + b.w) - (a.x + a.w)).forEach(i => {
        const s = i.s.trim() === 'ل' ? 'ل' : i.s;
        out += (left !== null && left - (i.x + i.w) > i.h * 0.18 ? ' ' : '') + s;
        left = left === null ? i.x : Math.min(left, i.x);
      });
      return out;
    }).join(' ').replace(/\s+/g, ' ').trim();
  }
  const cellText = items => tidy(textOf(items));

  /* جدول «مخطط الوحدة التعلمية»: نوع الحصة | ... | التعلمات | محتوى التعلم | ... */
  function unitTable(items, { H, V }) {
    const head = items.find(i => /^نوع/.test(i.s.trim()));
    if (!head) return [];
    const xs = [];
    V.filter(v => v.y0 <= head.y + 2 && v.y1 >= head.y + 2).map(v => v.x).sort((a, b) => a - b).forEach(x => { if (!xs.length || x - xs[xs.length - 1] > 3) xs.push(x); });
    const inside = (i, x0, x1, y0, y1) => { const cx = i.x + i.w / 2; return cx > x0 && cx < x1 && i.y > y0 - 1 && i.y < y1 - 1; };
    const cols = {};
    for (let k = 0; k < xs.length - 1; k++) {
      const label = textOf(items.filter(i => inside(i, xs[k], xs[k + 1], head.y - 7, head.y + 8)));
      if (/نوع/.test(label)) cols.type = [xs[k], xs[k + 1]];
      else if (/محتوى التعلم/.test(label)) cols.c = [xs[k], xs[k + 1]];
      else if (/التعلمات/.test(label)) cols.o = [xs[k], xs[k + 1]];
    }
    if (!cols.type || !cols.o || !cols.c) return [];
    const mid = (cols.type[0] + cols.type[1]) / 2, ys = [];
    H.filter(h => h.x0 < mid && h.x1 > mid && h.y < head.y).map(h => h.y).sort((a, b) => b - a).forEach(y => { if (!ys.length || ys[ys.length - 1] - y > 4) ys.push(y); });
    const out = [];
    for (let k = 0; k < ys.length - 1; k++) {
      const cell = c => cellText(items.filter(i => inside(i, c[0], c[1], ys[k + 1], ys[k])));
      const type = classify(cell(cols.type));
      if (type && 'DPUKT I1 I2'.includes(type.k)) out.push({ type, o: cell(cols.o), c: cell(cols.c) });
    }
    return out;
  }

  async function read(file) {
    const lib = await import('./vendor/pdf.min.mjs');
    lib.GlobalWorkerOptions.workerSrc = new URL('vendor/pdf.worker.min.mjs', location.href).href;
    const doc = await lib.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
    const pages = [];
    for (let n = 1; n <= doc.numPages; n++) {
      const page = await doc.getPage(n);
      const items = (await page.getTextContent()).items.map(ITEM).filter(i => i.s.trim()).sort((a, b) => b.y - a.y);
      const rows = [];
      items.forEach(i => { const r = rows[rows.length - 1]; if (r && Math.abs(r.y - i.y) <= 3) r.items.push(i); else rows.push({ y: i.y, items: [i] }); });
      const table = unitTable(items, await rules(page, lib.OPS));
      const lines = rows.map(r => {
        const cells = []; let cur = null;
        r.items.sort((a, b) => (b.x + b.w) - (a.x + a.w)).forEach(i => {
          const gap = cur ? cur.x0 - (i.x + i.w) : Infinity;
          if (gap > i.h * 1.1) { cur = { s: i.s, x0: i.x, x1: i.x + i.w }; cells.push(cur); }
          else { cur.s += (gap > i.h * 0.18 ? ' ' : '') + i.s; cur.x0 = Math.min(cur.x0, i.x); }
        });
        cells.forEach(c => c.s = c.s.replace(/\s+/g, ' ').trim());
        return { y: r.y, cells };
      });
      lines.table = table;
      pages.push(lines);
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
    for (const m of t.matchAll(/(?:^|\s)(?:ال)?سنة\s*[:：\-]?\s*(\S+)/g)) {
      const w = m[1]; if (/^[1-5]$/.test(w)) return +w;
      const n = LV.findIndex(r => r.test(w)) + 1; if (n) return n;
    }
    return 0;
  }
  const domainOf = t => DOM.findIndex(r => r.test(t)) + 1;
  function split(pages, name) {
    const file = name.replace(/\.pdf$/i, '').replace(/[_\-]+/g, ' ');
    let lv = levelOf(file) || +(file.match(/(?:^| )(?:س|as|annee)? ?([1-5])(?= |$)/i) || [])[1] || 0, dom = domainOf(file);
    const groups = new Map(), tables = [];
    pages.forEach(lines => {
      /* صفحة بشكل جدول «مخطط الوحدة»: السنة والميدان من ترويستها */
      if (lines.table && lines.table.length) {
        const text = lines.map(l => l.cells.map(c => c.s).join(' '));
        const pl = text.map(levelOf).find(x => x) || lv;
        const pd = domainOf(text.filter(t => /الميدان/.test(t)).join(' ')) || dom;
        const units = lines.table.map(r => ({ code: pd + ':' + r.type.k + (r.type.k === 'U' ? ':' + r.type.n : ''), o: r.o, c: r.c }));
        tables.push({ lv: pl, dom: pd, file: name, units, rows: units.map(u => u.o + '\t' + u.c) });
        lv = pl; dom = pd;
        return;
      }
      lines.forEach(l => {
      const t = l.cells.map(c => c.s).join(' ');
      if (!/(^|[\s|])[أا]ن (ي|ت)/.test(t)) { lv = levelOf(t) || lv; dom = domainOf(t) || dom; }
      const k = lv + ':' + dom;
      if (!groups.has(k)) groups.set(k, { lv, dom, lines: [] });
      groups.get(k).lines.push(l);
      });
    });
    return tables.concat([...groups.values()].map(g => ({ lv: g.lv, dom: g.dom, file: name, rows: parseUnits([g.lines]) })).filter(g => g.rows.length));
  }

  const plain = pages => pages.map(p => p.map(l => l.cells.map(c => c.s).join('\t')).join('\n')).join('\n\n');

  root.PdfImport = { read, parsePlan, parseUnits, split, plain };
})(window);
