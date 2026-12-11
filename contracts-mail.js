/* أنظمة مونة · قوالب إيميلات العقود (مبنية من mooneh-mailer/lib) */
(function () {
  var M = {};
  (function (module) {
// قوالب الإيميلات — HTML آمن للإيميل (جداول وستايل داخلي)
const LOGO = 'https://moonehtrade.github.io/mooneh-contracts/logo.png';
const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const F = "font-family:Tahoma,'Segoe UI',Arial,sans-serif";
const C = { ink: '#1f2a36', mut: '#5b6b7b', line: '#edf1f5', navy: '#061a2c', head: '#14263A', cyan: '#00c7ed', blue: '#0072ed', green: '#067647', red: '#b42318', amber: '#8a5a00' };
const TAG = { amber: ['#fff4d6', C.amber], green: ['#e3f6e8', C.green], red: ['#fde8e8', C.red], blue: ['#e6f1fd', '#0054b1'], gray: ['#eef1f4', C.mut] };
const tag = (t, k) => { const c = TAG[k] || TAG.gray; return '<span style="display:inline-block;padding:2px 9px;border-radius:12px;font-size:12px;font-weight:bold;background:' + c[0] + ';color:' + c[1] + '">' + esc(t) + '</span>'; };
const ltr = t => '<span dir="ltr" style="unicode-bidi:embed">' + esc(t) + '</span>';
const h2 = t => '<h2 style="margin:0 0 8px;font-size:20px;color:' + C.ink + '">' + t + '</h2>';
const h3 = t => '<h3 style="margin:20px 0 6px;font-size:15px;color:' + C.head + '">' + t + '</h3>';
const p = t => '<p style="margin:0 0 12px;font-size:14px;line-height:1.8;color:#3a4856">' + t + '</p>';
const btn = (t, href, kind) => '<a href="' + esc(href) + '" style="display:inline-block;background:' + (kind === 'o' ? '#ffffff' : kind === 'g' ? C.green : C.blue) + ';color:' + (kind === 'o' ? '#0054b1' : '#ffffff') + ';border:1px solid ' + (kind === 'o' ? '#b8d4f5' : 'transparent') + ';text-decoration:none;padding:10px 20px;border-radius:8px;font-weight:bold;font-size:14px;margin-left:8px">' + esc(t) + '</a>';
// جدول: cols = [{t:'عنوان', ltr?:bool}], rows = [[html,...]]
function table(cols, rows, opt) {
  opt = opt || {};
  if (!rows.length) return p('<span style="color:' + C.mut + '">' + esc(opt.empty || 'ما في') + '</span>');
  return '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;font-size:13px;margin:4px 0 14px">' +
    '<tr>' + cols.map(c => '<th align="right" style="background:' + C.head + ';color:#fff;padding:7px 9px;font-weight:bold;' + F + '">' + esc(c.t || c) + '</th>').join('') + '</tr>' +
    rows.map(r => '<tr>' + r.map((v, i) => '<td align="right" style="padding:7px 9px;border-bottom:1px solid ' + C.line + ';' + F + ';color:' + C.ink + '"' + ((cols[i] || {}).ltr ? ' dir="ltr"' : '') + '>' + v + '</td>').join('') + '</tr>').join('') + '</table>';
}
function kv(rows) {
  return '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;font-size:13.5px;margin:6px 0 14px">' +
    rows.map(r => '<tr><td style="padding:7px 10px;border-bottom:1px solid ' + C.line + ';color:' + C.mut + ';width:38%;' + F + '">' + esc(r[0]) + '</td><td style="padding:7px 10px;border-bottom:1px solid ' + C.line + ';' + F + '">' + r[1] + '</td></tr>').join('') + '</table>';
}
function kpis(items) { // [[قيمة, عنوان, لون؟]]
  return '<table role="presentation" width="100%" cellpadding="0" cellspacing="6" style="margin:4px 0 12px"><tr>' + items.map(k => '<td width="' + Math.floor(100 / items.length) + '%" style="background:#f3f7fb;border-top:3px solid ' + (k[2] === 'r' ? '#e5484d' : k[2] === 'w' ? '#f5a524' : C.cyan) + ';border-radius:8px;padding:10px 12px;' + F + '"><div style="font-size:22px;font-weight:bold;color:' + C.ink + '">' + esc(k[0]) + '</div><div style="font-size:12px;color:' + C.mut + '">' + esc(k[1]) + '</div></td>').join('') + '</tr></table>';
}
function bar(pct, lvl) { const w = Math.max(0, Math.min(100, Math.round(pct))), col = lvl === 'r' ? '#e5484d' : lvl === 'w' ? '#f5a524' : C.blue;
  return '<table role="presentation" cellpadding="0" cellspacing="0" style="display:inline-table;vertical-align:middle;width:110px;margin-right:6px"><tr><td style="background:#e7edf3;border-radius:5px;height:8px;padding:0"><div style="width:' + w + '%;background:' + col + ';height:8px;border-radius:5px"></div></td></tr></table>'; }
const note = t => '<div style="background:#fff8e6;border-right:4px solid #f5a524;padding:10px 12px;border-radius:6px;font-size:13.5px;margin:8px 0 14px">' + t + '</div>';
function wrap(system, kind, body, settingsUrl) {
  return '<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"></head><body style="margin:0;background:#f3f6f9;' + F + ';direction:rtl">' +
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f3f6f9"><tr><td align="center" style="padding:20px 10px">' +
    '<table role="presentation" width="640" cellpadding="0" cellspacing="0" style="max-width:640px;width:100%;background:#ffffff;border:1px solid #e1e7ee;border-radius:10px;overflow:hidden" dir="rtl">' +
    '<tr><td style="background:' + C.navy + ';border-bottom:3px solid ' + C.cyan + ';padding:14px 22px"><table role="presentation" cellpadding="0" cellspacing="0"><tr><td style="padding-left:14px"><img src="' + LOGO + '" alt="MOONEH" height="26" style="display:block;height:26px"></td><td style="border-right:1px solid #33475b;padding-right:12px;' + F + '"><div style="color:#fff;font-size:15px;font-weight:bold">' + esc(system) + '</div><div style="color:#9fb3c8;font-size:12.5px">' + esc(kind) + '</div></td></tr></table></td></tr>' +
    '<tr><td style="padding:22px;' + F + ';color:' + C.ink + ';text-align:right">' + body + '</td></tr>' +
    '<tr><td style="padding:14px 22px;background:#f7f9fb;border-top:1px solid ' + C.line + ';font-size:12px;color:#7b8a99;line-height:1.8;' + F + '">هاد إيميل تلقائي من أنظمة مونة · لا ترد عليه.<br>بتقدر تغيّر الإيميلات اللي بتوصلك من ' + (settingsUrl ? '<a href="' + esc(settingsUrl) + '" style="color:#0054b1">الإعدادات ← الإيميلات</a>' : 'الإعدادات ← الإيميلات') + '.</td></tr>' +
    '</table></td></tr></table></body></html>';
}
module.exports = { esc, tag, ltr, h2, h3, p, btn, table, kv, kpis, bar, note, wrap, C };

  M['./tpl'] = module.exports; })({});
  (function (module, require) {
// إيميلات نظام العقود: طلب موافقة، نتيجة الموافقة، عقد موقّع، صلاحية عرض، الملخّص اليومي
const T = require('./tpl');
const DAY = 864e5, ms = v => v ? new Date(v).getTime() : 0;
const APP = 'https://moonehtrade.github.io/mooneh-contracts/';
const SYS = 'عروض الأسعار والعقود';
const money = n => (n == null || n === '' || !isFinite(Number(n))) ? '—' : Number(n).toLocaleString('en-US', { minimumFractionDigits: 3, maximumFractionDigits: 3 });
const dmy = v => { if (!v) return ''; const d = new Date(v); return ('0' + d.getDate()).slice(-2) + '/' + ('0' + (d.getMonth() + 1)).slice(-2) + '/' + d.getFullYear(); };
const uomPer = l => (l.uom || '') + (l.per ? (l.uom ? ' / ' : '') + l.per : '');

// مين بيستلم: @gm @delegate @owner @sales + إيميلات
function resolve(list, ctx, q) {
  const out = [];
  (list || []).forEach(x => {
    x = String(x || '').trim(); if (!x) return;
    if (x === '@gm') ctx.users.filter(u => u.Role === 'gm').forEach(u => out.push(u.Title));
    else if (x === '@sales') ctx.users.filter(u => u.Role === 'sales').forEach(u => out.push(u.Title));
    else if (x === '@delegate') { if (ctx.dlg && ctx.dlg.active && ctx.dlg.email) out.push(ctx.dlg.email); }
    else if (x === '@owner') { if (q && q.CreatedBy) out.push(q.CreatedBy); }
    else if (/@/.test(x)) out.push(x);
  });
  return out;
}

function reqMail(o) {
  const x = o.quote, ls = x.data.lines || [], ch = ls.filter(l => l.old != null || l.isNew);
  const rows = ch.map(l => [T.ltr(l.service), T.ltr(uomPer(l)), l.isNew ? '—' : money(l.old),
    '<b>' + money(l.rate) + '</b> ' + (l.isNew ? T.tag('جديد', 'blue') : Number(l.rate) > Number(l.old) ? T.tag('▲ ' + Math.round((l.rate - l.old) / l.old * 100) + '%', 'green') : T.tag('▼ ' + Math.round((l.old - l.rate) / l.old * 100) + '%', 'red'))]);
  const removed = (o.cmp.removed || []).map(l => [T.ltr(l.service), T.ltr(uomPer(l)), money(l.rate), T.tag('انشال', 'gray')]);
  const body = T.tag('بانتظار موافقتك', 'amber') + '<div style="height:10px"></div>' + T.h2('عرض سعر بحاجة موافقة') +
    T.p('رفع <b>' + T.esc(x.CreatedByName || x.CreatedBy || '') + '</b> عرض سعر وبعثه للموافقة.') +
    T.kv([['رقم العرض', '<b>' + T.esc(x.Title) + '</b> · النسخة ' + x.Version], ['العميل', T.esc(x.Customer)],
      ['عدد الأسطر', ls.length + ' سطر · ' + (x.data.insurance ? 'مع تأمين' : 'بدون تأمين')], ['صالح لغاية', dmy(x.ValidUntil)]]) +
    (o.prev ? T.h3('شو تغيّر عن النسخة ' + o.prev.version) + T.table([{ t: 'الخدمة' }, { t: 'الوحدة' }, { t: 'كان' }, { t: 'صار' }], rows.concat(removed), { empty: 'ما تغيّرت الأسعار عن النسخة السابقة' }) : '') +
    '<div style="margin-top:8px">' + T.btn('✓ افتح ووافق', APP + '#approvals', 'g') + T.btn('شوف العرض كامل', APP + '#q/' + x.id, 'o') + '</div>' +
    T.p('<span style="font-size:12.5px;color:#7b8a99">الموافقة أو الرفض بتصير من جوّا النظام، مش من الإيميل.</span>');
  return { subject: '⏳ عرض سعر بانتظار موافقتك · ' + x.Title + ' · ' + x.Customer, html: T.wrap(SYS, 'طلب موافقة', body, APP + '#settings') };
}
function resMail(x) {
  const ok = x.Status !== 'rejected';
  const body = (ok ? T.tag('معتمد', 'green') : T.tag('مرفوض', 'red')) + '<div style="height:10px"></div>' +
    T.h2(ok ? 'انعتمد عرضك' : 'انرفض عرضك') +
    T.p('العرض <b>' + T.esc(x.Title) + ' v' + x.Version + '</b> لـ' + T.esc(x.Customer) + (ok ? ' صار معتمد وجاهز ينبعت للعميل.' : '.')) +
    T.kv([[ok ? 'وافق' : 'رفض', T.esc(x.DecidedByName || x.DecidedBy || '') + (x.DecidedAs === 'delegate' ? ' (بالتفويض)' : '') + ' · ' + dmy(x.DecidedAt)]]
      .concat(ok ? [['صالح لغاية', dmy(x.ValidUntil)]] : [['سبب الرفض', T.esc(x.DecisionNote || x.Note || '—')]])) +
    (ok ? T.btn('افتح العرض واطبعه', APP + '#q/' + x.id) : T.btn('عدّل وارفع نسخة جديدة', APP + '#q/' + x.id));
  return { subject: (ok ? '✓ انعتمد عرضك · ' : '✕ انرفض عرضك · ') + x.Title + ' · ' + x.Customer, html: T.wrap(SYS, 'نتيجة الموافقة', body, APP + '#settings') };
}
function signedMail(c) {
  const body = T.tag('موقّع', 'green') + '<div style="height:10px"></div>' + T.h2('انرفعت النسخة الموقّعة من عقد') +
    T.kv([['رقم العقد', '<b>' + T.esc(c.Title) + '</b>'], ['العميل', T.esc(c.Customer)], ['المدة', dmy(c.Start) + ' ← ' + (c.open ? 'مفتوح' : dmy(c.End))]]) + T.btn('افتح العقد', APP + '#c/' + c.id);
  return { subject: '✍ عقد موقّع · ' + c.Title + ' · ' + c.Customer, html: T.wrap(SYS, 'عقد موقّع', body, APP + '#settings') };
}
function expiringMail(list) {
  const body = T.h2('عروض صلاحيتها بتخلص قريب') + T.p('هاي عروضك المعتمدة اللي ما رد عليها العميل لسا وصلاحيتها قرّبت تخلص:') +
    T.table([{ t: 'العرض' }, { t: 'العميل' }, { t: 'صالح لغاية' }, { t: 'باقي' }], list.map(x => [T.esc(x.Title + ' v' + x.Version), T.esc(x.Customer), dmy(x.ValidUntil), '<b style="color:#b42318">' + x.left + ' يوم</b>'])) +
    T.btn('افتح عروض الأسعار', APP + '#quotes');
  return { subject: '⏰ عروض صلاحيتها بتخلص قريب (' + list.length + ')', html: T.wrap(SYS, 'تنبيه صلاحية العروض', body, APP + '#settings') };
}
function dailyMail(cs, qs, s, now) {
  const live = cs.filter(c => ['active', 'ending', 'open'].indexOf(c.val) >= 0);
  const endDays = Number(s['تنبيه نهاية العقد (يوم)'] || 30);
  const ending = live.filter(c => !c.open && c.daysLeft != null && c.daysLeft >= 0 && c.daysLeft <= endDays).sort((a, b) => a.daysLeft - b.daysLeft);
  const pend = qs.filter(x => x.st === 'pending').sort((a, b) => ms(a.SubmittedAt) - ms(b.SubmittedAt));
  const unsigned = live.filter(c => c.Status === 'draft' || c.noFile);
  const ren = c => { const q = qs.filter(x => Number(x.CustomerId) === Number(c.CustomerId) && ['pending', 'approved', 'sent'].indexOf(x.st) >= 0 && ms(x.Created || x.QDate) > ms(c.Start)).sort((a, b) => ms(b.Created) - ms(a.Created))[0];
    return c.ren ? T.tag('تجدّد ← ' + c.ren.Title, 'green') : q ? T.tag('عرض تجديد: ' + q.stLabel, 'amber') : T.tag('ما في عرض تجديد', 'red'); };
  const ago = v => { const d = Math.floor((now - ms(v)) / DAY); return d <= 0 ? 'اليوم' : d === 1 ? 'من يوم' : 'من ' + d + ' أيام'; };
  const body = T.h2('ملخّص العقود والعروض') +
    T.kpis([[live.length, 'عقد ساري'], [ending.length, 'بتخلص خلال ' + endDays + ' يوم', ending.length ? 'w' : ''], [pend.length, 'بانتظار الموافقة', pend.length ? 'w' : ''], [unsigned.length, 'بانتظار التوقيع', unsigned.length ? 'r' : '']]) +
    T.h3('⏰ عقود بتخلص خلال ' + endDays + ' يوم') + T.table([{ t: 'العقد' }, { t: 'العميل' }, { t: 'بيخلص' }, { t: 'التجديد' }],
      ending.map(c => [T.esc(c.Title), T.esc(c.Customer), (c.daysLeft <= 7 ? '<b style="color:#b42318">' : '<b>') + (c.daysLeft === 0 ? 'اليوم' : 'بعد ' + c.daysLeft + ' يوم') + '</b> · ' + dmy(c.End), ren(c)]), { empty: 'ما في عقود بتخلص بهالفترة' }) +
    T.h3('⏳ عروض بانتظار الموافقة') + T.table([{ t: 'العرض' }, { t: 'العميل' }, { t: 'انبعت' }], pend.map(x => [T.esc(x.Title + ' v' + x.Version), T.esc(x.Customer), ago(x.SubmittedAt)]), { empty: 'ما في عروض بتستنى' }) +
    T.h3('✍ عقود بانتظار التوقيع أو النسخة الموقّعة مش مرفوعة') + T.table([{ t: 'العقد' }, { t: 'العميل' }, { t: 'الوضع' }],
      unsigned.map(c => [T.esc(c.Title), T.esc(c.Customer), c.Status === 'draft' ? T.tag('بانتظار التوقيع', 'amber') : T.tag('النسخة مش مرفوعة', 'gray')]), { empty: 'كل العقود السارية موقّعة ✓' }) +
    T.btn('افتح نظام العقود', APP);
  return { subject: '📋 ملخّص العقود اليومي · ' + dmy(now), html: T.wrap(SYS, 'الملخّص اليومي', body, APP + '#settings') };
}

async function run(ctx) {
  // ctx: D, s (settings), users, cfg (types), state, now, isDue(key), send(to, mail, tag)
  const { D, cfg, state, now } = ctx;
  ctx.dlg = await D.delegation().catch(() => null);
  const st = state.contracts = state.contracts || {};
  const seed = !st.seeded;
  const qs = await D.listQuotes(), pend = await D.pendingApprovals(), cs = await D.listContracts();
  const mailed = ctx.mailed || new Set(); // اللي بعثه النظام نفسه فوراً

  const last = st.lastRun || 0;
  const qsSt = st.q || {};
  // طلب موافقة
  for (const o of pend) {
    const x = o.quote, k = x.id + ':' + x.Version;
    if (qsSt[k] === 'pending') continue;
    qsSt[k] = 'pending';
    if (!seed && cfg.req.on && !mailed.has('req:' + k)) await ctx.send(resolve(cfg.req.to, ctx, x), reqMail(o), 'طلب موافقة ' + x.Title);
  }
  // نتيجة الموافقة
  for (const x of qs) {
    const k = x.id + ':' + x.Version, done = x.Status === 'approved' || x.Status === 'rejected' || (x.DecidedAt && ['sent', 'accepted', 'declined'].indexOf(x.Status) >= 0);
    if (!done || !x.DecidedAt) continue;
    const prev = qsSt[k];
    if (prev === 'decided') continue;
    qsSt[k] = 'decided';
    if (!seed && cfg.res.on && !mailed.has('res:' + k) && (prev === 'pending' || ms(x.DecidedAt) > last)) await ctx.send(resolve(cfg.res.to, ctx, x), resMail(x), 'نتيجة موافقة ' + x.Title);
  }
  st.q = qsSt;
  // عقد موقّع
  const sg = st.signed || {};
  for (const c of cs) {
    if (!c.SignedUrl || sg[c.id]) continue;
    sg[c.id] = 1;
    if (!seed && cfg.signed.on && !mailed.has('signed:' + c.id)) await ctx.send(resolve(cfg.signed.to, ctx, null), signedMail(c), 'عقد موقّع ' + c.Title);
  }
  st.signed = sg;
  // اليومي
  if (ctx.isDue('contracts-daily')) {
    if (cfg.daily.on) await ctx.send(resolve(cfg.daily.to, ctx, null), dailyMail(cs, qs, ctx.s, now), 'ملخّص العقود');
    if (cfg.expiring.on) {
      const days = Number(ctx.s['تنبيه قرب انتهاء صلاحية العرض (يوم)'] || 3), by = {};
      qs.filter(x => (x.Status === 'approved' || x.Status === 'sent') && x.st !== 'expired').forEach(x => { x.left = Math.ceil((ms(x.ValidUntil) - now) / DAY); if (x.left >= 0 && x.left <= days) { const to = resolve(cfg.expiring.to, ctx, x).join(','); (by[to] = by[to] || []).push(x); } });
      for (const to of Object.keys(by)) await ctx.send(to.split(','), expiringMail(by[to]), 'صلاحية عروض');
    }
    ctx.markSent('contracts-daily');
  }
  st.seeded = true; st.lastRun = now;
}
async function test(ctx, to) {
  const qs = await ctx.D.listQuotes(), cs = await ctx.D.listContracts();
  await ctx.send([to], Object.assign(dailyMail(cs, qs, ctx.s, ctx.now), {}), 'تجربة · ملخّص العقود');
}
module.exports = { run, test, resolve, TYPES: { req: 'طلب موافقة', res: 'نتيجة الموافقة', daily: 'الملخّص اليومي', signed: 'عقد انرفع موقّع', expiring: 'عرض صلاحيته بتخلص' },
  DEFAULTS: { req: { on: true, to: ['@gm', '@delegate'] }, res: { on: true, to: ['@owner'] }, daily: { on: true, to: ['@gm'] }, signed: { on: false, to: [] }, expiring: { on: false, to: ['@owner'] } },
  _t: { reqMail, resMail, dailyMail, expiringMail, signedMail } };

  window.CtMailLib = module.exports; })({}, function (n) { return M[n]; });
})();
