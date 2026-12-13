// Mooneh Contracts — قارئ عروض الأسعار (PDF) — يدعم القالبين
// parseQuote(pdfjsLib, data) -> {template, header, lines[], insurance, terms[], warnings[]}
(function (root) {
  const norm = s => (s || '').normalize('NFKC').replace(/[\u2010-\u2015\u2212]/g, '-').replace(/\s+/g, ' ').trim();
  const FIXES = [[/\bCartoons\b/gi, 'Cartons'], [/\bCelius\b/gi, 'Celsius'], [/first team/gi, 'first party']];
  let FIXLOG = null;
  const fix = s => FIXES.reduce((a, [r, t]) => a.replace(r, m => { if (FIXLOG) FIXLOG.add(m + ' → ' + t); return t; }), s);
  const HOLIDAY_RATE = /\(?\s*Rate\s*[*×x]\s*1\.5\s*During\s+Public\s+Holidays\s*\)?\.?/gi;
  const LABELS = { customer: /^Addressed To:?$/i, ref: /^Proposal Reference:?$/i, validity: /^Proposal Validity:?$/i, date: /^Submission Date:?$/i, start: /^Contract Start Date:?$/i };

  async function readPages(pdfjsLib, data) {
    const doc = await pdfjsLib.getDocument({ data, isEvalSupported: false }).promise;
    const pages = [];
    for (let p = 1; p <= doc.numPages; p++) {
      const pg = await doc.getPage(p); const vp = pg.getViewport({ scale: 1 }); const tc = await pg.getTextContent();
      const items = [];
      for (const it of tc.items) {
        const s = norm(it.str); if (!s) continue;
        items.push({ s, x: it.transform[4], y: vp.height - it.transform[5], w: it.width, p });
      }
      pages.push({ items, h: vp.height });
    }
    return pages;
  }

  // دمج الكلمات المتجاورة على نفس السطر
  function joinLine(arr) { return arr.sort((a, b) => a.x - b.x).map(i => i.s).join(' ').replace(/\s+/g, ' ').trim(); }
  function linesOf(items, tol = 3) {
    const out = [];
    [...items].sort((a, b) => a.y - b.y || a.x - b.x).forEach(it => {
      const L = out.find(l => Math.abs(l.y - it.y) <= tol && l.p === it.p);
      if (L) L.items.push(it); else out.push({ y: it.y, p: it.p, items: [it] });
    });
    out.forEach(l => { l.s = joinLine(l.items); l.x = Math.min(...l.items.map(i => i.x)); });
    return out;
  }
  const joinCell = (lines, tight) => lines.reduce((a, l) => {
    if (!a) return l.s;
    if (tight && /[\d.,]$/.test(a) && /^[\d.,]/.test(l.s)) return a + l.s; // 2,000.0 + 00 JOD
    if (/[a-z]{5,}$/i.test(a) && /[a-z]$/.test(a) && /^[a-z]{1,3}(?![a-z])/.test(l.s)) return a + l.s; // Contain+er ، Shipmen+t ، Temperatu+re-Controlled
    return a + ' ' + l.s;
  }, '');

  // تقسيم أسطر متتالية على صفوف بحيث يكون مركز كل كتلة أقرب ما يمكن لمركز صفها (برمجة ديناميكية)
  function assignBlocks(lines, rowsY, allowEmpty) {
    const n = lines.length, m = rowsY.length, INF = 1e18;
    const cost = (i, j, r) => { const c = (lines[i].y + lines[j - 1].y) / 2; return (c - rowsY[r]) ** 2 + (lines[j - 1].y - lines[i].y) * 0.01; };
    const D = Array.from({ length: m + 1 }, () => Array(n + 1).fill(INF)), B = Array.from({ length: m + 1 }, () => Array(n + 1).fill(-1));
    D[0][0] = 0;
    for (let r = 0; r < m; r++) for (let i = 0; i <= n; i++) {
      if (D[r][i] >= INF) continue;
      if (allowEmpty && D[r][i] + 400 < D[r + 1][i]) { D[r + 1][i] = D[r][i] + 400; B[r + 1][i] = i; }
      for (let j = i + 1; j <= n; j++) { const v = D[r][i] + cost(i, j, r); if (v < D[r + 1][j]) { D[r + 1][j] = v; B[r + 1][j] = i; } }
    }
    const res = Array(m).fill(null).map(() => []);
    let j = n; for (let r = m; r > 0; r--) { const i = B[r][j]; res[r - 1] = lines.slice(i, j); j = i; }
    return res;
  }
  // تقسيم الصفوف على خلايا مدموجة عمودياً (نشاط/خدمة) — كل خلية تغطي صفوف متتالية
  function assignSpans(cells, rowsY) {
    const n = rowsY.length, m = cells.length, INF = 1e18;
    if (!m) return Array(n).fill('');
    const D = Array.from({ length: m + 1 }, () => Array(n + 1).fill(INF)), B = Array.from({ length: m + 1 }, () => Array(n + 1).fill(-1));
    D[0][0] = 0;
    for (let c = 0; c < m; c++) for (let i = 0; i < n; i++) {
      if (D[c][i] >= INF) continue;
      for (let j = i + 1; j <= n; j++) { const ctr = (rowsY[i] + rowsY[j - 1]) / 2, v = D[c][i] + (ctr - cells[c].y) ** 2; if (v < D[c + 1][j]) { D[c + 1][j] = v; B[c + 1][j] = i; } }
    }
    const out = Array(n).fill(''); let j = n;
    for (let c = m; c > 0; c--) { const i = B[c][j]; for (let k = i; k < j; k++) out[k] = cells[c - 1].s; j = i; }
    return out;
  }
  function mergeCells(lines, gap = 16) {
    const cells = [];
    lines.forEach(l => { const c = cells[cells.length - 1]; if (c && l.y - c.y1 <= gap) { c.s += ' ' + l.s; c.y1 = l.y; c.y = (c.y0 + l.y) / 2; } else cells.push({ s: l.s, y0: l.y, y1: l.y, y: l.y }); });
    return cells;
  }

  const COLS = [['#', /^#$/], ['activity', /^Activity$/i], ['service', /^Service$/i], ['commodity', /^Commodity$/i], ['temp', /^Temp/i], ['area', /^Designated/i],
    ['minBilling', /^Minimum/i], ['period', /^Contract$/i], ['rate', /^Unit( Rate)?$/i], ['uom', /^UOM$/i], ['desc', /^Service Description$/i]];

  function findHeader(items) {
    const svc = items.find(i => /^Service$/i.test(i.s) && items.some(u => /^UOM$/i.test(u.s) && Math.abs(u.y - i.y) < 6));
    if (!svc) return null;
    const band = items.filter(i => Math.abs(i.y - svc.y) <= 12);
    const cols = [];
    COLS.forEach(([k, re]) => { const it = band.find(i => re.test(i.s)); if (it) cols.push({ k, cx: it.x + it.w / 2 }); });
    return { cols: cols.sort((a, b) => a.cx - b.cx), bottom: Math.max(...band.map(i => i.y)) + 6 };
  }

  function parseRate(s) { const m = (s || '').replace(/,/g, '').match(/-?\d+(\.\d+)?/); return m ? +m[0] : null; }
  function tempMode(s) {
    const t = (s || '').replace(/\s/g, '');
    const hits = [/2-8/.test(t), /15-25/.test(t), /frozen|-18|-20/i.test(t), /ambient/i.test(t)].filter(Boolean).length;
    if (hits > 1) return (s || '').replace(/\s*°\s*C/g, ' °C').replace(/\s+/g, ' ').trim(); // أكثر من حرارة: النص زي ما هو
    if (/2-8/.test(t)) return '2-8';
    if (/15-25/.test(t)) return '15-25';
    if (/frozen|-18|-20/i.test(t)) return 'Frozen';
    if (/ambient/i.test(t)) return 'Ambient';
    return s ? s : '';
  }

  async function parseQuote(pdfjsLib, data) {
    const pages = await readPages(pdfjsLib, data);
    const warnings = [], notes = []; FIXLOG = new Set();
    const FOOT = y => y > 735;
    const all = pages.flatMap(pg => pg.items);
    // ------ رأس العرض
    const p1 = pages[0].items, header = {};
    const labelItems = p1.filter(i => Object.values(LABELS).some(r => r.test(i.s)));
    for (const [k, re] of Object.entries(LABELS)) {
      const L = p1.find(i => re.test(i.s)); if (!L) continue;
      const right = labelItems.filter(o => o !== L && Math.abs(o.y - L.y) < 4 && o.x > L.x).sort((a, b) => a.x - b.x)[0];
      const below = labelItems.filter(o => o.y > L.y + 4).sort((a, b) => a.y - b.y)[0];
      const vals = p1.filter(i => i !== L && i.x > L.x + L.w - 2 && (!right || i.x < right.x - 2) && i.y > L.y - 4 && i.y < Math.min(below ? below.y - 4 : 1e9, L.y + 22) && !labelItems.includes(i));
      header[k] = norm(linesOf(vals).map(l => l.s).join(' '));
    }
    // ------ الجدول
    let cols = null; const rows = [];
    const template = { has: false };
    const termsAt = all.find(i => /^Terms & Conditions:?$/i.test(i.s));
    for (const pg of pages) {
      const h = findHeader(pg.items); if (h) cols = h;
      if (!cols) continue;
      const top = h ? h.bottom : 140;
      const endY = termsAt && termsAt.p === pg.items[0]?.p ? termsAt.y - 4 : 735;
      if (termsAt && pg.items[0] && pg.items[0].p > termsAt.p) continue;
      const body = pg.items.filter(i => i.y > top && i.y < endY && !FOOT(i.y));
      if (!body.length) continue;
      const colOf = it => { const c = it.x + it.w / 2; return cols.cols.reduce((b, k) => Math.abs(k.cx - c) < Math.abs(b.cx - c) ? k : b).k; };
      const byCol = {}; body.forEach(it => (byCol[colOf(it)] = byCol[colOf(it)] || []).push(it));
      const numbered = cols.cols.some(c => c.k === '#');
      template.has = true; template.name = numbered ? 'A' : 'B';
      const anchors = numbered ? linesOf(byCol['#'] || []).filter(l => /^\d+$/.test(l.s)) : linesOf(byCol.rate || []).filter(l => /\d/.test(l.s) && !/^JOD$/i.test(l.s));
      // في القالب B سعر مكتوب على سطرين نادر؛ في A السعر مقسوم على سطرين ويُربط بالمراسي
      let rowY = anchors.map(a => a.y);
      if (!numbered) { // دمج قيم السعر اللي على سطرين متقاربين جداً
        const merged = []; anchors.forEach(a => { const last = merged[merged.length - 1]; if (last && a.y - last.y < 9) last.y = (last.y + a.y) / 2; else merged.push({ y: a.y }); }); rowY = merged.map(a => a.y);
      }
      const pageRows = rowY.map(y => ({ y, p: pg.items[0].p }));
      for (const c of cols.cols) {
        if (c.k === '#') continue;
        const ls = linesOf(byCol[c.k] || []);
        if (!numbered && (c.k === 'activity' || c.k === 'service')) {
          const vals = assignSpans(mergeCells(ls), rowY); vals.forEach((v, i) => pageRows[i][c.k] = v);
        } else if (numbered) { // القالب A: كل صف شريط ثابت يبدأ قبل الرقم بقليل
          rowY.forEach((y, i) => { const a = y - 21, b = i + 1 < rowY.length ? rowY[i + 1] - 21 : 1e9; pageRows[i][c.k] = joinCell(ls.filter(l => l.y >= a && l.y < b), c.k === 'rate'); });
        } else {
          const blocks = assignBlocks(ls, rowY, true);
          blocks.forEach((b, i) => pageRows[i][c.k] = joinCell(b, c.k === 'rate'));
        }
      }
      rows.push(...pageRows);
    }
    if (!template.has) warnings.push('لم يُعثر على جدول الأسعار في الملف');
    // ------ تنظيف الأسطر
    let insurance = null; const lines = [];
    rows.forEach(r => {
      const o = {
        activity: fix(r.activity || ''), service: fix(r.service || ''), commodity: fix(r.commodity || ''), temp: tempMode(fix(r.temp || '')),
        area: fix(r.area || ''), minBilling: fix(r.minBilling || ''), period: fix(r.period || ''), rateText: fix(r.rate || ''), rate: parseRate(r.rate),
        uom: fix(r.uom || ''), desc: fix(r.desc || '')
      };
      if (HOLIDAY_RATE.test(o.desc)) { notes.push('شلنا «Rate ×1.5 During Public Holidays» من وصف ' + (o.service || 'سطر')); o.desc = o.desc.replace(HOLIDAY_RATE, '').replace(/\s+/g, ' ').trim(); }
      HOLIDAY_RATE.lastIndex = 0;
      if (/insurance/i.test(o.service)) { insurance = { rate: o.rate, uom: o.uom, raw: o }; notes.push('سطر التأمين انتقل لصندوق التأمين'); return; }
      if (o.rate == null) warnings.push('سطر بدون سعر: ' + (o.service || '?'));
      lines.push(o);
    });
    // ------ الشروط
    const terms = [];
    if (termsAt) {
      const tItems = all.filter(i => (i.p > termsAt.p || (i.p === termsAt.p && i.y > termsAt.y + 4)) && !FOOT(i.y));
      const tl = linesOf(tItems).sort((a, b) => a.p - b.p || a.y - b.y);
      tl.forEach(l => {
        let s = l.s; const bullet = /^-\s*/.test(s);
        s = s.replace(/^-\s*/, '');
        if (bullet || !terms.length) terms.push(s); else terms[terms.length - 1] += ' ' + s;
      });
    }
    const cleanTerms = [];
    let hadTax = false, hadNoIns = false;
    terms.map(t => fix(t).replace(/\s+/g, ' ').trim()).forEach(t => {
      if (/sales tax/i.test(t)) { hadTax = true; notes.push('حُذف شرط الضريبة (يظهر في الشريط الأصفر)'); return; }
      if (/do not include insurance/i.test(t)) { hadNoIns = true; return; }
      if (/public holidays/i.test(t)) { notes.push('حُذف شرط العطل الرسمية'); if (/overtime charges/i.test(t)) cleanTerms.push('Overtime charges are included in the invoice at the end of the month.'); return; }
      if (!/[.)]$/.test(t)) t += '.';
      cleanTerms.push(t);
    });
    if (!insurance) { cleanTerms.push('The prices listed above do not include insurance.'); notes.push('لا يوجد سطر تأمين، فأُضيف شرط «الأسعار لا تشمل التأمين»'); }
    if (!header.ref) warnings.push('لم يُعثر على رقم العرض');
    return {
      template: template.name || '?', header: {
        customer: header.customer || '', ref: header.ref || '', date: header.date || '', validity: header.validity || '', start: header.start || ''
      }, lines, insurance, terms: cleanTerms, warnings, fixes: [...FIXLOG].map(x => 'صحّحنا ' + x).concat(notes), pages: pages.length
    };
  }
  root.MoonehSapParse = { parseQuote };
  if (typeof module !== 'undefined') module.exports = { parseQuote };
})(typeof window !== 'undefined' ? window : globalThis);
