/* استيراد «التعلمات» و«محتوى التعلم» من ملفات PDF «مخطط الوحدة التعلمية».
   يقرأ حدود الجدول المرسومة في الصفحة، ثم يستخرج لكل حصة (وضعية مشكلة / وحدة / إدماجية / إدماج كلي / تحصيلي)
   نص عمودي «التعلمات» و«محتوى التعلم»، ويحدد السنة والميدان من ترويسة الملف. */
(function (root) {
  'use strict';
  const clean = s => s.normalize('NFKC').replace(/[\u0000-\u001f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, '');
  const ITEM = i => ({ s: clean(i.str), x: i.transform[4], y: i.transform[5], w: i.width, h: Math.abs(i.transform[3]) || i.height || 8 });

  /* مستطيل محيط بمسار الرسم (يدعم صيغتي pdf.js القديمة والجديدة) */
  function bboxOf(a, OPS) {
    const mm = a[2];
    if (mm && mm.length >= 4 && isFinite(mm[0])) return [mm[0], mm[1], mm[2], mm[3]];
    const ops = a[0], c = a[1];
    if (!ops || typeof ops === 'number' || !c) return null;
    const xs = [], ys = []; let k = 0;
    for (const op of ops) {
      if (op === OPS.rectangle) { xs.push(c[k], c[k] + c[k + 2]); ys.push(c[k + 1], c[k + 1] + c[k + 3]); k += 4; }
      else if (op === OPS.moveTo || op === OPS.lineTo) { xs.push(c[k]); ys.push(c[k + 1]); k += 2; }
      else if (op === OPS.curveTo) k += 6;
      else if (op === OPS.curveTo2 || op === OPS.curveTo3) k += 4;
    }
    return xs.length ? [Math.min.apply(null, xs), Math.min.apply(null, ys), Math.max.apply(null, xs), Math.max.apply(null, ys)] : null;
  }

  /* خطوط الجدول: مستطيلات رفيعة أفقية (H) وعمودية (V) */
  async function rules(page, OPS) {
    const { fnArray, argsArray } = await page.getOperatorList();
    let m = [1, 0, 0, 1, 0, 0]; const stack = [], H = [], V = [];
    const mul = (a, b) => [a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1], a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3], a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5]];
    fnArray.forEach((f, i) => {
      if (f === OPS.save) stack.push(m.slice());
      else if (f === OPS.restore) m = stack.pop() || m;
      else if (f === OPS.transform) m = mul(m, argsArray[i]);
      else if (f === OPS.constructPath) {
        const b = bboxOf(argsArray[i], OPS); if (!b) return;
        const x = [m[0] * b[0] + m[4], m[0] * b[2] + m[4]].sort((p, q) => p - q), y = [m[3] * b[1] + m[5], m[3] * b[3] + m[5]].sort((p, q) => p - q);
        if (y[1] - y[0] < 2 && x[1] - x[0] > 8) H.push({ y: (y[0] + y[1]) / 2, x0: x[0], x1: x[1] });
        if (x[1] - x[0] < 2 && y[1] - y[0] > 8) V.push({ x: (x[0] + x[1]) / 2, y0: y[0], y1: y[1] });
      }
    });
    return { H, V };
  }

  /* أسطر نص: من الأعلى إلى الأسفل، وكل سطر من اليمين إلى اليسار */
  function linesOf(items) {
    const rows = [];
    items.slice().sort((a, b) => b.y - a.y).forEach(i => {
      const r = rows[rows.length - 1];
      if (r && Math.abs(r.y - i.y) < Math.max(2, i.h * 0.5)) r.items.push(i); else rows.push({ y: i.y, items: [i] });
    });
    return rows.map(r => {
      let out = '', left = null;
      r.items.sort((a, b) => (b.x + b.w) - (a.x + a.w)).forEach(i => {
        const gap = left === null ? 0 : left - (i.x + i.w);
        out += (left !== null && gap > i.h * 0.15 ? ' ' : '') + i.s;
        left = left === null ? i.x : Math.min(left, i.x);
      });
      return out;
    });
  }
  /* إصلاح عيوب شائعة في نص PDF العربي */
  const tidy = s => s
    .replace(/[\u064b-\u0652\u0670\u0640]/g, '')
    .replace(/(سر|طر|فر|تمر) (?=يع)/g, '$1')
    .replace(/\)([^()]*)\(/g, '($1)')
    .replace(/(^|\s)ا\s+(?=ل)/g, '$1ا')
    .replace(/(^|\s)ب\s+(?=ال)/g, '$1ب')
    .replace(/\s+/g, ' ').trim();
  const textOf = items => tidy(linesOf(items).join(' '));

  /* نوع الحصة من نص خانتها */
  function classify(text) {
    const t = text.replace(/[()]/g, ' ').replace(/\s+/g, ' ');
    if (/تشخي/.test(t)) return { k: 'D' };
    if (/مشكلة|انطلاق|انطالق/.test(t)) return { k: 'P' };
    if (/تحصيلي/.test(t)) return { k: 'T' };
    if (/كلي/.test(t)) return { k: 'K' };
    const num = (t.match(/\d+/) || [])[0];
    if (/دماج/.test(t)) return { k: +num === 2 ? 'I2' : 'I1' };
    if (/تعليمية|وحدة/.test(t) && num) { const ab = (t.match(/(?:^| )([أإاب])(?= |$)/) || [])[1]; return { k: 'U', n: +num + (ab ? (ab === 'ب' ? 'ب' : 'أ') : '') }; }
    return null;
  }

  const norm = t => t.replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي');
  function levelOf(t) {
    const n = norm(t), m = n.match(/السنه\s*(\S+)/); if (!m) return 0;
    const w = m[1]; if (/^[1-5]$/.test(w)) return +w;
    return /اولي/.test(w) ? 1 : /ثاني/.test(w) ? 2 : /ثالث/.test(w) ? 3 : /رابع/.test(w) ? 4 : /خامس/.test(w) ? 5 : 0;
  }
  const domainOf = t => { const n = norm(t); return /وضعيات|تنقل/.test(n) ? 1 : /قاعدي/.test(n) ? 2 : /هيكل|بناء/.test(n) ? 3 : 0; };

  /* صفحة واحدة: الأعمدة من ترويسة الجدول، والصفوف من الخطوط الأفقية في عمود «نوع الحصة» */
  function extractPage(items, rl) {
    const { H, V } = rl, out = { meta: '', rows: [] };
    const heads = items.filter(i => /^\s*نوع/.test(i.s)).sort((a, b) => b.y - a.y);
    for (const head of heads) {
      const hx = head.x + head.w / 2;
      const xs = [];
      V.filter(v => v.y0 <= head.y + 1 && v.y1 >= head.y + 1).map(v => v.x).sort((a, b) => a - b).forEach(x => { if (!xs.length || x - xs[xs.length - 1] > 2) xs.push(x); });
      if (xs.length < 5) continue;
      const cover = h => h.x0 <= hx && h.x1 >= hx;
      const above = Math.min.apply(null, H.filter(h => cover(h) && h.y > head.y + 1).map(h => h.y).concat([1e9]));
      const below = Math.max.apply(null, H.filter(h => cover(h) && h.y < head.y - 1).map(h => h.y).concat([-1e9]));
      if (above > 1e8 || below < -1e8) continue;
      const inCol = (i, c, lo, hi) => { const cx = i.x + i.w / 2, cy = i.y + i.h * 0.3; return cx > c[0] && cx < c[1] && cy > lo && cy < hi; };
      const cols = {};
      for (let k = 0; k < xs.length - 1; k++) {
        const c = [xs[k], xs[k + 1]], label = textOf(items.filter(i => inCol(i, c, below, above))).replace(/\s/g, '');
        if (/نوع/.test(label)) cols.type = c;
        else if (/مركبات/.test(label)) cols.comp = c;
        else if (/محتوىالتعلم/.test(label)) cols.c = c;
        else if (/التعلمات/.test(label)) cols.o = c;
      }
      if (!cols.type || !cols.o || !cols.c) continue;
      const mid = (cols.type[0] + cols.type[1]) / 2, ys = [];
      H.filter(h => h.x0 < mid && h.x1 > mid && h.y <= below + 1).map(h => h.y).sort((a, b) => b - a).forEach(y => { if (!ys.length || ys[ys.length - 1] - y > 3) ys.push(y); });
      for (let k = 0; k < ys.length - 1; k++) {
        const cell = c => textOf(items.filter(i => inCol(i, c, ys[k + 1], ys[k])));
        const type = classify(cell(cols.type));
        if (type) out.rows.push({ type, o: cell(cols.o), c: cell(cols.c) });
      }
      out.meta = linesOf(items.filter(i => i.y > above)).filter(t => /الميدان|المستوى/.test(t)).join(' ');
      return out;
    }
    return out;
  }

  /* ملف كامل -> { lv, dom, units: [{code, o, c}], error? } */
  async function parseData(data, lib, name) {
    const doc = await lib.getDocument({ data: data, useSystemFonts: true }).promise;
    let meta = ''; const rows = [];
    for (let n = 1; n <= doc.numPages; n++) {
      const page = await doc.getPage(n);
      const items = (await page.getTextContent()).items.filter(i => 'str' in i).map(ITEM).filter(i => i.s.trim());
      const r = extractPage(items, await rules(page, lib.OPS));
      if (r.meta && !meta) meta = r.meta;
      rows.push.apply(rows, r.rows);
    }
    let lv = levelOf(meta);
    if (!lv && name) { const f = (name.match(/(?:^|[^0-9])([1-5])(?![0-9])/) || [])[1]; if (f) lv = +f; }
    const dom = domainOf(meta);
    const res = { name: name || '', lv: lv, dom: dom, units: [] };
    if (!rows.length) { res.error = 'لم أجد جدول «مخطط الوحدة التعلمية» في هذا الملف'; return res; }
    if (!lv || !dom) { res.error = 'تعذّر تحديد ' + (!lv ? 'السنة' : 'الميدان') + ' من ترويسة الملف'; return res; }
    const seen = {};
    rows.forEach(r => {
      const code = dom + ':' + r.type.k + (r.type.k === 'U' ? ':' + r.type.n : '');
      if (seen[code]) return; seen[code] = 1;
      res.units.push({ code: code, o: r.o, c: r.c });
    });
    return res;
  }

  /* من المتصفح: ملف File */
  async function parseFile(file) {
    const lib = await import('./vendor/pdf.min.mjs');
    lib.GlobalWorkerOptions.workerSrc = new URL('vendor/pdf.worker.min.mjs', location.href).href;
    return parseData(new Uint8Array(await file.arrayBuffer()), lib, file.name);
  }

  root.PdfUnits = { parseFile: parseFile, parseData: parseData };
})(typeof window !== 'undefined' ? window : globalThis);
