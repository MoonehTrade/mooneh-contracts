/*
 * مونة · العقود — طبقة البيانات
 * تسجيل الدخول بحساب Microsoft، والبيانات على قوائم SharePoint (موقع MoonehContracts) عبر Microsoft Graph.
 * لا تعدّل هذا الملف؛ الإعدادات في config.js وفي شاشة الإعدادات.
 */
(function () {
  'use strict';
  const CFG = window.CT_CONFIG || {};
  const TEST = window.CT_TEST || null;
  const GRAPH = 'https://graph.microsoft.com/v1.0';
  const SCOPES = ['User.Read', 'Sites.ReadWrite.All'];
  const SETUP_SCOPES = ['User.Read', 'Sites.Manage.All'];

  const ROLES = { sales: 'المبيعات', gm: 'المدير العام', delegate: 'المفوّض', finance: 'المالية', ops: 'العمليات', admin: 'مسؤول النظام' };
  const STATUS = { draft: 'مسودة', pending: 'بانتظار الموافقة', approved: 'معتمد', rejected: 'مرفوض', sent: 'عند العميل', accepted: 'وافق العميل', declined: 'رفض العميل', superseded: 'نسخة قديمة', expired: 'انتهت صلاحيته' };
  const CSTATUS = { draft: 'بانتظار التوقيع', active: 'ساري', ending: 'ينتهي قريباً', ended: 'منتهي', cancelled: 'ملغي', renewed: 'جُدِّد' };

  const LISTS = {
    users: { name: 'CtUsers', cols: [['Role', 'text', 0], ['FullName', 'text', 0]] },
    settings: { name: 'CtSettings', cols: [['Value', 'text', 0]] },
    customers: { name: 'CtCustomers', cols: [['NameAr', 'text', 0], ['Contact', 'text', 0], ['Phone', 'text', 0], ['Email', 'text', 0], ['Notes', 'note', 0]] },
    quotes: { name: 'CtQuotes', cols: [
      ['Version', 'number', 1], ['CustomerId', 'number', 1], ['Customer', 'text', 0], ['QDate', 'dateTime', 0], ['ValidUntil', 'dateTime', 1],
      ['Status', 'text', 1], ['StartDate', 'dateTime', 0], ['Period', 'text', 0], ['MinBilling', 'text', 0], ['Data', 'note', 0],
      ['CreatedBy', 'text', 0], ['CreatedByName', 'text', 0], ['SubmittedAt', 'dateTime', 0], ['DecidedBy', 'text', 0], ['DecidedByName', 'text', 0],
      ['DecidedAt', 'dateTime', 0], ['DecidedAs', 'text', 0], ['DecisionNote', 'text', 0], ['SentAt', 'dateTime', 0], ['ReplyAt', 'dateTime', 0],
      ['ReplyNote', 'text', 0], ['FileUrl', 'text', 0], ['ContractId', 'number', 0]] },
    contracts: { name: 'CtContracts', cols: [
      ['CustomerId', 'number', 1], ['Customer', 'text', 0], ['QuoteId', 'number', 0], ['QuoteRef', 'text', 0], ['Start', 'dateTime', 0],
      ['End', 'dateTime', 1], ['Status', 'text', 1], ['SignedUrl', 'text', 0], ['Notes', 'note', 0], ['RenewedBy', 'number', 0], ['CreatedBy', 'text', 0],
      ['Open', 'text', 0], ['Lines', 'note', 0], ['Insurance', 'note', 0], ['Legacy', 'text', 0], ['MinBilling', 'text', 0]] },
    terms: { name: 'CtTerms', cols: [['Key', 'text', 0], ['En', 'note', 0], ['Ar', 'note', 0]] },
    lists: { name: 'CtLists', cols: [['Kind', 'text', 1]] },
    log: { name: 'CtLog', cols: [['By', 'text', 0], ['Time', 'dateTime', 1], ['RefType', 'text', 0], ['RefId', 'number', 0], ['Details', 'note', 0]] }
  };
  const SETTINGS_DEFAULTS = [
    ['المفوّض (إيميل)', ''], ['التفويض من', ''], ['التفويض إلى', ''],
    ['صلاحية العرض (يوم)', '15'], ['تنبيه انتظار الموافقة (يوم)', '1'], ['تنبيه قرب انتهاء صلاحية العرض (يوم)', '3'],
    ['تنبيه نهاية العقد (يوم)', '30'], ['التأمين: النسبة الافتراضية %', '0.3'], ['التأمين: الحد الأدنى الافتراضي', '100']
  ];

  // ===================== أدوات =====================
  const pad = n => ('0' + n).slice(-2);
  const digits = s => String(s == null ? '' : s).replace(/[٠-٩]/g, c => c.charCodeAt(0) - 0x0660).replace(/[۰-۹]/g, c => c.charCodeAt(0) - 0x06F0);
  const txt = (v, max) => String(v == null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, max || 250);
  const ms = v => v ? new Date(v).getTime() : 0;
  const iso = d => new Date(d).toISOString();
  const q = s => "'" + String(s).replace(/'/g, "''") + "'";
  const F = n => 'fields/' + n;
  const DAY = 864e5;
  function dmy(v) { if (!v) return ''; const d = new Date(v); return pad(d.getDate()) + '/' + pad(d.getMonth() + 1) + '/' + d.getFullYear(); }
  function parseDmy(s) { // 19/04/2026 → Date (منتصف النهار لتفادي فروق التوقيت)
    const m = digits(s || '').match(/(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})/);
    if (m) return new Date(+m[3], +m[2] - 1, +m[1], 12);
    const m2 = digits(s || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (m2) return new Date(+m2[1], +m2[2] - 1, +m2[3], 12);
    return null;
  }
  const normKey = s => String(s || '').toLowerCase().replace(/[^a-z0-9%]+/g, ' ').trim();
  const normName = s => String(s || '').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').replace(/\b(est|establishment|co|company|ltd|llc|مؤسسة|شركة)\b/g, ' ').replace(/\s+/g, ' ').trim();
  const lineKey = l => normKey((l.activity || '') + '|' + (l.service || '') + '|' + (l.desc || '') + '|' + (l.commodity || '') + '|' + (l.temp || '') + '|' + (l.period || '') + '|' + uomPer(l));

  // التأمين: rate = النسبة السنوية (0.003 = 0.3%)، min = الحد الأدنى بالشهر، fixed = مبلغ مقطوع بالشهر
  function insDefaults() { const s = setCache || {}; const r = Number(String(s['التأمين: النسبة الافتراضية %'] || '').replace(/[^\d.]/g, '')), m = Number(String(s['التأمين: الحد الأدنى الافتراضي'] || '').replace(/[^\d.]/g, ''));
    return { rate: isFinite(r) && r > 0 ? r / 100 : 0.003, min: isFinite(m) && String(s['التأمين: الحد الأدنى الافتراضي'] || '') !== '' ? m : 100, fixed: null }; }
  function normIns(i) {
    if (!i) return null;
    const n = v => (v === '' || v == null || !isFinite(Number(v))) ? null : Number(v);
    const o = { rate: n(i.rate), min: n(i.min), fixed: n(i.fixed) };
    const df = insDefaults(); if (o.rate == null) o.rate = df.rate; if (o.min == null) o.min = df.min;
    if (o.rate < 0 || o.rate > 0.2) throw new Error('نسبة التأمين غير منطقية. اكتبها كنسبة مئوية مثل 0.3');
    return o;
  }

  // ===================== تسجيل الدخول و Graph =====================
  let msalApp = null, account = null, user = null, siteId = null, driveId = null, setCache = null;
  const listIds = {};
  async function signIn() {
    if (TEST) { account = { username: TEST.email, name: TEST.name || TEST.email }; return account; }
    if (!window.msal) throw new Error('تعذّر تحميل مكتبة تسجيل الدخول. تأكد من الاتصال بالإنترنت.');
    msalApp = new msal.PublicClientApplication({
      auth: { clientId: CFG.clientId, authority: 'https://login.microsoftonline.com/' + CFG.tenantId, redirectUri: location.origin + location.pathname },
      cache: { cacheLocation: 'localStorage' }
    });
    await msalApp.initialize();
    const res = await msalApp.handleRedirectPromise();
    if (res && res.state && res.state !== location.search + location.hash) history.replaceState(null, '', location.pathname + res.state);
    account = res ? res.account : (msalApp.getAllAccounts()[0] || null);
    if (!account) { await msalApp.loginRedirect({ scopes: SCOPES, state: location.search + location.hash, prompt: 'select_account' }); return null; }
    return account;
  }
  async function signOut() { if (TEST) return; await msalApp.logoutRedirect({ account: account, postLogoutRedirectUri: location.origin + location.pathname }); }
  async function token(scopes) {
    if (TEST) return 'test';
    const req = { scopes: scopes || SCOPES, account: account };
    try { return (await msalApp.acquireTokenSilent(req)).accessToken; }
    catch (e) { await msalApp.acquireTokenRedirect(Object.assign({ state: location.search + location.hash }, req)); throw new Error('جارٍ تجديد تسجيل الدخول…'); }
  }
  async function graph(method, path, body, scopes, retry) {
    const t = await token(scopes);
    const r = await fetch(path.indexOf('http') === 0 ? path : GRAPH + path, {
      method: method, headers: { Authorization: 'Bearer ' + t, 'Content-Type': 'application/json', Prefer: 'HonorNonIndexedQueriesWarningMayFailRandomly' },
      body: body ? JSON.stringify(body) : undefined
    });
    if ((r.status === 429 || r.status === 503) && !retry) { await new Promise(res => setTimeout(res, 1500)); return graph(method, path, body, scopes, true); }
    if (r.status === 204) return null;
    const j = await r.json().catch(() => ({}));
    if (!r.ok) {
      const msg = (j.error && j.error.message) || ('HTTP ' + r.status);
      if (r.status === 401 || r.status === 403) throw new Error('لا توجد صلاحية على موقع العقود في SharePoint (' + msg + ')');
      if (r.status === 404) throw new Error('غير موجود في SharePoint: ' + msg);
      throw new Error('خطأ من SharePoint: ' + msg);
    }
    return j;
  }
  async function site(scopes) {
    if (siteId) return siteId;
    siteId = (await graph('GET', '/sites/' + CFG.siteHost + ':' + CFG.sitePath + '?$select=id', null, scopes)).id;
    return siteId;
  }
  async function listId(k, scopes) {
    if (listIds[k]) return listIds[k];
    const sid = await site(scopes);
    const r = await graph('GET', '/sites/' + sid + '/lists?$filter=displayName eq ' + q(LISTS[k].name) + '&$select=id,displayName', null, scopes);
    if (!r.value || !r.value.length) throw new Error('القائمة ' + LISTS[k].name + ' غير موجودة. افتح صفحة الإعداد (?s=setup) أولاً.');
    return (listIds[k] = r.value[0].id);
  }
  const mapItem = it => { const f = Object.assign({}, it.fields || {}); f.id = Number(it.id); return f; };
  async function items(k, filter) {
    const lid = await listId(k);
    let url = GRAPH + '/sites/' + siteId + '/lists/' + lid + '/items?$expand=fields&$top=999' + (filter ? '&$filter=' + encodeURIComponent(filter) : '');
    const out = [];
    while (url) { const r = await graph('GET', url); (r.value || []).forEach(it => out.push(mapItem(it))); url = r['@odata.nextLink'] || null; }
    return out;
  }
  async function item(k, id) {
    const lid = await listId(k);
    try { return mapItem(await graph('GET', '/sites/' + siteId + '/lists/' + lid + '/items/' + Number(id) + '?$expand=fields')); }
    catch (e) { if (/غير موجود/.test(e.message)) return null; throw e; }
  }
  async function create(k, fields) { const lid = await listId(k); return mapItem(await graph('POST', '/sites/' + siteId + '/lists/' + lid + '/items', { fields: fields })); }
  async function update(k, id, fields) { const lid = await listId(k); return graph('PATCH', '/sites/' + siteId + '/lists/' + lid + '/items/' + Number(id) + '/fields', fields); }
  async function remove(k, id) { const lid = await listId(k); return graph('DELETE', '/sites/' + siteId + '/lists/' + lid + '/items/' + Number(id)); }

  // ---------- الملفات (مكتبة المستندات الافتراضية بالموقع) ----------
  async function drive() {
    if (driveId) return driveId;
    await site();
    driveId = (await graph('GET', '/sites/' + siteId + '/drive?$select=id')).id;
    return driveId;
  }
  const safeName = s => {
    let v = String(s || 'ملف').normalize('NFKC').replace(/[\\/:*?"<>|#%&{}~]+/g, ' ').replace(/\s+/g, ' ').trim() || 'ملف';
    if (v.length > 100) { const ext = (v.match(/\.[A-Za-z0-9]{1,5}$/) || [''])[0]; v = v.slice(0, 100 - ext.length).trim() + ext; }
    return v;
  };
  async function uploadFile(folder, file, name) {
    const did = await drive(); const t = await token();
    const path = ['العقود والعروض'].concat(folder).map(safeName).map(encodeURIComponent).join('/') + '/' + encodeURIComponent(safeName(name || file.name));
    const base = GRAPH + '/drives/' + did + '/root:/' + path;
    let res;
    if (file.size <= 4 * 1024 * 1024) {
      const r = await fetch(base + ':/content?@microsoft.graph.conflictBehavior=rename', { method: 'PUT', headers: { Authorization: 'Bearer ' + t, 'Content-Type': file.type || 'application/octet-stream' }, body: file });
      res = await r.json().catch(() => ({})); if (!r.ok) throw new Error('تعذّر رفع الملف: ' + ((res.error && res.error.message) || r.status));
    } else {
      const s = await graph('POST', '/drives/' + did + '/root:/' + path + ':/createUploadSession', { item: { '@microsoft.graph.conflictBehavior': 'rename' } });
      const CH = 5 * 1024 * 1024 + 0;
      for (let i = 0; i < file.size; i += CH) {
        const part = file.slice(i, Math.min(i + CH, file.size));
        const r = await fetch(s.uploadUrl, { method: 'PUT', headers: { 'Content-Range': 'bytes ' + i + '-' + (i + part.size - 1) + '/' + file.size }, body: part });
        if (!r.ok && r.status !== 202) throw new Error('تعذّر رفع الملف (' + r.status + ')');
        if (r.status === 200 || r.status === 201) res = await r.json();
      }
    }
    return { name: res.name, url: res.webUrl, id: res.id, size: res.size };
  }
  async function listFiles(folder) {
    const did = await drive();
    const path = ['العقود والعروض'].concat(folder).map(safeName).map(encodeURIComponent).join('/');
    try {
      const r = await graph('GET', '/drives/' + did + '/root:/' + path + ':/children?$select=name,webUrl,size,lastModifiedDateTime,file,folder&$top=200');
      return (r.value || []).filter(x => x.file).map(x => ({ name: x.name, url: x.webUrl, size: x.size, time: x.lastModifiedDateTime }));
    } catch (e) { if (/غير موجود/.test(e.message)) return []; throw e; }
  }

  // ===================== المستخدم والصلاحيات =====================
  async function loadUser() {
    const email = String(account.username || '').toLowerCase();
    const me = (await items('users')).filter(r => String(r.Title || '').trim().toLowerCase() === email)[0];
    user = { email: email, name: (me && me.FullName) || account.name || email, role: me ? String(me.Role || '').trim() : '' };
    return user;
  }
  function need(roles) {
    if (!user || !user.role) throw new Error('حسابك غير مضاف لصلاحيات نظام العقود.');
    if (user.role === 'admin' || roles.indexOf(user.role) >= 0) return;
    throw new Error('ليس لديك صلاحية على هذه العملية.');
  }
  const can = {
    write: () => ['admin', 'sales', 'delegate'].indexOf(user.role) >= 0,
    settings: () => user.role === 'admin'
  };
  async function settings(force) {
    if (setCache && !force) return setCache;
    const out = {}; SETTINGS_DEFAULTS.forEach(kv => out[kv[0]] = kv[1]);
    (await items('settings')).forEach(r => out[String(r.Title || '').trim()] = r.Value == null ? '' : String(r.Value));
    return (setCache = out);
  }
  async function delegation() {
    const s = await settings();
    const email = String(s['المفوّض (إيميل)'] || '').trim().toLowerCase();
    const from = parseDmy(s['التفويض من']), to = parseDmy(s['التفويض إلى']);
    const now = Date.now();
    const active = !!(email && from && to && now >= from.getTime() - 12 * 36e5 && now <= to.getTime() + 12 * 36e5);
    return { email: email, from: from, to: to, active: active };
  }
  async function canApprove(qt) {
    if (!user || qt.Status !== 'pending') return { ok: false };
    if (user.role === 'gm') return { ok: true, as: 'gm' };
    if (user.role === 'delegate') {
      const d = await delegation();
      if (!d.active || d.email !== user.email) return { ok: false, why: 'التفويض غير فعّال حالياً' };
      if (String(qt.CreatedBy || '').toLowerCase() === user.email) return { ok: false, why: 'لا يمكنك الموافقة على عرض رفعته بنفسك؛ يُحال إلى المدير العام' };
      return { ok: true, as: 'delegate' };
    }
    return { ok: false };
  }
  async function log(action, refType, refId, details) {
    try { await create('log', { Title: txt(action, 200), By: user ? user.name + ' <' + user.email + '>' : '', Time: iso(Date.now()), RefType: refType || '', RefId: refId || 0, Details: details || '' }); } catch (e) { /* السجل ما بيوقّف العملية */ }
  }

  // ===================== الإيميلات الفورية (من الإيميل العام، Send As) =====================
  const MAIL_LABEL = { req: 'طلب موافقة', res: 'نتيجة الموافقة', signed: 'عقد انرفع موقّع' };
  async function mailToken() {
    if (TEST) return 'test';
    return (await msalApp.acquireTokenSilent({ scopes: ['Mail.Send.Shared'], account: account })).accessToken; // بدون تحويل صفحة
  }
  async function mailNow(kind, id) {
    try {
      const L = window.CtMailLib; if (!L) return;
      const s = await settings(true), from = String(s['إيميل · بينبعت من'] || '').trim(); if (!from) return;
      let cfg = null; try { cfg = JSON.parse(s['إيميل · ' + MAIL_LABEL[kind]] || 'null'); } catch (e) {}
      cfg = Object.assign({}, L.DEFAULTS[kind], cfg || {}); if (!cfg.on) return;
      let mail = null, q = null, key = '';
      if (kind === 'req') { const o = (await pendingApprovals()).filter(x => x.quote.id === Number(id))[0]; if (!o) return; q = o.quote; mail = L._t.reqMail(o); key = 'req:' + q.id + ':' + q.Version; }
      else if (kind === 'res') { q = decorate(await item('quotes', id)); mail = L._t.resMail(q); key = 'res:' + q.id + ':' + q.Version; }
      else if (kind === 'signed') { const c = cDecorate(await item('contracts', id)); mail = L._t.signedMail(c); key = 'signed:' + c.id; }
      if (!mail) return;
      const to = Array.from(new Set(L.resolve(cfg.to, { users: await items('users'), dlg: await delegation() }, q).map(x => String(x).trim().toLowerCase()).filter(x => /@/.test(x))));
      if (!to.length) return;
      const r = await fetch(GRAPH + '/users/' + encodeURIComponent(from) + '/sendMail', { method: 'POST', headers: { Authorization: 'Bearer ' + await mailToken(), 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: Object.assign({ subject: mail.subject, body: { contentType: 'HTML', content: mail.html }, toRecipients: to.map(a => ({ emailAddress: { address: a } })) }, L.LOGO_ATT && mail.html.indexOf('cid:mooneh-logo') >= 0 ? { attachments: [L.LOGO_ATT] } : {}), saveToSentItems: true }) });
      if (!r.ok) throw new Error('sendMail ' + r.status);
      await log('إيميل: ' + key, 'mail', Number(id) || 0, to.join(', '));
    } catch (e) { try { console.warn('لم يُرسل الإيميل الفوري، وسيرسله المرسل خلال ربع ساعة:', e && e.message); } catch (x) {} }
  }

  // ===================== الشروط والأحكام =====================
  const TERM_RULES = [
    { re: /seven and a half|7:30/i, en: () => 'Mooneh works from 7:30 AM to 4:30 PM. Any work outside these hours is charged as additional work at the specified rate. Work of less than one hour is counted as a full hour.',
      ar: () => 'تعمل مونة من الساعة 7:30 صباحاً حتى 4:30 مساءً، وأي عمل خارج هذه الفترة يُحتسب عملاً إضافياً حسب السعر المحدد، وأي عمل أقل من ساعة يُحتسب ساعة كاملة.' },
    { re: /\bVAS\b/i, en: () => 'If additional services (VAS) are required, additional charges apply, subject to the client\'s approval.', ar: () => 'في حال طلب خدمات إضافية (VAS) تُضاف رسوم إضافية بعد الحصول على موافقة العميل.' },
    { re: /overtime charges.*invoice/i, en: () => 'Overtime charges are included in the invoice at the end of the month.', ar: () => 'تُضاف رسوم العمل الإضافي إلى فاتورة نهاية الشهر.' },
    { re: /beginning of each month.*invoice/i, en: m => 'At the beginning of each month, the first party issues an invoice to the second party based on the specified prices. The second party pays it within (' + (m.d || 30) + ') days of receiving and checking it.',
      ar: m => 'في بداية كل شهر يُصدر الطرف الأول فاتورة للطرف الثاني حسب الأسعار المحددة، على أن يسددها الطرف الثاني خلال (' + (m.d || 30) + ') يوماً من استلامها وتدقيقها.', grab: t => ({ d: (t.match(/\((\d+)\)\s*days/i) || [])[1] }) },
    { re: /withhold the stock/i, en: () => 'Mooneh reserves the right to withhold the stock until all due payments are settled.', ar: () => 'تحتفظ مونة بحق حجز البضاعة لحين تسديد جميع المستحقات.' },
    { re: /late payment/i, en: m => 'In the event of late payment, Mooneh reserves the right to charge a monthly late fine of ' + (m.p || 4) + '% of the debit balance.',
      ar: m => 'في حال التأخر بالسداد، تحتفظ مونة بحق احتساب غرامة تأخير شهرية بنسبة ' + (m.p || 4) + '% من الرصيد المدين.', grab: t => ({ p: (t.match(/(\d+(?:\.\d+)?)\s*%/) || [])[1] }) },
    { re: /do not include insurance/i, en: () => 'The prices listed above do not include insurance.', ar: () => 'الأسعار المذكورة أعلاه لا تشمل التأمين.' }
  ];
  async function translateTerms(raw) {
    const custom = {}; (await items('terms')).forEach(t => custom[String(t.Key || '')] = t);
    return raw.map(t => {
      const k = normKey(t);
      if (custom[k]) return { raw: t, en: custom[k].En || t, ar: custom[k].Ar || '', known: true };
      const r = TERM_RULES.filter(x => x.re.test(t))[0];
      if (r) { const m = r.grab ? r.grab(t) : {}; return { raw: t, en: r.en(m), ar: r.ar(m), known: true }; }
      return { raw: t, en: t, ar: '', known: false };
    });
  }
  async function learnTerms(terms) {
    if (!can.write()) return;
    const have = {}; (await items('terms')).forEach(t => have[String(t.Key || '')] = t);
    for (const t of terms) {
      if (!t.raw || !t.ar || t.known) continue;
      const k = normKey(t.raw);
      if (have[k]) await update('terms', have[k].id, { En: t.en, Ar: t.ar });
      else await create('terms', { Title: txt(t.en, 250), Key: k, En: t.en, Ar: t.ar });
    }
  }

  // ===================== العملاء =====================
  async function customers() { return (await items('customers')).sort((a, b) => String(a.Title).localeCompare(String(b.Title))); }
  async function matchCustomer(name) {
    const n = normName(name); if (!n) return null;
    return (await customers()).filter(c => normName(c.Title) === n || (c.NameAr && normName(c.NameAr) === n))[0] || null;
  }
  async function saveCustomer(d) {
    need(['sales', 'delegate']);
    const f = { Title: txt(d.Title, 200), NameAr: txt(d.NameAr, 200), Contact: txt(d.Contact, 120), Phone: txt(d.Phone, 60), Email: txt(d.Email, 120), Notes: String(d.Notes || '').slice(0, 4000) };
    if (!f.Title) throw new Error('اسم العميل مطلوب.');
    if (d.id) { await update('customers', d.id, f); await log('تعديل بيانات عميل', 'customer', d.id, f.Title); return Object.assign({ id: d.id }, f); }
    const dup = await matchCustomer(f.Title); if (dup) throw new Error('العميل موجود: ' + dup.Title);
    const c = await create('customers', f); await log('إضافة عميل', 'customer', c.id, f.Title); return c;
  }
  async function getCustomer(id) {
    const c = await item('customers', id); if (!c) throw new Error('العميل غير موجود.');
    const qs = (await items('quotes', F('CustomerId') + ' eq ' + Number(id))).map(decorate);
    const cs = (await items('contracts', F('CustomerId') + ' eq ' + Number(id))).map(cDecorate);
    const files = await listFiles([c.Title]).catch(() => []);
    return { customer: c, quotes: latestOnly(qs), contracts: cs, files: files };
  }

  // ===================== عروض الأسعار =====================
  // فصل الوحدة عن فترة الفوترة: "Pallet / Month" → uom: Pallet · per: Month
  const PER_WORDS = { day: 'Day', daily: 'Day', days: 'Day', week: 'Week', weekly: 'Week', weeks: 'Week', month: 'Month', monthly: 'Month', months: 'Month', year: 'Year', yearly: 'Year', annual: 'Year', years: 'Year' };
  function splitUom(l) {
    if (!l || l.per || !l.uom) return l;
    const m = String(l.uom).match(/^(.*?)\s*\/\s*([A-Za-z]+)\s*$/); if (!m) return l;
    const p = PER_WORDS[m[2].toLowerCase()]; if (!p || !m[1].trim()) return l;
    l.uom = m[1].trim(); l.per = p; return l;
  }
  const uomPer = l => (l.uom || '') + (l.per ? (l.uom ? ' / ' : '') + l.per : '');
  function decorate(x) {
    try { x.data = JSON.parse(x.Data || '{}'); } catch (e) { x.data = {}; }
    (x.data.lines || []).forEach(splitUom);
    x.st = x.Status;
    if ((x.Status === 'approved' || x.Status === 'sent') && x.ValidUntil && ms(x.ValidUntil) < Date.now() - DAY / 2) x.st = 'expired';
    x.stLabel = STATUS[x.st] || x.st;
    return x;
  }
  function latestOnly(list) {
    const by = {}; list.forEach(x => { const k = x.Title; if (!by[k] || Number(x.Version) > Number(by[k].Version)) by[k] = x; });
    return Object.values(by).sort((a, b) => ms(b.QDate || b.Created) - ms(a.QDate || a.Created) || Number(b.Title) - Number(a.Title));
  }
  async function listQuotes() { return latestOnly((await items('quotes')).map(decorate)); }

  function compare(lines, prev) {
    if (!prev) return { changed: 0, added: 0, removed: [] };
    const pm = {}; (prev.data.lines || []).forEach(l => (pm[lineKey(l)] = pm[lineKey(l)] || []).push(l));
    let changed = 0, added = 0;
    lines.forEach(l => {
      const c = pm[lineKey(l)];
      if (c && c.length) { const p = c.shift(); if (Number(p.rate) !== Number(l.rate)) { l.old = p.rate; changed++; } else delete l.old; delete l.isNew; }
      else { l.isNew = true; added++; delete l.old; }
    });
    const removed = []; Object.values(pm).forEach(a => a.forEach(l => removed.push(l)));
    return { changed: changed, added: added, removed: removed };
  }
  async function versionsOf(ref) { return (await items('quotes', 'fields/Title eq ' + q(ref))).map(decorate).sort((a, b) => Number(a.Version) - Number(b.Version)); }
  function prevFor(vs, ver) {
    const earlier = vs.filter(v => Number(v.Version) < Number(ver) && v.Status !== 'draft');
    const appr = earlier.filter(v => ['approved', 'sent', 'accepted', 'declined', 'superseded'].indexOf(v.Status) >= 0);
    return (appr.length ? appr : earlier).slice(-1)[0] || null;
  }

  // يحضّر بيانات المراجعة من نتيجة قراءة الملف
  async function prepareUpload(parsed) {
    need(['sales', 'delegate']);
    const s = await settings();
    const ref = txt(parsed.header.ref, 40);
    const vs = ref ? await versionsOf(ref) : [];
    const last = vs[vs.length - 1];
    const replaceId = last && last.Status === 'draft' ? last.id : 0; // مسودة لم تُرسل: يحل الرفع الجديد محلها
    const version = replaceId ? Number(last.Version) : (vs.length ? Math.max.apply(null, vs.map(v => Number(v.Version) || 1)) + 1 : 1);
    const prev = prevFor(vs, version);
    const cust = await matchCustomer(parsed.header.customer);
    const qd = parseDmy(parsed.header.date) || new Date();
    const vd = Number(digits(parsed.header.validity).match(/\d+/) || [s['صلاحية العرض (يوم)'] || 15]);
    const lines = parsed.lines.map(l => splitUom(Object.assign({}, l)));
    const cmp = compare(lines, prev);
    const terms = await translateTerms(parsed.terms);
    const open = vs.filter(v => v.id !== replaceId && ['draft', 'pending'].indexOf(v.Status) >= 0);
    return {
      ref: ref, version: version, replaceId: replaceId, customer: parsed.header.customer, customerId: cust ? cust.id : 0, customerMatched: !!cust, customerName: cust ? cust.Title : '',
      qdate: dmy(qd), validDays: vd || 15, start: parsed.header.start || '', period: (new Set(lines.map(l => l.period).filter(Boolean)).size === 1 ? lines.map(l => l.period).filter(Boolean)[0] : ''),
      minBilling: (lines.map(l => l.minBilling).filter(Boolean)[0]) || '', template: parsed.template, lines: lines, insurance: parsed.insurance ? { rate: parsed.insurance.rate != null ? parsed.insurance.rate : insDefaults().rate, min: insDefaults().min, fixed: null, fromFile: true } : null,
      terms: terms, fixes: parsed.fixes || [], warnings: parsed.warnings || [],
      prev: prev ? { id: prev.id, version: prev.Version, status: prev.stLabel, date: dmy(prev.DecidedAt || prev.QDate) } : null, cmp: { changed: cmp.changed, added: cmp.added, removed: cmp.removed },
      openVersion: open.length ? { id: open[0].id, version: open[0].Version, status: open[0].stLabel } : null
    };
  }

  // حفظ العرض (جديد أو تعديل مسودة)؛ submit=true يرسله للموافقة
  async function saveQuote(d, file, submit) {
    need(['sales', 'delegate']);
    if (!d.ref) throw new Error('رقم العرض مطلوب.');
    if (!d.lines || !d.lines.length) throw new Error('لا يوجد أي سطر سعر.');
    d.lines.forEach((l, i) => { if (l.rate === '' || l.rate == null || !isFinite(Number(l.rate))) throw new Error('السطر ' + (i + 1) + ' بدون سعر صحيح.'); l.rate = Number(l.rate); });
    if (submit && d.terms.some(t => !String(t.ar || '').trim())) throw new Error('يوجد شرط دون ترجمة عربية. عبّئ الترجمة قبل الإرسال.');
    let custId = Number(d.customerId) || 0, custName = txt(d.customerName || d.customer, 200);
    if (!custId) {
      const m = await matchCustomer(custName);
      if (m) { custId = m.id; custName = m.Title; }
      else { const c = await create('customers', { Title: custName }); custId = c.id; await log('إضافة عميل من عرض سعر', 'customer', c.id, custName); }
    }
    const qd = parseDmy(d.qdate) || new Date(); const vd = Number(d.validDays) || 15;
    const data = { template: d.template, lines: d.lines.map(l => { const o = Object.assign({}, l); delete o.old; delete o.isNew; return o; }), insurance: normIns(d.insurance), terms: d.terms.map(t => ({ raw: t.raw || '', en: t.en, ar: t.ar, known: !!t.known })), fixes: d.fixes || [] };
    const f = {
      Title: txt(d.ref, 40), Version: Number(d.version) || 1, CustomerId: custId, Customer: custName, QDate: iso(qd), ValidUntil: iso(qd.getTime() + vd * DAY),
      StartDate: parseDmy(d.start) ? iso(parseDmy(d.start)) : null, Period: txt(d.period, 80), MinBilling: txt(d.minBilling, 120), Data: JSON.stringify(data)
    };
    let id = Number(d.id) || 0;
    if (id) {
      const cur = await item('quotes', id);
      if (!cur || ['draft', 'rejected'].indexOf(cur.Status) < 0) throw new Error('العرض ليس مسودة، ولا يمكن تعديله.');
      if (cur.Status === 'rejected') { f.Version = Number(cur.Version) + 1; id = 0; } // يُعدَّل العرض المرفوض كنسخة جديدة
    }
    if (!id) {
      const vs = await versionsOf(f.Title);
      if (vs.some(v => Number(v.Version) === f.Version)) f.Version = Math.max.apply(null, vs.map(v => Number(v.Version))) + 1;
      Object.assign(f, { Status: 'draft', CreatedBy: user.email, CreatedByName: user.name });
      if (d.fileUrl) f.FileUrl = d.fileUrl;
      const c = await create('quotes', f); id = c.id;
      await log('رفع عرض سعر ' + f.Title + ' نسخة ' + f.Version, 'quote', id, custName);
    } else { await update('quotes', id, f); await log((file ? 'إعادة رفع' : 'تعديل') + ' مسودة عرض ' + f.Title + ' نسخة ' + f.Version, 'quote', id, ''); }
    if (file) {
      try { const up = await uploadFile([custName, 'عروض الأسعار'], file, f.Title + ' v' + f.Version + ' - ' + (file.name || 'quote.pdf')); await update('quotes', id, { FileUrl: up.url }); }
      catch (e) { await log('تعذّر رفع ملف العرض', 'quote', id, e.message); }
    }
    await learnTerms(d.terms || []);
    if (submit) await submitQuote(id);
    return id;
  }
  async function submitQuote(id) {
    need(['sales', 'delegate']);
    const x = await item('quotes', id); if (!x) throw new Error('العرض غير موجود.');
    if (x.Status !== 'draft') throw new Error('العرض ليس مسودة.');
    const dd = JSON.parse(x.Data || '{}');
    if ((dd.terms || []).some(t => !String(t.ar || '').trim())) throw new Error('يوجد شرط دون ترجمة عربية. عبّئ الترجمة قبل الإرسال.');
    await update('quotes', id, { Status: 'pending', SubmittedAt: iso(Date.now()) });
    await log('إرسال عرض ' + x.Title + ' نسخة ' + x.Version + ' للموافقة', 'quote', id, '');
    mailNow('req', id);
  }
  async function getQuote(id) {
    const x = await item('quotes', id); if (!x) throw new Error('العرض غير موجود.');
    decorate(x);
    const vs = await versionsOf(x.Title);
    const prev = prevFor(vs, x.Version);
    const cmp = compare(x.data.lines || [], prev);
    const ap = await canApprove(x);
    const lg = (await items('log', F('RefId') + ' eq ' + Number(id))).filter(l => l.RefType === 'quote').sort((a, b) => ms(a.Time) - ms(b.Time));
    const w = can.write();
    return {
      quote: x, versions: vs.map(v => ({ id: v.id, version: v.Version, status: v.stLabel, st: v.st, date: dmy(v.Created || v.QDate) })),
      prev: prev ? { id: prev.id, version: prev.Version, status: prev.stLabel } : null, cmp: cmp, log: lg,
      actions: {
        edit: w && ['draft', 'rejected'].indexOf(x.Status) >= 0, submit: w && x.Status === 'draft', approve: ap.ok, approveAs: ap.as || '', approveWhy: ap.why || '',
        send: w && x.Status === 'approved' && x.st !== 'expired', reply: w && (x.Status === 'sent' || x.Status === 'approved'),
        contract: w && x.Status === 'accepted' && !x.ContractId, newVersion: w
      }
    };
  }
  async function updateDraft(id, d) { // تعديل مسودة من شاشة العرض
    const x = await item('quotes', id); decorate(x);
    return saveQuote(Object.assign({ id: id, ref: x.Title, version: x.Version, customerId: x.CustomerId, customerName: x.Customer }, d), null, false);
  }
  async function decide(id, approve, note) {
    const x = decorate(await item('quotes', id));
    const ap = await canApprove(x);
    if (!ap.ok) throw new Error(ap.why || 'ليست لديك صلاحية الموافقة على هذا العرض.');
    if (!approve && !txt(note)) throw new Error('اكتب سبب الرفض.');
    await update('quotes', id, { Status: approve ? 'approved' : 'rejected', DecidedBy: user.email, DecidedByName: user.name, DecidedAt: iso(Date.now()), DecidedAs: ap.as, DecisionNote: txt(note, 500) });
    if (approve) { // تصبح النسخ المعتمدة الأقدم قديمة
      for (const v of await versionsOf(x.Title)) if (v.id !== x.id && Number(v.Version) < Number(x.Version) && ['approved', 'sent', 'pending', 'draft'].indexOf(v.Status) >= 0) await update('quotes', v.id, { Status: 'superseded' });
    }
    await log((approve ? 'موافقة على' : 'رفض') + ' عرض ' + x.Title + ' نسخة ' + x.Version + (ap.as === 'delegate' ? ' (بالتفويض)' : ''), 'quote', id, txt(note, 500));
    mailNow('res', id);
  }
  async function markSent(id) {
    need(['sales', 'delegate']);
    const x = await item('quotes', id); if (x.Status !== 'approved') throw new Error('يجب أن يكون العرض معتمداً.');
    await update('quotes', id, { Status: 'sent', SentAt: iso(Date.now()) }); await log('إرسال عرض ' + x.Title + ' للعميل', 'quote', id, '');
  }
  async function clientReply(id, accepted, note) {
    need(['sales', 'delegate']);
    const x = await item('quotes', id); if (['approved', 'sent'].indexOf(x.Status) < 0) throw new Error('العرض ليس لدى العميل.');
    await update('quotes', id, { Status: accepted ? 'accepted' : 'declined', ReplyAt: iso(Date.now()), ReplyNote: txt(note, 500), SentAt: x.SentAt || iso(Date.now()) });
    await log((accepted ? 'العميل وافق على' : 'العميل رفض') + ' عرض ' + x.Title, 'quote', id, txt(note, 500));
  }
  async function pendingApprovals() {
    const list = (await items('quotes', F('Status') + " eq 'pending'")).map(decorate);
    const out = [];
    for (const x of list) {
      const vs = await versionsOf(x.Title); const prev = prevFor(vs, x.Version); const cmp = compare(x.data.lines || [], prev);
      const ap = await canApprove(x);
      out.push({ quote: x, prev: prev ? { version: prev.Version } : null, cmp: cmp, can: ap.ok, why: ap.why || '' });
    }
    return out.sort((a, b) => ms(a.quote.SubmittedAt) - ms(b.quote.SubmittedAt));
  }

  // ===================== العقود =====================
  function cDecorate(c) {
    const s = setCache || {}; const days = Number(s['تنبيه نهاية العقد (يوم)'] || 30);
    c.st = c.Status; c.open = c.Open === 'Y' && c.Status !== 'ended' && c.Status !== 'cancelled';
    try { c.lines = JSON.parse(c.Lines || 'null'); } catch (e) { c.lines = null; }
    (c.lines || []).forEach(splitUom);
    try { c.insurance = JSON.parse(c.Insurance || 'null'); } catch (e) { c.insurance = null; }
    if ((c.Status === 'active' || c.Status === 'draft') && !c.open && c.End) { const left = (ms(c.End) - Date.now()) / DAY; c.daysLeft = Math.ceil(left); c.totalDays = Math.max(1, Math.round((ms(c.End) - ms(c.Start)) / DAY));
      if (c.Status === 'active') { if (left < -0.5) c.st = 'ended'; else if (left <= days) c.st = 'ending'; } }
    if (c.Status === 'ended' && c.End) c.daysLeft = Math.ceil((ms(c.End) - Date.now()) / DAY);
    // الحالة اللي بتختارها هي الأساس: «بانتظار التوقيع» = غير موقّع، وغيرها موقّع (حتى لو النسخة لسا ما انرفعت)
    c.signed = !!c.SignedUrl || c.Status !== 'draft'; c.noFile = c.signed && !c.SignedUrl;
    c.sig = c.signed ? 'موقّع' : 'بانتظار التوقيع';
    // جزء السريان
    if (c.Status === 'cancelled') c.val = 'cancelled'; else if (c.Status === 'ended' || c.st === 'ended') c.val = 'ended'; else if (c.open) c.val = 'open'; else if (c.st === 'ending' || (c.daysLeft != null && c.daysLeft <= days && c.daysLeft >= 0)) c.val = 'ending'; else c.val = 'active';
    c.valLabel = { active: 'ساري', ending: 'قريب الانتهاء', open: 'مفتوح', ended: 'منتهي', cancelled: 'ملغي' }[c.val];
    if (c.lines) c.lines.forEach(l => lineState(l, c));
    c.stLabel = CSTATUS[c.st] || c.st; return c;
  }
  async function listContracts() { await settings(); const cs = (await items('contracts')).map(cDecorate).sort((a, b) => String(b.Title).localeCompare(String(a.Title))); cs.forEach(c => { c.ren = renewalOf(c, cs); }); return cs; }
  async function nextContractNo(year) {
    const pre = 'C-' + year + '-';
    const n = (await items('contracts')).map(c => String(c.Title || '')).filter(t => t.indexOf(pre) === 0).map(t => Number(t.slice(pre.length)) || 0);
    return pre + ('00' + ((n.length ? Math.max.apply(null, n) : 0) + 1)).slice(-3);
  }
  function lineDate(v) { const d = parseDmy(v); return d ? dmy(d) : ''; }
  // حالة السطر حسب تاريخه: active / upcoming / ended
  function lineState(l, c) {
    const now = Date.now(), f = parseDmy(l.from), t = parseDmy(l.to);
    l.added = !!(f && c && c.Start && f.getTime() > ms(c.Start) + DAY / 2);
    if (f && f.getTime() > now + DAY / 2) l.state = 'upcoming'; else if (t && t.getTime() < now - DAY / 2) l.state = 'ended'; else l.state = 'active';
    return l;
  }
  function quoteLinesForContract(q) {
    try { const d = JSON.parse(q.Data || '{}'); return (d.lines || []).map(l => ({ service: l.service, desc: [l.commodity, l.desc].filter(Boolean).join(' · '), temp: l.temp || '', loc: l.area || '', uom: l.uom, per: l.per || '', rate: l.rate, from: '', to: '' })).map(splitUom); } catch (e) { return []; }
  }
  function cleanLines(lines) {
    return (lines || []).map(l => splitUom(Object.assign({}, l))).map(l => ({ service: txt(l.service, 120), desc: txt(l.desc, 300), temp: txt(l.temp, 60), loc: txt(l.loc, 80), uom: txt(l.uom, 60), per: txt(l.per, 30), from: lineDate(l.from), to: lineDate(l.to), rate: l.rate === '' || l.rate == null ? null : Number(String(l.rate).replace(/[^\d.]/g, '')) }))
      .filter(l => l.service || l.rate != null);
  }
  async function createContract(d) {
    need(['sales', 'delegate']);
    const s = parseDmy(d.start), open = !!d.open, e = open ? null : parseDmy(d.end);
    if (!s) throw new Error('تاريخ البداية مطلوب.');
    if (!open && !e) throw new Error('ضع تاريخ النهاية، أو حدّد «مفتوح».');
    if (e && e <= s) throw new Error('يجب أن يكون تاريخ النهاية بعد البداية.');
    let qt = null; if (d.quoteId) { qt = await item('quotes', d.quoteId); if (!qt || qt.Status !== 'accepted') throw new Error('يجب أن يكون العميل قد وافق على العرض.'); }
    let custId = qt ? qt.CustomerId : Number(d.customerId) || 0, cust = null;
    if (custId) cust = await item('customers', custId);
    if (!cust && d.customerName) {
      cust = await matchCustomer(d.customerName);
      if (!cust) { cust = await create('customers', { Title: txt(d.customerName, 200) }); await log('إضافة عميل من عقد قديم', 'customer', cust.id, cust.Title); }
    }
    if (!cust) throw new Error('اختر العميل أو اكتب اسمه.');
    const status = d.status || 'draft';
    if (!CSTATUS[status] || status === 'ending' || status === 'renewed') throw new Error('حالة العقد غير صحيحة.');
    const lines = d.legacy ? cleanLines(d.lines) : null;
    if (lines) lines.forEach((l, k) => { if (l.from && l.to && parseDmy(l.to) < parseDmy(l.from)) throw new Error('السطر ' + (k + 1) + ': تاريخ النهاية قبل البداية.'); });
    if (d.legacy) { if (!lines.length) throw new Error('أضف خدمة وسعراً واحداً على الأقل.'); lines.forEach((l, k) => { if (l.rate == null || !isFinite(l.rate)) throw new Error('السطر ' + (k + 1) + ' بدون سعر صحيح.'); }); }
    const no = await nextContractNo(s.getFullYear());
    const f = { Title: no, CustomerId: cust.id, Customer: cust.Title, QuoteId: qt ? qt.id : 0, QuoteRef: qt ? qt.Title + ' v' + qt.Version : txt(d.quoteRef, 40), Start: iso(s), End: e ? iso(e) : null,
      Status: status, Notes: String(d.notes || '').slice(0, 4000), CreatedBy: user.email, Open: open ? 'Y' : '' };
    f.MinBilling = txt(d.minBilling, 160);
    if (d.legacy) { f.Legacy = 'Y'; f.Lines = JSON.stringify(lines); f.Insurance = d.insurance ? JSON.stringify(normIns(d.insurance)) : ''; }
    const c = await create('contracts', f);
    if (qt) await update('quotes', qt.id, { ContractId: c.id });
    if (d.renews) { await update('contracts', d.renews, { RenewedBy: c.id }); }
    await log((d.legacy ? 'إضافة عقد قديم ' : 'إنشاء عقد ') + no + ' (' + CSTATUS[status] + ')', 'contract', c.id, cust.Title);
    return c.id;
  }
  async function getContract(id) {
    await settings();
    const c = await item('contracts', id); if (!c) throw new Error('العقد غير موجود.'); cDecorate(c);
    const qt = c.QuoteId ? decorate(await item('quotes', c.QuoteId)) : null;
    const files = await listFiles([c.Customer, 'العقود', c.Title]).catch(() => []);
    const lg = (await items('log', F('RefId') + ' eq ' + Number(id))).filter(l => l.RefType === 'contract').sort((a, b) => ms(a.Time) - ms(b.Time));
    const renewed = c.RenewedBy ? await item('contracts', c.RenewedBy) : null;
    if (!c.MinBilling && qt && qt.MinBilling) c.MinBilling = qt.MinBilling;
    if (!c.lines && qt) { c.lines = quoteLinesForContract(qt); c.linesFromQuote = true; c.lines.forEach(l => lineState(l, c)); if (!c.insurance && qt.data.insurance) c.insurance = qt.data.insurance; }
    return { contract: c, quote: qt, files: files, log: lg, renewed: renewed ? { id: renewed.id, no: renewed.Title } : null, canEdit: can.write() };
  }
  async function updateContract(id, d) {
    need(['sales', 'delegate']);
    const f = {}; if (d.start) { const s = parseDmy(d.start); if (!s) throw new Error('تاريخ البداية غير صحيح.'); f.Start = iso(s); }
    if (d.open === true) { f.Open = 'Y'; f.End = null; }
    else if (d.end) { const e = parseDmy(d.end); if (!e) throw new Error('تاريخ النهاية غير صحيح.'); f.End = iso(e); if (d.open === false) f.Open = ''; }
    else if (d.open === false) throw new Error('ضع تاريخ النهاية، أو حدّد «مفتوح».');
    if (d.status) { if (!CSTATUS[d.status] || d.status === 'ending' || d.status === 'renewed') throw new Error('حالة العقد غير صحيحة.'); f.Status = d.status;
      if (d.status === 'ended' && d.open !== false) { const cur = await item('contracts', id); if (cur.Open === 'Y') { f.End = iso(parseDmy(d.endedOn) || new Date()); } } }
    if (d.notes != null) f.Notes = String(d.notes).slice(0, 4000);
    if (d.lines) { const ls = cleanLines(d.lines); if (!ls.length) throw new Error('أضف خدمة وسعراً واحداً على الأقل.');
      ls.forEach((l, k) => { if (l.rate == null || !isFinite(l.rate)) throw new Error('السطر ' + (k + 1) + ' بدون سعر صحيح.'); if (l.from && l.to && parseDmy(l.to) < parseDmy(l.from)) throw new Error('السطر ' + (k + 1) + ': تاريخ النهاية قبل البداية.'); });
      const cur = await item('contracts', id); let old = []; try { old = JSON.parse(cur.Lines || '[]') || []; } catch (e) {}
      const key = l => normKey(l.service + '|' + uomPer(l) + '|' + (l.loc || '') + '|' + (l.temp || ''));
      const om = {}; old.forEach(l => om[key(l)] = l);
      for (const l of ls) { const o = om[key(l)]; if (l.to && (!o || o.to !== l.to)) await log('إنهاء سطر: ' + l.service + (l.loc ? ' · ' + l.loc : '') + ' بتاريخ ' + l.to, 'contract', id, ''); if (l.from && (!o || o.from !== l.from) && old.length) await log('إضافة سطر: ' + l.service + (l.loc ? ' · ' + l.loc : '') + ' من ' + l.from, 'contract', id, ''); }
      f.Lines = JSON.stringify(ls); }
    if (d.minBilling !== undefined) f.MinBilling = txt(d.minBilling, 160);
    if (d.insurance !== undefined) f.Insurance = d.insurance ? JSON.stringify(normIns(d.insurance)) : '';
    await update('contracts', id, f); await log('تعديل بيانات العقد', 'contract', id, JSON.stringify(d).slice(0, 300));
  }
  async function attachContract(id, file, signed, keepStatus) {
    need(['sales', 'delegate']);
    const c = await item('contracts', id);
    const up = await uploadFile([c.Customer, 'العقود', c.Title], file, (signed ? 'موقّع - ' : '') + file.name);
    if (signed && keepStatus) { await update('contracts', id, { SignedUrl: up.url }); await log('رفع نسخة العقد الموقّع', 'contract', id, up.name); }
    else if (signed) { await update('contracts', id, { Status: 'active', SignedUrl: up.url }); await log('رفع العقد الموقّع، وصار العقد ساري', 'contract', id, up.name); }
    else await log('إرفاق ملف بالعقد', 'contract', id, up.name);
    if (signed && !c.SignedUrl) mailNow('signed', id);
    return up;
  }
  async function attachCustomer(id, file) {
    need(['sales', 'delegate']);
    const c = await item('customers', id); const up = await uploadFile([c.Title, 'مرفقات'], file);
    await log('إرفاق ملف للعميل', 'customer', id, up.name); return up;
  }

  const LIST_KINDS = { services: 'الخدمات', categories: 'الأصناف', temps: 'درجات الحرارة', locations: 'مواقع التخزين', uoms: 'الوحدات', mbunits: 'وحدات الحد الأدنى للفوترة', periods: 'مدد العقود' , billing: 'فترات الفوترة'};
  async function suggestions() { // جميع الخيارات من الإعدادات، ولا توجد قيم ثابتة
    await settings();
    const out = {}; Object.keys(LIST_KINDS).forEach(k => out[k] = []);
    try { (await items('lists')).sort((a, b) => a.id - b.id).forEach(r => { const k = String(r.Kind || ''); const v = String(r.Title || '').trim(); if (out[k] && v && out[k].indexOf(v) < 0) out[k].push(v); }); } catch (e) { out.missing = true; }
    out.ins = insDefaults(); return out;
  }
  async function saveLists(lists) { // lists = { kind: [values] } — يحفظ الفرق فقط
    need([]);
    const cur = await items('lists'); let add = 0, del = 0;
    for (const k of Object.keys(LIST_KINDS)) {
      if (!lists[k]) continue;
      const want = []; lists[k].forEach(v => { v = txt(v, 200); if (v && want.indexOf(v) < 0) want.push(v); });
      const have = cur.filter(r => r.Kind === k);
      for (const r of have) if (want.indexOf(String(r.Title || '').trim()) < 0) { await remove('lists', r.id); del++; }
      const hv = have.map(r => String(r.Title || '').trim());
      for (const v of want) if (hv.indexOf(v) < 0) { await create('lists', { Title: v, Kind: k }); add++; }
    }
    await log('تعديل القوائم (+' + add + ' / −' + del + ')', 'settings', 0, ''); return { add: add, del: del };
  }

  // ===================== الرئيسية والتنبيهات =====================
  function priceChange(oldLines, newLines) {
    const k = l => normKey((l.service || '') + '|' + uomPer(l));
    const om = {}; (oldLines || []).forEach(l => { if (l.rate) om[k(l)] = Number(l.rate); });
    const ch = []; (newLines || []).forEach(l => { const o = om[k(l)]; if (o && l.rate) ch.push((Number(l.rate) - o) / o); });
    if (!ch.length) return null; return Math.round(ch.reduce((a, b) => a + b, 0) / ch.length * 1000) / 10;
  }
  function renewalOf(c, cs) { // العقد الجديد اللي جدّد c
    if (c.RenewedBy) return cs.find(x => x.id === Number(c.RenewedBy)) || null;
    if (!c.End) return null; const e = ms(c.End);
    return cs.filter(x => x.id !== c.id && Number(x.CustomerId) === Number(c.CustomerId) && x.Status !== 'cancelled' && Math.abs(ms(x.Start) - e) <= 31 * DAY && ms(x.Start) > ms(c.Start))
      .sort((a, b) => ms(a.Start) - ms(b.Start))[0] || null;
  }
  async function home() {
    const s = await settings(true);
    const [qsAll, cs, lg] = await Promise.all([items('quotes').then(a => a.map(decorate)), listContracts(), items('log').catch(() => [])]);
    const qs = latestOnly(qsAll);
    const qById = {}; qsAll.forEach(x => qById[x.id] = x);
    const linesOf = c => c.lines || (c.QuoteId && qById[c.QuoteId] ? quoteLinesForContract(qById[c.QuoteId]) : []);
    const pendDays = Number(s['تنبيه انتظار الموافقة (يوم)'] || 1), expDays = Number(s['تنبيه قرب انتهاء صلاحية العرض (يوم)'] || 3);
    const alerts = [], now = Date.now();
    qs.forEach(x => {
      if (x.Status === 'pending' && now - ms(x.SubmittedAt) >= pendDays * DAY) alerts.push({ lvl: 'amber', type: 'quote', id: x.id, text: 'عرض ' + x.Title + ' (' + x.Customer + ') بانتظار الموافقة من ' + Math.floor((now - ms(x.SubmittedAt)) / DAY) + ' يوم' });
      if ((x.Status === 'approved' || x.Status === 'sent') && x.st !== 'expired') { const left = Math.ceil((ms(x.ValidUntil) - now) / DAY); if (left <= expDays) alerts.push({ lvl: 'amber', type: 'quote', id: x.id, text: 'عرض ' + x.Title + ' (' + x.Customer + ') تنتهي صلاحيته ' + (left <= 0 ? 'اليوم' : 'خلال ' + left + ' يوم') }); }
      if (x.st === 'expired') alerts.push({ lvl: 'red', type: 'quote', id: x.id, text: 'عرض ' + x.Title + ' (' + x.Customer + ') انتهت صلاحيته بدون رد العميل' });
    });
    cs.forEach(c => { c.ren = renewalOf(c, cs); });
    cs.forEach(c => {
      if (c.ren) return;
      if (c.st === 'ending') alerts.push({ lvl: 'amber', type: 'contract', id: c.id, text: 'عقد ' + c.Title + ' (' + c.Customer + ') ينتهي بعد ' + c.daysLeft + ' يوم، وقت التفاوض على التجديد' });
      if (c.st === 'ended' && c.Status === 'active') alerts.push({ lvl: 'red', type: 'contract', id: c.id, text: 'عقد ' + c.Title + ' (' + c.Customer + ') انتهى بتاريخ ' + dmy(c.End) + ' ولم يُجدَّد' });
      if (!c.signed && now - ms(c.Created) > 7 * DAY) alerts.push({ lvl: 'amber', type: 'contract', id: c.id, text: 'عقد ' + c.Title + ' (' + c.Customer + ') لم تُرفع نسخته الموقّعة بعد' });
    });
    const live = cs.filter(c => ['active', 'ending', 'open'].indexOf(c.val) >= 0 && c.Status !== 'cancelled');
    const ending = live.filter(c => c.val === 'ending' && !c.ren).sort((a, b) => a.daysLeft - b.daysLeft);
    const expiring = live.filter(c => !c.open && c.daysLeft != null && c.daysLeft >= 0).sort((a, b) => a.daysLeft - b.daysLeft).slice(0, 5)
      .map(c => ({ id: c.id, no: c.Title, customer: c.Customer, days: c.daysLeft, pct: Math.max(2, Math.min(100, Math.round(c.daysLeft / (c.totalDays || 365) * 100))) }));
    const pend = qs.filter(x => x.Status === 'pending');
    const m0 = new Date(); m0.setDate(1); m0.setHours(0, 0, 0, 0);
    const qMonth = qs.filter(x => ms(x.Created || x.QDate) >= m0.getTime());
    const accM = qMonth.filter(x => x.Status === 'accepted').length, decM = qMonth.filter(x => x.Status === 'declined').length;
    const since = now - 90 * DAY, q90 = qs.filter(x => ms(x.Created || x.QDate) >= since);
    const funnel = { uploaded: q90.length, approved: q90.filter(x => ['approved', 'sent', 'accepted', 'declined', 'superseded'].indexOf(x.Status) >= 0 || (x.Status === 'expired')).length,
      sent: q90.filter(x => ['sent', 'accepted', 'declined'].indexOf(x.Status) >= 0).length, accepted: q90.filter(x => x.Status === 'accepted').length, declined: q90.filter(x => x.Status === 'declined').length };
    // المنتهية آخر 90 يوم
    const ended = cs.filter(c => c.Status !== 'cancelled' && c.End && ms(c.End) < now && ms(c.End) >= since && (c.val === 'ended'))
      .sort((a, b) => ms(b.End) - ms(a.End)).map(c => {
        let state = 'none', label = 'ما تجدّد', to = null;
        if (c.ren) { state = 'renewed'; label = 'تجدّد ← ' + c.ren.Title; to = c.ren.id; }
        else if (qs.some(x => Number(x.CustomerId) === Number(c.CustomerId) && ['approved', 'sent', 'pending'].indexOf(x.Status) >= 0 && ms(x.Created) >= ms(c.End) - 60 * DAY)) { state = 'offer'; label = 'عرض تجديد عند العميل'; }
        else if (c.Status === 'ended') { state = 'left'; label = 'العميل غادر'; }
        return { id: c.id, no: c.Title, customer: c.Customer, end: dmy(c.End), ago: Math.floor((now - ms(c.End)) / DAY), state: state, label: label, to: to };
      });
    // التجديدات هالسنة
    const y0 = new Date(new Date().getFullYear(), 0, 1).getTime();
    const endedYear = cs.filter(c => c.Status !== 'cancelled' && c.End && ms(c.End) >= y0 && ms(c.End) < now);
    const renewedYear = endedYear.filter(c => c.ren), notRenewed = endedYear.filter(c => !c.ren && c.Status !== 'ended').length + endedYear.filter(c => !c.ren && c.Status === 'ended').length;
    const renewals = cs.filter(c => c.ren).sort((a, b) => ms(b.ren.Start) - ms(a.ren.Start)).slice(0, 4)
      .map(c => ({ from: c.Title, fromId: c.id, to: c.ren.Title, toId: c.ren.id, customer: c.Customer, date: dmy(c.ren.Start), change: priceChange(linesOf(c), linesOf(c.ren)) }));
    const acts = lg.filter(l => l.RefType === 'quote' || l.RefType === 'contract').sort((a, b) => ms(b.Time) - ms(a.Time)).slice(0, 6)
      .map(l => ({ text: l.Title, by: String(l.By || '').replace(/\s*<.*>/, ''), time: l.Time, type: l.RefType, id: l.RefId }));
    const d = await delegation();
    return {
      kpi: { live: live.length, liveSigned: live.filter(c => c.signed).length, ending: ending.length, nearest: ending.length ? ending[0].daysLeft : null,
        pending: pend.length, oldestPend: pend.length ? Math.floor((now - Math.min.apply(null, pend.map(x => ms(x.SubmittedAt)))) / DAY) : null,
        month: qMonth.length, monthAccepted: accM, acceptRate: (accM + decM) ? Math.round(accM / (accM + decM) * 100) : null, atClient: qs.filter(x => (x.Status === 'sent' || x.Status === 'approved') && x.st !== 'expired').length },
      donut: { active: live.filter(c => c.val === 'active').length, ending: live.filter(c => c.val === 'ending').length, open: live.filter(c => c.val === 'open').length, ended: cs.filter(c => c.val === 'ended').length, unsigned: live.filter(c => !c.signed).length },
      expiring: expiring, funnel: funnel, ended: ended, renew: { renewed: renewedYear.length, not: endedYear.length - renewedYear.length, rate: endedYear.length ? Math.round(renewedYear.length / endedYear.length * 100) : null, list: renewals },
      alerts: alerts, activity: acts, delegation: { active: d.active, email: d.email, to: d.to ? dmy(d.to) : '' }, recent: qs.slice(0, 6)
    };
  }

  // ===================== التقارير =====================
  async function reportsData(withLog) {
    await settings();
    const [qsAll, cs, cust] = await Promise.all([items('quotes').then(a => a.map(decorate)), listContracts(), customers()]);
    const qById = {}; qsAll.forEach(x => qById[x.id] = x);
    cs.forEach(c => { if (!c.lines && c.QuoteId && qById[c.QuoteId]) { c.lines = quoteLinesForContract(qById[c.QuoteId]); c.lines.forEach(l => lineState(l, c)); if (!c.insurance && qById[c.QuoteId].data.insurance) c.insurance = qById[c.QuoteId].data.insurance; }
      if (!c.MinBilling && c.QuoteId && qById[c.QuoteId]) c.MinBilling = qById[c.QuoteId].MinBilling; c.lines = c.lines || []; });
    cs.forEach(c => { c.ren = renewalOf(c, cs); });
    let lg = [];
    if (withLog && user && (user.role === 'admin' || user.role === 'gm')) lg = (await items('log')).sort((a, b) => ms(b.Time) - ms(a.Time));
    return { quotes: qsAll, latest: latestOnly(qsAll), contracts: cs, customers: cust, log: lg, canLog: !!(user && (user.role === 'admin' || user.role === 'gm')), priceChange: priceChange };
  }

  // ===================== الإعدادات =====================
  async function getAdmin() {
    need([]);
    const s = await settings(true);
    return { settings: s, users: (await items('users')).sort((a, b) => String(a.Title).localeCompare(String(b.Title))), terms: (await items('terms')).sort((a, b) => a.id - b.id), rules: TERM_RULES.map(r => ({ en: r.en({}), ar: r.ar({}) })) };
  }
  async function saveSettings(obj) {
    need([]);
    const cur = {}; (await items('settings')).forEach(r => cur[String(r.Title).trim()] = r);
    for (const k of Object.keys(obj)) {
      const v = String(obj[k] == null ? '' : obj[k]).trim();
      if (/^التفويض (من|إلى)$/.test(k) && v && !parseDmy(v)) throw new Error(k + ': اكتب التاريخ بصيغة يوم/شهر/سنة.');
      if (cur[k]) { if (String(cur[k].Value || '') !== v) await update('settings', cur[k].id, { Value: v }); } else await create('settings', { Title: k, Value: v });
    }
    setCache = null; await log('تعديل الإعدادات', 'settings', 0, JSON.stringify(obj).slice(0, 500));
  }
  async function saveUser(d) {
    need([]);
    const email = String(d.email || '').trim().toLowerCase();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new Error('الإيميل غير صحيح.');
    if (!ROLES[d.role]) throw new Error('اختر الصلاحية.');
    const ex = (await items('users')).filter(u => String(u.Title).toLowerCase() === email)[0];
    if (ex) await update('users', ex.id, { Role: d.role, FullName: txt(d.name, 80) }); else await create('users', { Title: email, Role: d.role, FullName: txt(d.name, 80) });
    await log('حفظ مستخدم ' + email + ' (' + ROLES[d.role] + ')', 'settings', 0, '');
  }
  async function deleteUser(id) {
    need([]); const u = await item('users', id);
    if (u && String(u.Title).toLowerCase() === user.email) throw new Error('لا يمكنك حذف حسابك.');
    await remove('users', id); await log('حذف مستخدم ' + (u ? u.Title : id), 'settings', 0, '');
  }
  async function saveTerm(d) {
    need([]);
    if (!txt(d.en) || !txt(d.ar)) throw new Error('النص الإنجليزي والعربي مطلوبان.');
    const f = { Title: txt(d.en, 250), En: String(d.en).trim(), Ar: String(d.ar).trim(), Key: d.key || normKey(d.en) };
    if (d.id) await update('terms', d.id, f); else await create('terms', f);
  }
  async function deleteTerm(id) { need([]); await remove('terms', id); }
  async function recentLog() { need([]); return (await items('log')).sort((a, b) => ms(b.Time) - ms(a.Time)).slice(0, 300); }

  // ===================== الإعداد الأولي =====================
  function colDef(c) {
    const o = { name: c[0], indexed: !!c[2] };
    if (c[1] === 'number') o.number = {}; else if (c[1] === 'dateTime') o.dateTime = { format: 'dateTime' }; else if (c[1] === 'note') o.text = { allowMultipleLines: true, linesForEditing: 6, textType: 'plain' }; else o.text = {};
    return o;
  }
  async function setupLists(progress) {
    const say = progress || function () {};
    const sid = await site(SETUP_SCOPES); say('تم الوصول لموقع العقود على SharePoint.');
    for (const k of Object.keys(LISTS)) {
      const L = LISTS[k];
      const r = await graph('GET', '/sites/' + sid + '/lists?$filter=displayName eq ' + q(L.name) + '&$select=id', null, SETUP_SCOPES);
      if (r.value && r.value.length) {
        listIds[k] = r.value[0].id;
        const cols = await graph('GET', '/sites/' + sid + '/lists/' + listIds[k] + '/columns?$select=name', null, SETUP_SCOPES);
        const have = {}; (cols.value || []).forEach(c => have[c.name] = 1);
        const miss = L.cols.filter(c => !have[c[0]]);
        for (const c of miss) await graph('POST', '/sites/' + sid + '/lists/' + listIds[k] + '/columns', colDef(c), SETUP_SCOPES);
        say('القائمة ' + L.name + ' موجودة' + (miss.length ? '، وأُضيفت ' + miss.length + ' أعمدة.' : '.')); continue;
      }
      const cr = await graph('POST', '/sites/' + sid + '/lists', { displayName: L.name, columns: L.cols.map(colDef), list: { template: 'genericList' } }, SETUP_SCOPES);
      listIds[k] = cr.id; say('تم إنشاء القائمة ' + L.name + '.');
    }
    const have = {}; (await items('settings')).forEach(r => have[String(r.Title).trim()] = 1);
    for (const kv of SETTINGS_DEFAULTS) if (!have[kv[0]]) await create('settings', { Title: kv[0], Value: kv[1] });
    say('تم تجهيز الإعدادات.');
    if (!(await items('users')).length) {
      await create('users', { Title: String(account.username).toLowerCase(), Role: 'admin', FullName: account.name || '' });
      say('تمت إضافتك (' + account.username + ') كمسؤول النظام.');
    }
    say('اكتمل الإعداد. افتح النظام وأضف المستخدمين من الإعدادات.');
    return true;
  }

  async function init() {
    const acc = await signIn(); if (!acc) return null;
    if ((new URLSearchParams(location.search)).get('s') === 'setup') { user = { email: String(acc.username).toLowerCase(), name: acc.name || acc.username, role: 'setup' }; return user; }
    await loadUser(); return user;
  }

  window.CtData = {
    init, signOut, user: () => user, ROLES, STATUS, CSTATUS, dmy, parseDmy, can: () => ({ write: can.write(), settings: can.settings() }),
    home, listQuotes, prepareUpload, saveQuote, updateDraft, submitQuote, getQuote, decide, markSent, clientReply, pendingApprovals,
    customers, getCustomer, saveCustomer, attachCustomer, listContracts, createContract, getContract, updateContract, attachContract,
    reportsData, uomPer, splitUom, suggestions, saveLists, LIST_KINDS, getAdmin, saveSettings, saveUser, deleteUser, saveTerm, deleteTerm, recentLog, setupLists, delegation
  };
})();
