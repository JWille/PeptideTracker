'use strict';

/* ======================================================================= utilities */
const $ = (s, root = document) => root.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage unavailable */ } },
};

async function api(method, path, body) {
  const opts = { method, headers: {} };
  if (method !== 'GET') {
    opts.headers['Content-Type'] = 'application/json';
    opts.headers['X-App'] = '1';
    opts.body = JSON.stringify(body ?? {});
  }
  const res = await fetch('/api/' + path, opts);
  let data = null;
  try { data = await res.json(); } catch { /* non-JSON */ }
  if (!res.ok) {
    const err = new Error(data?.error || res.statusText);
    err.code = data?.error;
    throw err;
  }
  return data;
}

const nf = new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 });
const money = new Intl.NumberFormat(undefined, { style: 'currency', currency: 'USD' });
const moneyShort = new Intl.NumberFormat(undefined, { style: 'currency', currency: 'USD', notation: 'compact', maximumFractionDigits: 1 });
const fmtNum = v => (v === null || v === undefined || v === '') ? '' : nf.format(v);
const fmtMoney = v => (v === null || v === undefined) ? '' : money.format(v);
const parseLocal = s => new Date(s.length === 10 ? s + 'T00:00' : s);
const fmtDate = s => { if (!s) return ''; const d = parseLocal(s); return isNaN(d) ? s : d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' }); };
const fmtDateTime = s => { if (!s) return ''; const d = parseLocal(s); return isNaN(d) ? s : d.toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }); };
const nowLocal = () => { const d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 16); };
const todayISO = () => nowLocal().slice(0, 10);
const monthLabel = m => new Date(m + '-01T00:00').toLocaleDateString(undefined, { month: 'short' });
const PALETTE = ['#14b8a6', '#f97316', '#8b5cf6', '#0ea5e9', '#eab308', '#ec4899'];
const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
/* Body metric kinds (key, label). Withings fills most of them; the group drives the Log filters, and the dashboard shows
   the first few kinds that have data, in this order. */
const METRIC_KINDS = [['weight', 'Weight'], ['body_fat', 'Body fat'], ['resting_hr', 'Resting heart rate'], ['sleep_hours', 'Sleep (hours)'],
  ['bp_systolic', 'Blood pressure (systolic)'], ['bp_diastolic', 'Blood pressure (diastolic)'], ['steps', 'Steps'],
  ['muscle_mass', 'Muscle mass'], ['fat_mass', 'Fat mass'], ['lean_mass', 'Lean (fat-free) mass'], ['bone_mass', 'Bone mass'], ['hydration', 'Hydration'],
  ['pulse', 'Heart rate (pulse)'], ['spo2', 'SpO2'], ['pwv', 'Pulse wave velocity'], ['vo2max', 'VO2 max'], ['vascular_age', 'Vascular age'],
  ['sleep_deep', 'Deep sleep (hours)'], ['sleep_light', 'Light sleep (hours)'], ['sleep_rem', 'REM sleep (hours)'], ['sleep_score', 'Sleep score'],
  ['sleep_hr', 'Heart rate in sleep'], ['sleep_wakeups', 'Times woken'],
  ['distance', 'Distance'], ['active_minutes', 'Active minutes'], ['active_calories', 'Active calories']];
const METRIC_GROUP = { weight: 'body', body_fat: 'body', muscle_mass: 'body', fat_mass: 'body', lean_mass: 'body', bone_mass: 'body', hydration: 'body',
  resting_hr: 'heart', bp_systolic: 'heart', bp_diastolic: 'heart', pulse: 'heart', spo2: 'heart', pwv: 'heart', vo2max: 'heart', vascular_age: 'heart',
  sleep_hours: 'sleep', sleep_deep: 'sleep', sleep_light: 'sleep', sleep_rem: 'sleep', sleep_score: 'sleep', sleep_hr: 'sleep', sleep_wakeups: 'sleep',
  steps: 'activity', distance: 'activity', active_minutes: 'activity', active_calories: 'activity' };
const metricLabel = k => (METRIC_KINDS.find(m => m[0] === k) || [0, k])[1];
const UNITS = [['mg', 'mg'], ['mcg', 'mcg'], ['iu', 'IU'], ['ml', 'mL']];
const FEEL = [['5', '5 · Great'], ['4', '4 · Good'], ['3', '3 · Okay'], ['2', '2 · Poor'], ['1', '1 · Bad']];
const feelText = n => n ? '★'.repeat(n) + '☆'.repeat(5 - n) : '';
const NOTE_KINDS = [['note', 'Note'], ['mood', 'Mood'], ['energy', 'Energy'], ['sleep', 'Sleep'], ['symptom', 'Symptom'], ['side_effect', 'Side effect']];
const ROUTES = [['subq', 'Subcutaneous (SubQ)'], ['im', 'Intramuscular (IM)'], ['iv', 'Intravenous (IV)'],
  ['oral', 'Oral'], ['sublingual', 'Sublingual'], ['nasal', 'Nasal'], ['topical', 'Topical'], ['transdermal', 'Transdermal'],
  ['inhaled', 'Inhaled'], ['ophthalmic', 'Eye drops'], ['rectal', 'Rectal'], ['other', 'Other']]
// Research categories (the ones peptide-reference.com uses, plus cardiovascular, hormonal and bioregulators): [code, label, icon]
const RESEARCH_CATEGORIES = [['bodybuilding', 'Bodybuilding', '💪'], ['beauty', 'Beauty', '✨'], ['weight-loss', 'Weight loss', '⚖️'],
  ['healing', 'Healing', '🩹'], ['anti-aging', 'Anti-aging', '⏳'], ['sleep', 'Sleep', '🌙'], ['sexual-health', 'Sexual health', '❤️'],
  ['cognitive', 'Cognitive', '🧠'], ['immune', 'Immune', '🛡️'], ['metabolic', 'Metabolic', '🔥'],
  ['cardiovascular', 'Cardiovascular', '🫀'], ['hormonal', 'Hormonal', '🧪'], ['bioregulator', 'Bioregulators', '🧬']];
const catInfo = code => RESEARCH_CATEGORIES.find(c => c[0] === code);
const catList = c => String(c.categories || '').split(',').filter(catInfo);
const catText = c => catList(c).map(code => catInfo(code)[1]).join(', ');
const routeLabel = v => (ROUTES.find(r => r[0] === v) || [0, v || ''])[1]
const ROUTE_SHORT = { subq: 'SubQ', im: 'IM', iv: 'IV', ophthalmic: 'Eye drops' };
const routeShort = v => ROUTE_SHORT[v] || routeLabel(v);
// a compound's routes: the main one first, then the others
const routeList = c => [...new Set([c.route, ...String(c.other_routes || '').split(',')].filter(Boolean))];
const routesText = c => routeList(c).map(routeShort).join(' + ');
const INJECTED = new Set(['subq', 'im', 'iv']);
// fields that can differ between a compound's routes (blank on another route = same as the main route)
const ROUTE_FIELDS = ['typical_dose', 'typical_frequency', 'protocol_overview', 'cycling', 'reconstitution', 'storage'];
const parseOverrides = v => { try { const o = typeof v === 'string' ? JSON.parse(v) : v; return o && typeof o === 'object' ? o : {}; } catch { return {}; } };
const SPRAY_ML = 0.1;  // a typical nasal spray pump delivers about 0.1 mL
// Where a dosage chart row's information comes from, strongest first
const EVIDENCE = [['clinical', 'Clinical trial'], ['label', 'Approved label'], ['preclinical', 'Animal / lab study'],
  ['protocol', 'Vendor / protocol site'], ['anecdotal', 'Anecdotal']];
const EXP_SOURCES = [['me', 'Me (my own run)'], ['forum', 'Forum / Reddit / Discord'], ['podcast', 'Podcast'], ['video', 'Video'],
  ['practitioner', 'Practitioner / clinic'], ['article', 'Article / blog'], ['friend', 'Friend'], ['other', 'Other']];
const expSourceLabel = v => (EXP_SOURCES.find(e => e[0] === v) || [0, 'Report'])[1];
const evidenceLabel = v => (EVIDENCE.find(e => e[0] === v) || [0, ''])[1];
const CATEGORIES = ['Peptide', 'Peptide blend', 'Bioregulator', 'Hormone', 'Small molecule', 'Medication', 'Supplement', 'Topical', 'Supply', 'Other']
  .map(c => [c, c]);

/* A short message at the bottom. action = { label, run } adds a button (e.g. Undo) and keeps it up longer. */
function toast(msg, isError = false, action = null) {
  const t = $('#toast');
  t.textContent = msg;
  t.className = 'show' + (isError ? ' error' : '') + (action ? ' has-action' : '');
  if (action) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'toast-action'; b.textContent = action.label;
    b.onclick = () => { t.className = ''; clearTimeout(toast.timer); action.run(); };
    t.append(' ', b);
  }
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => { t.className = ''; }, action ? 8000 : isError ? 5000 : 2500);
}

const shortUrl = u => {
  try {
    const x = new URL(u);
    const p = x.pathname.length > 1 ? x.pathname.slice(0, 26) + (x.pathname.length > 26 ? '…' : '') : '';
    return x.hostname.replace(/^www\./, '') + p;
  } catch { return u; }
};
function linksHtml(text) {
  if (!text) return '';
  const parts = String(text).split(/\s+/).filter(Boolean);
  const urls = parts.filter(p => /^https?:\/\//i.test(p));
  if (!urls.length) return esc(text);
  const words = parts.filter(p => !/^https?:\/\//i.test(p)).join(' ');
  return `<div class="links">${words ? `<span class="muted small">${esc(words)}</span>` : ''}${urls.map(u =>
    `<a href="${esc(u)}" target="_blank" rel="noopener noreferrer" title="${esc(u)}">${esc(shortUrl(u))}</a>`).join('')}</div>`;
}

const isImageIcon = v => /^data:image\/(png|jpeg|gif|webp);base64,/.test(v || '') || /^https:\/\//i.test(v || '');
const iconHtml = v => !v ? '' : isImageIcon(v) ? `<img src="${esc(v)}" alt="">` : esc(v);
const findSource = name => name ? (state.cache.sources || []).find(s => s.name.toLowerCase() === String(name).toLowerCase()) : null;
const sourceOptions = () => (state.cache.sources || []).map(s => [s.name, s.icon && !isImageIcon(s.icon) ? `${s.icon} ${s.name}` : s.name]);
const sourceUsage = name => (state.cache.orders || []).filter(o =>
  [o.source, o.group_buy_source].some(v => v && v.toLowerCase() === name.toLowerCase())).length;

/* ======================================================================= record schemas */
const F = (k, label, type = 'text', extra = {}) => ({ k, label, type, ...extra });
const H = label => ({ k: null, label, type: 'heading' });  // a section heading inside a form

/* Dosage charts: rows of {weeks, dose, unit, frequency, notes}, stored as JSON on the compound. "To draw" uses the
   compound's standard vial and water, the same maths as the Calculator (U-100 syringe: 100 units = 1 mL). */
const CHART_UNITS = [['mcg', 'mcg'], ['mg', 'mg'], ['iu', 'IU'], ['ml', 'mL']];
/* Two chart rows are the same when dose, unit, route, frequency and label match (case, spaces and punctuation
   ignored; notes and evidence don't count), so importing the same page twice adds nothing new. */
const normText = v => String(v ?? '').toLowerCase().replace(/[^a-z0-9.]+/g, '');
const chartKey = r => [r.dose === '' || r.dose == null ? '' : +r.dose, r.unit || '', r.route || '', normText(r.frequency), normText(r.weeks)].join('|');
function mergeChartRows(current, extra) {
  const seen = new Set(current.map(chartKey));
  const added = extra.filter(r => { const k = chartKey(r); if (seen.has(k)) return false; seen.add(k); return true; });
  return { rows: [...current, ...added], added: added.length, skipped: extra.length - added.length };
}
const dedupeChart = rows => mergeChartRows([], rows);  // keeps the first of each
const mergeNote = m => m.skipped ? ` (${m.skipped} already in the chart ${m.skipped === 1 ? 'was' : 'were'} skipped)` : '';
const parseChart = v => { try { const r = typeof v === 'string' ? JSON.parse(v) : v; return Array.isArray(r) ? r : []; } catch { return []; } };
/* The standard vial as {amount, unit, ml}: a powder vial is its amount dissolved in the water added; a premixed
   solution is its concentration in 1 mL. Everything that shows a concentration or syringe units uses this. */
function vialMath(c) {
  const unit = c.std_vial_unit || 'mg';
  return c.std_form === 'premixed'
    ? { amount: +c.std_concentration || 0, unit, ml: c.std_concentration ? 1 : 0, premixed: true }
    : { amount: +c.std_vial_amount || 0, unit, ml: +c.std_water_ml || 0, premixed: false };
}
// "Taurine — 50 mg/mL" lines in Blend composition -> [[name, amount per mL, unit]] (multi-ingredient solutions)
const perMlParts = c => String(c.components || '').split('\n')
  .map(l => l.match(/^\s*(.+?)\s*(?:—|–|:|-)\s*([\d.,]+)\s*(mg|mcg|iu|g)\s*\/\s*ml\b/i)).filter(Boolean)
  .map(m => [m[1].replace(/\s*\(.*?\)\s*$/, ''), parseFloat(m[2].replace(/,/g, '')), m[3].toLowerCase() === 'iu' ? 'IU' : m[3].toLowerCase()]);
function unitsToDraw(dose, unit, vialAmount, vialUnit, waterMl) {
  dose = +dose;
  if (!dose) return null;
  if (unit === 'ml') return { ml: dose, units: dose * 100 };  // a volume needs no concentration
  vialAmount = +vialAmount; waterMl = +waterMl;
  if (!vialAmount || !waterMl) return null;
  const conc = vialAmount / waterMl;  // per mL, in the vial's unit
  let ml;
  if (unit === 'ml') ml = dose;
  else if ((vialUnit || 'mg') === 'iu') { if (unit !== 'iu') return null; ml = dose / conc; }
  else if (unit === 'mg') ml = dose / conc;
  else if (unit === 'mcg') ml = dose / 1000 / conc;
  else return null;
  return { ml, units: ml * 100 };
}
const drawText = d => d ? `${fmtNum(Math.round(d.units * 10) / 10)} units (${fmtNum(Math.round(d.ml * 1000) / 1000)} mL)` : '';
/* "To draw" for one chart row. route is the row's route, or the compound's main route when the row has none. */
function doseAmountText(dose, unit, route, c) {
  const v = vialMath(c);
  const d = unitsToDraw(dose, unit, v.amount, v.unit, v.ml);
  if (!d) return '';
  // a multi-ingredient solution: what this volume contains
  const parts = perMlParts(c);
  const contains = parts.length ? ` = ${parts.map(([n, a, u]) => `${n} ${fmtNum(Math.round(a * d.ml * 100) / 100)} ${u}`).join(' · ')}` : '';
  if (route === 'nasal') return `≈ ${fmtNum(Math.round(d.ml / SPRAY_ML * 10) / 10)} sprays (${fmtNum(Math.round(d.ml * 1000) / 1000)} mL)${contains}`;
  return !route || INJECTED.has(route) ? drawText(d) + contains : '';
}
function concentrationText(c) {
  const v = vialMath(c);
  if (!v.amount || !v.ml) return '';
  const conc = v.amount / v.ml;
  return (c.std_vial_unit || 'mg') === 'iu' ? `${fmtNum(conc)} IU/mL · ${fmtNum(conc / 100)} IU per unit`
    : conc * 10 >= 1000 ? `${fmtNum(conc)} mg/mL · ${fmtNum(Math.round(conc) / 100)} mg per unit`  // strong solutions read in mg
      : `${fmtNum(conc)} mg/mL · ${fmtNum(conc * 10)} mcg per unit`;
}
const describeSchedule = p => {
  if (p.frequency === 'every_n_days') return `Every ${p.interval_days || 1} days`;
  if (p.frequency === 'weekly_days') {
    const days = String(p.days_of_week || '').split(',').filter(Boolean).map(i => WEEKDAYS[+i]).join(', ');
    return days ? `Weekly: ${days}` : 'Weekly (no days chosen)';
  }
  return (p.times_per_day || 1) > 1 ? `${p.times_per_day}× daily` : 'Daily';
};
const inventoryOptions = () => (state.cache.inventory || []).map(r =>
  [r.id, `${r.item} ${fmtNum(r.strength)}${r.unit || ''} · ${r.source || '?'} (${fmtNum(r.on_hand_count) || 0} on hand)${r.archived_at ? ' · archived' : ''}`]);
/* Orders for the inventory form's Order number. Orders already in inventory are disabled (the server refuses a
   second inventory row too); the form re-enables the one the row being edited already uses. */
const orderOptions = () => {
  const used = new Set((state.cache.inventory || []).map(r => r.order_id).filter(Boolean));
  return (state.cache.orders || []).filter(o => o.order_number)
    .map(o => [o.id, `${o.order_number} · ${o.product || '?'} ${o.dose_text || ''} · ${o.source || '?'}${used.has(o.id) ? ' (in inventory)' : ''}`, used.has(o.id)]);
};
const protocolOptions = () => (state.cache.protocols || []).map(p =>
  [p.id, `${p.compound} ${fmtNum(p.dose_amount)}${p.dose_unit || ''} · ${describeSchedule(p)}`]);

const SITES = {
  front: [
    ['Deltoid R', 31, 60], ['Deltoid L', 89, 60],
    ['Abdomen upper R', 52, 98], ['Abdomen upper L', 68, 98],
    ['Abdomen lower R', 50, 121], ['Abdomen lower L', 70, 121],
    ['Thigh R', 49, 178], ['Thigh L', 71, 178],
  ],
  back: [
    ['Tricep L', 27, 86], ['Tricep R', 93, 86],
    ['Flank L', 41, 112], ['Flank R', 79, 112],
    ['Glute L', 50, 137], ['Glute R', 70, 137],
  ],
};
const ALL_SITES = [...SITES.front, ...SITES.back].map(([n]) => [n, n]);

const SCHEMAS = {
  inventory: {
    title: 'inventory item', endpoint: 'inventory', rowAction: 'inv-card',
    hide: r => !!r.archived_at,  // listed in Settings › Inventory archive
    fields: [
      F('item', 'Item', 'text', { req: true, list: 'compounds' }), F('source', 'Source / buy', 'select', { options: sourceOptions, allowNew: true }),
      F('strength', 'Strength per vial / unit', 'number'), F('unit', 'Unit', 'text', { list: 'units' }),
      F('per_pack', 'Vials per kit / strips per box', 'number'), F('packs', 'Kits / boxes bought', 'number'),
      F('per_unit', 'Pills per strip', 'number', { hint: 'Pills packed in strips only (a 10x10 box is 10 strips of 10). On hand, Used and Pull one then count strips. Leave blank for vials.' }),
      F('on_hand_count', 'On hand (vials / strips)', 'number'), F('used', 'Used (vials / strips)', 'number'),
      F('on_hand_amount', 'Dose on hand (total)', 'number', { hint: 'Leave blank to work it out: on hand × pills per strip × strength' }), F('manufacturer', 'Manufacturer', 'select', { options: sourceOptions, allowNew: true }),
      F('dop_exp', 'DOP / EXP', 'date'),
      F('order_id', 'Order number', 'select', { options: orderOptions, hint: 'The order this came from. An order goes into inventory once; orders already in inventory are greyed out.' }),
      F('test1', 'Test / COA', 'textarea'), F('test2', 'Test 2', 'textarea'), F('notes', 'Notes', 'textarea'),
    ],
    columns: [['item', 'Item', 'compound'], ['strength', 'Strength', 'num'], ['unit', 'Unit'], ['on_hand_count', 'On hand', 'num'],
      ['used', 'Used', 'num'], ['per_unit', 'Pills/strip', 'num'], ['on_hand_amount', 'Dose on hand', 'num'], ['source', 'Source', 'source'], ['manufacturer', 'Maker', 'source'],
      ['test1', 'Test', 'tests'], ['dop_exp', 'DOP/EXP', 'date'], ['order_number', 'Order #']],
    filters: [['all', 'All', null], ['in', 'In stock', r => (r.on_hand_count || 0) > 0], ['out', 'Out', r => !((r.on_hand_count || 0) > 0)]],
    rowActions: r => (r.on_hand_count || 0) > 0
      ? `<button class="btn sm" data-action="open-vial" data-id="${r.id}" title="${esc(pullTitle(r))}">Pull one</button>` : '',
    // lots of the same compound sit under one row with totals; click it to show them
    groupBy: r => String(r.item || '').trim().toLowerCase(),
    groupSum: ['on_hand_count', 'used', 'on_hand_amount'],
  },
  orders: {
    title: 'order', endpoint: 'orders', rowAction: 'order-card',
    hide: r => !!r.archived_at,  // archived orders are listed in Settings › Order archive
    fields: [
      F('order_number', 'Order number', 'text', { hint: 'Leave blank to number it from the date (PT-20260513-01), or enter your own. Must be unique.' }),
      F('order_date', 'Date', 'date'), F('product', 'Product', 'text', { list: 'compounds' }),
      F('dose_text', 'Dose (e.g. 10mg, 5000iu)'), F('pack_size', 'Pack: vials per box, or strips × pills (e.g. 10, 10x10)', 'text',
        { hint: '10 = 10 vials (or strips, bottles) per box. 10x10 = 10 strips of 10 pills: → Inventory counts strips and works out the pills.' }),
      F('quantity', 'Quantity', 'number'), F('price', 'Price (USD)', 'number'),
      F('source', 'Source', 'select', { options: sourceOptions, allowNew: true }),
      F('group_buy_source', 'Group buy source / maker', 'select', { options: sourceOptions, allowNew: true }),
      F('gb_name', 'Group buy name'), F('transaction_id', 'Transaction ID'),
      F('received', 'Received', 'bool'),
      F('coa_recorded', 'COA recorded', 'bool', { indicator: true, hint: 'Ticked when Test has an entry' }),
      F('inventoried', 'Inventoried', 'bool', { indicator: true, hint: 'Ticked when an inventory row uses this order number' }),
      F('gb_link', 'Group buy link', 'textarea'), F('order_link', 'Order link', 'textarea'),
      F('test1', 'Test', 'textarea'), F('test2', 'Second test', 'textarea'), F('test3', 'Third test', 'textarea'),
      F('tracking', 'Tracking', 'textarea'), F('notes', 'Notes', 'textarea'),
    ],
    columns: [['order_number', 'Order #'], ['order_date', 'Date', 'date'], ['product', 'Product', 'compound'], ['dose_text', 'Dose'], ['pack_size', 'Pack'],
      ['quantity', 'Qty', 'num'], ['price', 'Price', 'money'], ['source', 'Source', 'source'], ['group_buy_source', 'Maker', 'source'],
      ['test1', 'Test', 'tests'], ['received', 'Received', 'bool'], ['coa_recorded', 'COA', 'bool'], ['inventoried', 'Inventoried', 'bool']],
    filters: [['all', 'All', null], ['transit', 'Not received', r => !r.received && r.product],
      ['nocoa', 'No COA', r => !r.coa_recorded && r.product], ['toinv', 'Not inventoried', r => r.received && !r.inventoried],
      ['noprice', 'No price', r => r.price === null && r.product]],
    rowActions: r => r.inventoried ? ''
      : `<button class="btn sm" data-action="to-inventory" data-id="${r.id}" title="Create an inventory row from this order">→ Inventory</button>`,
  },
  protocols: {
    title: 'protocol', endpoint: 'protocols', rowAction: 'protocol-card',
    fields: [
      F('compound', 'Compound', 'text', { req: true, list: 'compounds' }), F('inventory_id', 'Uses inventory item', 'select', { options: inventoryOptions }),
      F('dose_amount', 'Dose', 'number'), F('dose_unit', 'Unit', 'select', { options: UNITS, blank: false }),
      F('route', 'Route', 'select', { options: ROUTES }),
      F('frequency', 'Frequency', 'select', { blank: false, options: [['daily', 'Daily'], ['every_n_days', 'Every N days'], ['weekly_days', 'Specific weekdays']] }),
      F('interval_days', 'N (for every N days)', 'number'), F('times_per_day', 'Times per day', 'number'),
      F('time_of_day', 'Time of day (e.g. 8:00 AM)'), F('days_of_week', 'Weekdays (for specific weekdays)', 'weekdays'),
      F('start_date', 'Start', 'date'), F('end_date', 'End (optional)', 'date'),
      F('active', 'Active', 'bool'), F('notes', 'Notes', 'textarea'),
    ],
    columns: [['compound', 'Compound'], ['dose_amount', 'Dose', null, r => r.dose_amount != null ? `${fmtNum(r.dose_amount)} ${r.dose_unit || ''}` : ''],
      ['route', 'Route', null, r => r.route ? routeShort(r.route) : ''],
      ['frequency', 'Schedule', null, describeSchedule], ['time_of_day', 'Time'], ['start_date', 'Start', 'date'],
      ['end_date', 'End', 'date'], ['active', 'Active', 'bool']],
    rowActions: r => `<button class="btn sm" data-action="log-protocol" data-id="${r.id}">Log dose</button>`,
  },
  compounds: {
    title: 'compound', endpoint: 'compounds', rowAction: 'view-compound',
    fields: [
      F('name', 'Name', 'text', { req: true }), F('category', 'Category', 'select', { options: CATEGORIES }),
      F('evidence_level', 'Evidence', 'select', { options: EVIDENCE, hint: 'How established this profile is overall. Dosage chart rows can each have their own.' }),
      F('categories', 'Research categories', 'categories', { hint: 'What it is researched for. Used to filter the Compounds list.' }),
      F('route', 'Main route of administration', 'select', { options: ROUTES }),
      F('other_routes', 'Other routes', 'routes', { hint: 'Also used this way, e.g. nasal as well as SubQ. Each one gets a tab for the values that differ; dosage chart rows can name their route.' }),
      F('route_overrides', '', 'overrides'), F('pill', '', 'overrides'),
      F('aliases', 'Aliases (one per line)', 'textarea', { hint: 'Other spellings used on orders, inventory or doses. They link to this compound.' }),
      F('components', 'Blend composition', 'textarea', { hint: 'For blends: one ingredient and amount per line.' }), F('summary', 'Overview', 'textarea', { hint: 'The short description at the top of the compound page.' }),
      H('Images'), F('images', 'Images', 'images'),
      H('Quick reference'),
      F('std_form', 'Form', 'select', { options: [['powder', 'Powder (reconstitute with water)'], ['premixed', 'Premixed solution (ready to use)']], blank: false,
        hint: 'Premixed: testosterone, L-carnitine, solutions sold in mL. The dosage chart and syringe units follow.' }),
      F('std_vial_unit', 'Unit', 'select', { options: [['mg', 'mg'], ['iu', 'IU']], blank: false }),
      F('std_vial_amount', 'Standard vial amount', 'number', { hint: 'The vial the dosage chart is based on.' }),
      F('std_water_ml', 'Water to add (mL)', 'number', { hint: 'Gives the concentration and syringe units.' }),
      F('std_concentration', 'Concentration (per mL)', 'number', { hint: 'e.g. 200 for 200 mg/mL. For several ingredients, list each per mL under Blend composition (Taurine — 50 mg/mL) and dose in mL.' }),
      F('std_volume_ml', 'Vial volume (mL)', 'number'),
      F('cycle_length', 'Cycle length', 'text', { hint: 'e.g. 8 weeks on, 4 weeks off' }),
      F('_rt1', '', 'routetabs'), F('typical_dose', 'Typical dose'), F('typical_frequency', 'Typical frequency'),
      F('vial_sizes', 'Vial sizes / forms'), F('half_life_hours', 'Half-life (hours)', 'number', { hint: 'Feeds the Active levels estimate.' }),
      H('Dosage chart'), F('_rt3', '', 'routetabs'), F('dosage_chart', 'Dosage chart', 'chart'),
      H('Protocol'), F('_rt2', '', 'routetabs'),
      F('protocol_overview', 'Protocol overview', 'textarea', { hint: 'Goal, schedule, timing.' }),
      F('cycling', 'Cycling', 'textarea', { hint: 'On/off periods, breaks or washouts, how long to run it. Can differ by route.' }),
      F('stacking', 'Stacking / related protocols', 'textarea', { hint: 'What it is commonly combined with, and how. Shown as community-sourced: user reports, not established evidence.' }),
      F('reconstitution', 'Reconstitution', 'textarea'), F('storage', 'Storage', 'textarea'),
      H('Research context'),
      F('research_applications', 'Research applications', 'textarea'),
      F('benefits', 'Benefits', 'textarea'),
      F('results_timeline', 'Results & timeline', 'textarea', { hint: 'What to expect and when (week by week). Shown as community-sourced: user reports, not established evidence.' }),
      F('lifestyle', 'Lifestyle factors', 'textarea'),
      F('regulatory_status', 'Regulatory status', 'textarea', { hint: 'Approval status, research-use labelling, legal notes.' }),
      H('Pharmacology & safety'),
      F('mechanism_of_action', 'Mechanism of action', 'textarea', { hint: 'How it works; pharmacodynamics.' }),
      F('pharmacokinetics', 'Pharmacokinetics', 'textarea', { hint: 'Absorption, distribution, metabolism, elimination, half-life.' }),
      F('side_effects', 'Side effects', 'textarea'),
      F('contraindications', 'Contraindications', 'textarea'),
      F('warnings', 'Warnings & precautions', 'textarea'),
      F('drug_interactions', 'Drug interactions', 'textarea'),
      H('Chemistry'),
      F('pubchem_cid', 'PubChem CID', 'number'), F('molecular_formula', 'Molecular formula'),
      F('molecular_weight', 'Molecular weight (g/mol)', 'number'),
      H('Sources & notes'),
      F('reference_links', 'References (one per line: links, where this info came from)', 'textarea'), F('notes', 'Notes', 'textarea'),
    ],
    columns: [['name', 'Compound'], ['category', 'Category'], ['categories', 'Research', null, catText], ['route', 'Route', null, routesText], ['aliases', 'Aliases', null, r => (r.aliases || '').split('\n').filter(Boolean).join(', ')],
      ['half_life_hours', 'Half-life (h)', 'num'], ['order_count', 'Orders', 'num'], ['on_hand', 'On hand', 'num'],
      ['last_ordered', 'Last ordered', 'date'], ['needs_review', 'Status', 'review']],
    filters: [['all', 'All', null], ['review', 'Needs review', r => r.needs_review], ['stock', 'In stock', r => r.on_hand > 0],
      ['ordered', 'Ordered', r => r.order_count > 0], ['nohl', 'No half-life', r => !r.half_life_hours], ['noroute', 'No route', r => !r.route],
      ['nocat', 'No category', r => !catList(r).length]],
    categoryFilter: true,
  },
  doses: {
    title: 'dose', endpoint: 'doses',
    fields: [
      F('compound', 'Compound', 'text', { req: true, list: 'compounds' }), F('taken_at', 'When', 'datetime'),
      F('amount', 'Amount', 'number'), F('unit', 'Unit', 'select', { options: UNITS, blank: false }),
      F('route', 'Route', 'select', { options: ROUTES, hint: 'Filled from the protocol or compound; change it if you took it another way.' }),
      F('site', 'Where', 'where'),
      F('protocol_id', 'Protocol', 'select', { options: protocolOptions }),
      F('inventory_id', 'From inventory item', 'select', { options: inventoryOptions }),
      H('How it went'),
      F('feel', 'How it went', 'select', { options: FEEL }),
      F('effects', 'Effects noticed', 'textarea'), F('side_effects', 'Side effects', 'textarea'), F('notes', 'Notes', 'textarea'),
    ],
    columns: [['taken_at', 'When', 'datetime'], ['compound', 'Compound'], ['amount', 'Amount', 'num'], ['unit', 'Unit'],
      ['route', 'Route', null, r => r.route ? routeShort(r.route) : ''], ['site', 'Where'], ['feel', 'How it went', null, r => feelText(r.feel)], ['notes', 'Notes']],
  },
  metrics: {
    title: 'body metric', endpoint: 'metrics',
    fields: [F('recorded_on', 'Date', 'date'), F('kind', 'Metric', 'select', { options: METRIC_KINDS, blank: false }),
      F('value', 'Value', 'number'), F('unit', 'Unit (e.g. lb, bpm, h)'), F('notes', 'Notes', 'textarea')],
    columns: [['recorded_on', 'Date', 'date'], ['kind', 'Metric', null, r => metricLabel(r.kind)],
      ['value', 'Value', 'num'], ['unit', 'Unit'], ['source', 'From', null, r => r.source === 'withings' ? 'Withings' : r.source === 'manual' ? 'Manual' : ''], ['notes', 'Notes']],
    filters: [['all', 'All', null], ...[['body', 'Body'], ['heart', 'Heart'], ['sleep', 'Sleep'], ['activity', 'Activity']].map(([g, l]) => [g, l, r => METRIC_GROUP[r.kind] === g]),
      ['withings', 'Withings', r => r.source === 'withings'], ['manual', 'Manual', r => r.source !== 'withings']],
  },
};
SCHEMAS.sources = {
  title: 'source', endpoint: 'sources', rowAction: 'source-card',
  fields: [
    F('name', 'Name', 'text', { req: true }), F('icon', 'Icon', 'icon'),
    F('link', 'Link (website, Telegram, Discord…)'), F('description', 'Description', 'textarea'), F('notes', 'Notes', 'textarea'),
  ],
  columns: [['icon', '', 'icon'], ['name', 'Name'], ['description', 'Description'], ['link', 'Link', 'links'],
    ['notes', 'Notes'], ['order_count', 'Orders', 'num', r => sourceUsage(r.name)]],
};
/* A reconstitution as mixed, saved from the calculators and loaded back into them. There is no tab for these: the
   calculators' Load saved list is where they are viewed. Frequencies use the calculators' codes (FREQS). */
const compoundOptions = () => (state.cache.compounds || []).map(c => [c.name, c.name]);
SCHEMAS.recons = {
  title: 'reconstitution', endpoint: 'recons',
  fields: [
    F('made_on', 'Mixed on', 'date'),
    F('compound', 'Compound', 'select', { req: true, options: compoundOptions }),
    F('inventory_id', 'Vial from inventory', 'select', { options: inventoryOptions, hint: 'Picking a vial fills in the compound and vial amount.' }),
    F('open_vial', 'Count this as opening one vial (inventory Used +1, On hand −1)', 'bool'),
    F('kind', 'Kind', 'select', { options: [['injection', 'Injection (syringe)'], ['nasal', 'Nasal spray']], blank: false }),
    H('The mix'),
    F('vial_amount', 'Vial amount', 'number'), F('vial_unit', 'Vial unit', 'select', { options: [['mg', 'mg'], ['iu', 'IU']], blank: false }),
    F('water_ml', 'Water / liquid (mL)', 'number'),
    F('dose_amount', 'Dose', 'number'), F('dose_unit', 'Dose unit', 'select', { options: [['mcg', 'mcg'], ['mg', 'mg'], ['iu', 'IU']], blank: false }),
    // injection
    F('draw_units', 'Units to draw (U-100)', 'number', { hint: 'Worked out from the vial, water and dose as you type.' }),
    F('syringe', 'Syringe', 'select', { options: [[30, '0.3 mL (30 units)'], [50, '0.5 mL (50 units)'], [100, '1 mL (100 units)']], blank: false }),
    F('frequency', 'How often', 'select', { options: () => FREQS.map(([v, l]) => [v, l]) }),
    // nasal spray
    F('spray_ml', 'Spray volume per actuation (mL)', 'number'),
    F('sprays', 'Sprays per dose', 'number', { hint: 'Worked out from the vial, liquid, spray volume and dose as you type.' }),
    F('per_day', 'Times per day', 'number'), F('prime_sprays', 'Priming sprays', 'number'),
    F('notes', 'Notes for your future self', 'textarea', { hint: 'Why this dose or this much water, where the numbers came from, how it went.' }),
  ],
  columns: [['made_on', 'Mixed on', 'date'], ['compound', 'Compound'], ['vial_amount', 'Vial', 'num'], ['water_ml', 'Water (mL)', 'num'],
    ['dose_amount', 'Dose', 'num'], ['draw_units', 'Units', 'num'], ['notes', 'Notes']],
};
SCHEMAS.experiences = {
  title: 'experience', endpoint: 'experiences',
  fields: [
    F('compound_id', 'Compound', 'select', { req: true, blank: false, options: () => (state.cache.compounds || []).map(c => [String(c.id), c.name]) }),
    F('source_type', 'Source', 'select', { options: EXP_SOURCES, blank: false }),
    F('source_name', 'Who / where', 'text', { hint: 'A handle, forum, show, clinic or person.' }),
    F('source_url', 'Link', 'text'), F('reported_on', 'Date', 'date'),
    H('Protocol described'),
    F('dose_amount', 'Dose', 'number'), F('dose_unit', 'Unit', 'text', { list: 'units' }),
    F('frequency', 'Frequency', 'text', { hint: 'As described, e.g. daily, twice weekly, every 3 days.' }),
    F('duration', 'Duration', 'text', { hint: 'e.g. 8 weeks' }), F('route', 'Route', 'select', { options: ROUTES }),
    H('What was reported'),
    F('outcome', 'Effects reported', 'textarea'), F('side_effects', 'Side effects reported', 'textarea'),
    F('rating', 'Rating (1–5)', 'number', { hint: 'How well it went, as reported.' }),
    F('tags', 'Tags', 'text', { hint: 'Comma separated, e.g. sleep, recovery, stacked' }),
    F('notes', 'Account / quote', 'textarea', { hint: 'The report in their words, or your own notes.' }),
  ],
  columns: [['reported_on', 'Date', 'date'], ['source_type', 'Source'], ['source_name', 'Who / where'], ['dose_amount', 'Dose', 'num'], ['rating', 'Rating', 'num']],
};
/* Something you might buy: the ad (pictures), a link and when the offer ends. Listed as cards on the Future Buys tab. */
const BUY_STATUS = [['open', 'Open: still deciding'], ['bought', 'Bought'], ['passed', 'Passed']];
SCHEMAS.future_buys = {
  title: 'future buy', endpoint: 'future_buys',
  fields: [
    F('item', 'Deal name', 'text', { hint: 'e.g. Black Friday sale. Leave blank to name it after its items.' }),
    F('source', 'Source', 'select', { options: sourceOptions, allowNew: true }),
    F('items', 'Items in this deal', 'buyitems'),
    F('expires_on', 'Offer ends', 'date', { hint: 'The last day of the deal. Reminders start 7 days before.' }),
    F('link', 'Link to the ad or offer'),
    F('status', 'Status', 'select', { options: BUY_STATUS, blank: false }),
    F('images', 'Picture of the ad', 'images', { plain: true, hint: 'Upload a picture, add an image link, or paste a screenshot here with Ctrl+V. Uploads are shrunk to 1200 px and kept in the app\'s images folder.' }),
    F('notes', 'Notes', 'textarea'),
  ],
  columns: [['item', 'Deal'], ['source', 'Source', 'source'], ['expires_on', 'Ends', 'date'], ['status', 'Status'], ['notes', 'Notes']],
};
const BUY_MARKS = [['interested', 'Interested'], ['bought', 'Bought'], ['skip', 'Skip']];
const buyLineTotal = i => i.price == null ? null : i.price * (i.quantity || 1);
function buyItemRowHtml(i = {}) {
  const inp = (c, v, extra = '') => `<input type="text" data-c="${c}" value="${esc(v ?? '')}" ${extra}>`;
  return `<tr data-bi-row><td>${inp('item', i.item, 'list="dl-compounds" placeholder="GHK-Cu" aria-label="Item"')}<div class="bi-hint small muted" data-bi-hint></div></td>
    <td>${inp('dose_text', i.dose_text, 'placeholder="50mg" aria-label="Dose"')}</td>
    <td>${inp('pack_size', i.pack_size, 'placeholder="10" aria-label="Pack (vials per box)"')}</td>
    <td><input type="number" step="any" min="0" data-c="quantity" value="${esc(i.quantity ?? '')}" placeholder="1" aria-label="Quantity"></td>
    <td><input type="number" step="any" min="0" data-c="price" value="${esc(i.price ?? '')}" aria-label="Price each"></td>
    <td><select data-c="mark" aria-label="Interest">${BUY_MARKS.map(([v, l]) => `<option value="${v}" ${(i.mark || 'interested') === v ? 'selected' : ''}>${l}</option>`).join('')}</select></td>
    <td><button type="button" class="btn sm danger" data-bi-del aria-label="Remove item">×</button></td></tr>`;
}
function bindBuyItems(form) {
  const box = form.querySelector('[data-buy-items]');
  if (!box) return;
  const rows = box.querySelector('[data-bi-rows]');
  box.querySelector('[data-bi-add]').addEventListener('click', () => {
    rows.insertAdjacentHTML('beforeend', buyItemRowHtml());
    rows.lastElementChild.querySelector('input').focus();
  });
  rows.addEventListener('click', e => { if (e.target.closest('[data-bi-del]')) e.target.closest('tr').remove(); });
  // under each item: the last price paid for that compound, and how this price compares
  const check = async tr => {
    const v = c => tr.querySelector(`[data-c="${c}"]`).value.trim(), hint = tr.querySelector('[data-bi-hint]');
    const item = v('item');
    if (!item) { hint.textContent = ''; return; }
    const q = new URLSearchParams({ item, dose: v('dose_text'), pack: v('pack_size'), price: v('price') });
    let r;
    try { r = await api('GET', `price-check?${q}`); } catch { return; }
    if (v('item') !== item) return;  // typed on since
    hint.textContent = ''; hint.title = ''; hint.classList.remove('good');
    if (!r.compound_id) return;
    const last = r.last_paid;
    if (!last) { hint.textContent = `Not bought before`; return; }
    const key = last[r.basis] != null ? r.basis : 'per_unit';
    const per = key === 'per_amount' ? `/${amountLabel(last.amount_unit)}` : '/vial';
    let text = `Last paid ${fmtUnitPrice(last[key])}${per}`;
    const mine = r.quote[key];
    if (mine != null && last[key]) {
      const pct = Math.round((mine - last[key]) / last[key] * 100);
      text += ` · this ${fmtUnitPrice(mine)}${per}${pct ? `, ${Math.abs(pct)}% ${pct < 0 ? 'lower' : 'higher'}` : ', the same'}`;
      hint.classList.toggle('good', pct < 0);
    }
    hint.textContent = text;
    const low = r.lowest_paid;
    hint.title = `Last paid ${fmtDate(last.date)}${last.source ? ' at ' + last.source : ''}` + (low ? `. Lowest paid ${fmtUnitPrice(low[r.basis])}${per} (${fmtDate(low.date)})` : '');
  };
  const timers = new WeakMap();
  rows.addEventListener('input', e => {
    const tr = e.target.closest('[data-bi-row]');
    if (!tr) return;
    clearTimeout(timers.get(tr));
    timers.set(tr, setTimeout(() => check(tr), 350));
  });
  rows.querySelectorAll('[data-bi-row]').forEach(check);
  rows.addEventListener('keydown', e => {  // Enter in a line adds the next line instead of saving the form
    if (e.key !== 'Enter' || e.target.tagName !== 'INPUT') return;
    e.preventDefault();
    box.querySelector('[data-bi-add]').click();
  });
}
/* A dated journal entry that isn't a dose. */
SCHEMAS.journal_notes = {
  title: 'note', endpoint: 'journal_notes',
  fields: [
    F('noted_at', 'When', 'datetime'), F('kind', 'Kind', 'select', { options: NOTE_KINDS, blank: false }),
    F('compound', 'About a compound (optional)', 'text', { list: 'compounds' }), F('rating', 'Rating (optional)', 'select', { options: FEEL }),
    F('text', 'Note', 'textarea'),
  ],
  columns: [['noted_at', 'When', 'datetime'], ['kind', 'Kind', null, r => noteKindLabel(r.kind)], ['compound', 'Compound'],
    ['rating', 'Rating', null, r => feelText(r.rating)], ['text', 'Note']],
};
const noteKindLabel = k => (NOTE_KINDS.find(([v]) => v === k) || NOTE_KINDS[0])[1];
const DEFAULTS = {
  recons: () => ({ made_on: todayISO(), kind: 'injection', vial_unit: 'mg', dose_unit: 'mcg', syringe: 100, frequency: 'daily' }),
  doses: () => ({ taken_at: nowLocal(), unit: 'mg' }),
  journal_notes: () => ({ noted_at: nowLocal(), kind: 'note' }),
  protocols: () => ({ active: 1, frequency: 'daily', times_per_day: 1, interval_days: 1, start_date: todayISO(), dose_unit: 'mg' }),
  metrics: () => ({ recorded_on: todayISO(), kind: 'weight' }),
  orders: () => ({ order_date: todayISO(), quantity: 1 }),
  inventory: () => ({ used: 0 }),
  compounds: () => ({}),
  sources: () => ({}),
  experiences: () => ({ reported_on: todayISO(), source_type: 'forum' }),
  future_buys: () => ({ status: 'open' }),
};

/* ======================================================================= state & routing */
const TABS = ['dashboard', 'inventory', 'orders', 'buys', 'sources', 'compounds', 'protocols', 'journal', 'log', 'calculator', 'settings'];
const state = {
  tab: 'dashboard', sub: null, configured: false, cache: {}, tables: {}, summary: null,
  levelsHours: store.get('levelsHours', 168), siteWindow: store.get('siteWindow', '30'),
};
const tstate = t => (state.tables[t] ||= { q: '', sort: null, filter: 'all', cat: '' });

function route() {
  const [t, sub] = location.hash.slice(1).split('/');
  state.tab = TABS.includes(t) ? t : 'dashboard';
  state.sub = sub || null;
  if ($('#modal').open) $('#modal').close();
  document.querySelectorAll('.tabs button').forEach(b => b.setAttribute('aria-selected', String(b.dataset.tab === state.tab)));
  render();
}

/* Re-rendering the page you're on (after Pull one, a save, a delete…) keeps where you were: the page's scroll and
   each list's own scroll box. Switching tabs or pages starts at the top as usual. */
let renderedKey = null;
function scrollState(view) {
  return { y: scrollY, boxes: Object.fromEntries([...view.querySelectorAll('[id^="tbl-"] > .table-wrap')]
    .map(w => [w.parentElement.id, [w.scrollTop, w.scrollLeft]])) };
}
function restoreScroll(saved) {
  for (const [id, [top, left]] of Object.entries(saved.boxes)) {
    const w = document.getElementById(id)?.querySelector(':scope > .table-wrap');
    if (w) { w.scrollTop = top; w.scrollLeft = left; }
  }
  scrollTo(0, saved.y);
}
async function render() {
  const view = $('#view'), key = `${state.tab}/${state.sub || ''}`;
  if (!state.configured && state.tab !== 'calculator') { renderedKey = null; return renderSetup(view); }
  const saved = key === renderedKey ? scrollState(view) : null;
  try {
    await VIEWS[state.tab](view);
  } catch (e) {
    if (e.code === 'no_database') { state.configured = false; renderedKey = null; return renderSetup(view); }
    view.innerHTML = `<div class="card">Could not load this page: ${esc(e.message)}</div>`;
  }
  renderedKey = key;
  if (saved) restoreScroll(saved);
}

function afterChange() { state.cache = {}; render(); checkBuyReminders(); }
/* A list that shows its first `n` entries, with a Show more / Show fewer button for the rest. item(x) is an <li>'s
   inner HTML. */
const MORE_N = 5;
function moreList(items, item, n = MORE_N) {
  const extra = items.length - n;
  return `<ul class="list">${items.map((x, i) => `<li${i >= n ? ' hidden data-more-item' : ''}>${item(x)}</li>`).join('')}</ul>`
    + (extra > 0 ? `<button type="button" class="btn sm more-btn" data-action="more-toggle" data-more="${extra}" aria-expanded="false">Show ${extra} more</button>` : '');
}

async function loadRows(table) {
  if (!state.cache[table]) state.cache[table] = await api('GET', SCHEMAS[table].endpoint);
  if (table === 'orders' || table === 'inventory') await loadTestCopies();
  return state.cache[table];
}
async function ensureLookups() { await Promise.all([...['inventory', 'protocols', 'compounds', 'sources', 'orders'].map(loadRows), loadTestCopies()]); }
/* Saved copies of test links, by url (see "saved copies of tests" in app.py). */
async function loadTestCopies() {
  if (!state.cache.testCopies) {
    try { state.cache.testCopies = await api('GET', 'test-copies'); } catch { state.cache.testCopies = { items: [], total: 0, saved: 0, missing: 0 }; }
  }
  return state.cache.testCopies;
}
const testCopyItem = url => (state.cache.testCopies?.items || []).find(i => i.url === url) || { url, copy: null };

/* ======================================================================= database setup */
function dbFormHtml(path, suggested) {
  return `<form id="db-form" class="step" style="display:grid;gap:10px">
    <label class="field">Database file path<input type="text" name="path" value="${esc(path || suggested || '')}" required spellcheck="false"></label>
    <label class="check"><input type="checkbox" name="create" checked> Create it if it doesn't exist</label>
    <div><button class="btn primary">Use this database</button></div></form>`;
}
function bindDbForm() {
  $('#db-form').addEventListener('submit', async e => {
    e.preventDefault();
    const f = new FormData(e.target);
    try {
      const r = await api('POST', 'database', { path: f.get('path'), create: f.get('create') === 'on' });
      state.configured = true;
      state.cache = {};
      api('GET', 'state').then(showUpgradeNotice).catch(() => {});  // switching databases can trigger a backup too
      toast('Using ' + r.db_path);
      if (location.hash === '#dashboard') route(); else location.hash = '#dashboard';
    } catch (err) { toast(err.message, true); }
  });
}
async function renderSetup(view) {
  const s = await api('GET', 'state');
  view.innerHTML = `<div class="setup card"><h2>Choose a database file</h2>
    <p class="muted">Everything is stored in one SQLite file at a path you choose, for example on OneDrive or a USB drive.
    Pick an existing file or a new file name. You can change it later in Settings.</p>
    ${dbFormHtml(s.db_path, s.suggested_path)}</div>`;
  bindDbForm();
}

/* ======================================================================= charts */
function barChart(items, w = 440, h = 170) {
  const pad = { l: 44, r: 6, t: 8, b: 22 };
  const max = Math.max(1, ...items.map(i => i.value));
  const bw = (w - pad.l - pad.r) / items.length;
  const y = v => pad.t + (h - pad.t - pad.b) * (1 - v / max);
  const grid = [0, 0.5, 1].map(f => `<line class="grid" x1="${pad.l}" x2="${w - pad.r}" y1="${y(max * f)}" y2="${y(max * f)}"/>
    <text class="axis" x="${pad.l - 6}" y="${y(max * f) + 3}" text-anchor="end">${esc(moneyShort.format(max * f))}</text>`).join('');
  const bars = items.map((it, i) => `<rect class="bar" x="${pad.l + i * bw + bw * 0.18}" y="${y(it.value)}" width="${bw * 0.64}" height="${Math.max(0, y(0) - y(it.value))}" rx="3"><title>${esc(it.label)}: ${esc(fmtMoney(it.value))}</title></rect>
    ${items.length <= 12 || i % 2 === 0 ? `<text class="axis" x="${pad.l + i * bw + bw / 2}" y="${h - 6}" text-anchor="middle">${esc(it.label)}</text>` : ''}`).join('');
  return `<svg class="chart" viewBox="0 0 ${w} ${h}" role="img" aria-label="Bar chart">${grid}${bars}</svg>`;
}

function lineChart(data, w = 640, h = 220) {
  const pad = { l: 48, r: 10, t: 10, b: 24 };
  const x0 = parseLocal(data.start).getTime(), x1 = parseLocal(data.end).getTime();
  const max = Math.max(0.0001, ...data.series.flatMap(s => s.points.map(p => p[1]))) * 1.1;
  const x = t => pad.l + (w - pad.l - pad.r) * ((t - x0) / Math.max(1, x1 - x0));
  const y = v => pad.t + (h - pad.t - pad.b) * (1 - v / max);
  const spanH = (x1 - x0) / 3.6e6;
  const tick = t => new Date(t).toLocaleString(undefined, spanH <= 36 ? { hour: 'numeric' } : { month: 'short', day: 'numeric' });
  const grid = [0, 0.25, 0.5, 0.75, 1].map(f => `<line class="grid" x1="${pad.l}" x2="${w - pad.r}" y1="${y(max * f)}" y2="${y(max * f)}"/>
    <text class="axis" x="${pad.l - 6}" y="${y(max * f) + 3}" text-anchor="end">${esc(fmtNum(max * f))}</text>`).join('');
  const xt = [0, 0.25, 0.5, 0.75, 1].map(f => { const t = x0 + (x1 - x0) * f;
    return `<text class="axis" x="${x(t)}" y="${h - 6}" text-anchor="${f === 0 ? 'start' : f === 1 ? 'end' : 'middle'}">${esc(tick(t))}</text>`; }).join('');
  const lines = data.series.map((s, i) => {
    const d = s.points.map((p, j) => `${j ? 'L' : 'M'}${x(parseLocal(p[0]).getTime()).toFixed(1)},${y(p[1]).toFixed(1)}`).join('');
    const c = PALETTE[i % PALETTE.length];
    return `<path d="${d}" fill="none" stroke="${c}" stroke-width="2" stroke-linejoin="round"/>`;
  }).join('');
  const legend = data.series.map((s, i) => {
    const now = s.points[s.points.length - 1][1];
    return `<span><i style="background:${PALETTE[i % PALETTE.length]}"></i>${esc(s.compound)}: ${esc(fmtNum(now))} ${esc(s.unit)} now (t½ ${esc(fmtNum(s.half_life_hours))} h)</span>`;
  }).join('');
  return `<svg class="chart" viewBox="0 0 ${w} ${h}" role="img" aria-label="Estimated active levels">${grid}${xt}${lines}</svg><div class="legend">${legend}</div>`;
}

function sparkline(values, w = 160, h = 34) {
  if (values.length < 2) return '<svg viewBox="0 0 160 34" aria-hidden="true"></svg>';
  const min = Math.min(...values), max = Math.max(...values), span = max - min || 1;
  const d = values.map((v, i) => `${i ? 'L' : 'M'}${(i / (values.length - 1) * (w - 4) + 2).toFixed(1)},${(h - 3 - (v - min) / span * (h - 6)).toFixed(1)}`).join('');
  return `<svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" aria-hidden="true"><path d="${d}" fill="none" stroke="var(--accent)" stroke-width="2" vector-effect="non-scaling-stroke"/></svg>`;
}

/* ======================================================================= body map */
const FIGURE = `
  <ellipse class="shape" cx="60" cy="22" rx="12" ry="14"/>
  <rect class="shape" x="54" y="34" width="12" height="10" rx="3"/>
  <path class="shape" d="M38 47 Q60 41 82 47 L86 100 Q84 128 80 144 L40 144 Q36 128 34 100 Z"/>
  <path class="shape" d="M37 49 Q27 53 25 70 L19 128 Q18 136 23 137 Q27 137 28 129 L37 80 Z"/>
  <path class="shape" d="M83 49 Q93 53 95 70 L101 128 Q102 136 97 137 Q93 137 92 129 L83 80 Z"/>
  <path class="shape" d="M40 142 L59 142 L57 210 L55 262 Q54 271 47 271 Q41 270 44 260 L41 210 Q37 176 40 142 Z"/>
  <path class="shape" d="M61 142 L80 142 Q83 176 79 210 L76 260 Q79 270 73 271 Q66 271 65 262 L63 210 Z"/>`;
function bodyMapHtml(counts) {
  const max = Math.max(1, ...Object.values(counts));
  const figure = (sites, label) => `<svg viewBox="0 0 120 290" role="group" aria-label="${label} injection sites">${FIGURE}
    ${sites.map(([name, cx, cy]) => {
      const n = counts[name] || 0;
      const op = n ? 0.3 + 0.7 * (n / max) : 0.14;
      return `<circle class="site" data-action="site" data-site="${esc(name)}" cx="${cx}" cy="${cy}" r="7" fill="var(--accent)" fill-opacity="${op.toFixed(2)}" tabindex="0" role="button" aria-label="${esc(name)}: ${n} doses"><title>${esc(name)}: ${n} dose${n === 1 ? '' : 's'}</title></circle>`;
    }).join('')}<text class="label" x="60" y="287">${label}</text></svg>`;
  return `<div class="bodymap">${figure(SITES.front, 'Front')}${figure(SITES.back, 'Back')}</div>`;
}

/* ======================================================================= journal
   Doses (with route, where, how it went) and notes, day by day. The Dashboard's Dose diary shows the latest few. */
const INJECTION_ROUTES = ['subq', 'im'];
const SITE_NAMES = new Set(ALL_SITES.map(([n]) => n));
const isInjection = d => SITE_NAMES.has(d.site) && (!d.route || INJECTION_ROUTES.includes(d.route));
function siteCounts(doses, days) {
  const since = Date.now() - Number(days) * 864e5, out = {};
  for (const d of doses) if (isInjection(d) && parseLocal(d.taken_at).getTime() >= since) out[d.site] = (out[d.site] || 0) + 1;
  return out;
}
function lastUsedSites(doses) {
  const out = {};
  for (const d of doses) if (isInjection(d) && (!out[d.site] || d.taken_at > out[d.site])) out[d.site] = d.taken_at;
  return out;
}
const daysAgo = iso => {
  const d = parseLocal(iso), t = new Date(); t.setHours(0, 0, 0, 0); d.setHours(0, 0, 0, 0);
  const n = Math.round((t - d) / 864e5);
  return n <= 0 ? 'today' : n === 1 ? 'yesterday' : `${n} days ago`;
};
function dayLabel(day) {
  const d = parseLocal(day), t = new Date(); t.setHours(0, 0, 0, 0);
  const n = Math.round((t - d) / 864e5);
  if (n === 0) return 'Today';
  if (n === 1) return 'Yesterday';
  return d.toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric', ...(d.getFullYear() !== t.getFullYear() ? { year: 'numeric' } : {}) });
}
const timeOf = iso => (iso || '').length > 10 ? parseLocal(iso).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }) : '';
function journalEntries(doses, notes) {
  return [...doses.map(d => ({ at: d.taken_at, dose: d })), ...notes.map(n => ({ at: n.noted_at, note: n }))]
    .filter(e => e.at).sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0));
}
function journalItemHtml(e) {
  const clip = (t, n = 220) => (t && t.length > n ? t.slice(0, n - 1) + '…' : t || '');
  if (e.dose) {
    const d = e.dose;
    const meta = [d.route ? routeShort(d.route) : '', d.site, d.feel ? `<span class="jr-feel" title="How it went: ${d.feel} of 5">${feelText(d.feel)}</span>` : '']
      .filter(Boolean);
    return `<li class="jr-item" data-action="edit" data-table="doses" data-id="${d.id}" tabindex="0">
      <span class="jr-time">${esc(timeOf(d.taken_at))}</span><div class="jr-body">
      <div class="title">${esc(d.compound)} ${esc(fmtNum(d.amount))} ${esc(d.unit || '')}</div>
      ${meta.length ? `<div class="muted small">${meta.map(m => m.startsWith('<span') ? m : esc(m)).join(' · ')}</div>` : ''}
      ${d.effects ? `<div class="small">Effects: ${esc(clip(d.effects))}</div>` : ''}
      ${d.side_effects ? `<div class="small jr-side-fx">Side effects: ${esc(clip(d.side_effects))}</div>` : ''}
      ${d.notes ? `<div class="small muted">${esc(clip(d.notes))}</div>` : ''}</div></li>`;
  }
  const n = e.note;
  return `<li class="jr-item jr-note" data-action="edit" data-table="journal_notes" data-id="${n.id}" tabindex="0">
    <span class="jr-time">${esc(timeOf(n.noted_at))}</span><div class="jr-body">
    <div class="title"><span class="badge">${esc(noteKindLabel(n.kind))}</span>${n.compound ? ` ${esc(n.compound)}` : ''}${n.rating ? ` <span class="jr-feel">${feelText(n.rating)}</span>` : ''}</div>
    ${n.text ? `<div class="small">${esc(clip(n.text, 400))}</div>` : ''}</div></li>`;
}
function journalDaysHtml(entries) {
  const days = new Map();
  for (const e of entries) {
    const k = e.at.slice(0, 10);
    if (!days.has(k)) days.set(k, []);
    days.get(k).push(e);
  }
  return [...days].map(([day, list]) => `<div class="jr-day"><div class="eyebrow">${esc(dayLabel(day))}</div>
    <ul class="list jr-list">${list.map(journalItemHtml).join('')}</ul></div>`).join('');
}
function doseDiaryHtml(doses = [], notes = []) {
  const entries = journalEntries(doses, notes).slice(0, 8);
  if (!entries.length) return '<div class="empty">Nothing recorded yet. <strong>Record dose</strong> adds one; the Journal keeps notes too.</div>';
  return `<div class="jr-diary">${journalDaysHtml(entries)}</div>`;
}
function rotationHtml(doses) {
  const last = lastUsedSites(doses);
  const order = ALL_SITES.map(([n]) => n).sort((a, b) => (last[a] || '').localeCompare(last[b] || ''));
  return `<div class="small"><strong>Rest longest:</strong> ${order.slice(0, 3).map(n => `${esc(n)} <span class="muted">(${last[n] ? esc(daysAgo(last[n])) : 'never'})</span>`).join(', ')}</div>`;
}
async function journalView(view) {
  await Promise.all([loadRows('doses'), loadRows('journal_notes'), loadRows('compounds')]);
  const js = state.journal ||= { compound: '', route: '', days: 30 };
  const doses = state.cache.doses, notes = state.cache.journal_notes;
  const names = [...new Set([...doses.map(d => d.compound), ...notes.map(n => n.compound)].filter(Boolean))].sort((a, b) => a.localeCompare(b));
  const injections = doses.filter(isInjection);
  view.innerHTML = `<div class="card-head"><h2 style="margin:0;font-size:17px">Journal</h2>
      <span class="muted small">Your doses and notes, day by day. Click an entry to edit it.</span></div>
    <div class="toolbar">
      <select data-jr="compound" aria-label="Compound"><option value="">All compounds</option>${names.map(n => `<option ${n === js.compound ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select>
      <select data-jr="route" aria-label="Route"><option value="">All routes</option>${ROUTES.map(([v, l]) => `<option value="${v}" ${v === js.route ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>
      <span class="spacer"></span><button class="btn" data-action="add" data-table="journal_notes">Add note</button>
      <button class="btn primary" data-action="add" data-table="doses">Record dose</button></div>
    <div class="jr-layout"><div id="jr-days"></div>
      ${injections.length ? `<aside><section class="card"><div class="card-head"><h2>Injection sites</h2>${seg('site-window', [['30', '30 days'], ['90', '90 days'], ['365', '1 year']], state.siteWindow)}</div>
        <div id="bodymap">${bodyMapHtml(siteCounts(doses, state.siteWindow))}</div>
        <p class="muted small" style="text-align:center;margin:8px 0">Click a site to record a dose there. Darker means used more often.</p>
        ${rotationHtml(doses)}</section></aside>` : ''}</div>`;
  const draw = () => {
    const key = s => String(s || '').toLowerCase();
    let list = journalEntries(doses, notes);
    if (js.compound) list = list.filter(e => key(e.dose?.compound ?? e.note.compound) === key(js.compound));
    if (js.route) list = list.filter(e => e.dose && e.dose.route === js.route);
    const since = new Date(); since.setDate(since.getDate() - js.days + 1);
    const cut = `${since.getFullYear()}-${String(since.getMonth() + 1).padStart(2, '0')}-${String(since.getDate()).padStart(2, '0')}`;
    const shown = list.filter(e => e.at.slice(0, 10) >= cut);
    const older = list.length - shown.length;
    $('#jr-days').innerHTML = (shown.length ? journalDaysHtml(shown)
      : `<div class="empty">${list.length ? `Nothing in the last ${js.days} days.` : 'Nothing recorded yet. Record dose adds a dose; Add note keeps anything else: mood, sleep, energy, a symptom.'}</div>`)
      + (older ? `<button type="button" class="btn sm" data-jr-more>Show older (${older} more)</button>` : '');
  };
  draw();
  view.querySelectorAll('[data-jr]').forEach(sel => sel.addEventListener('change', () => { js[sel.dataset.jr] = sel.value; draw(); }));
  view.addEventListener('click', e => { if (e.target.closest('[data-jr-more]')) { js.days += 30; draw(); } });
}

/* Record dose: the route decides what "Where" offers; the compound fills in the route, amount and unit. */
const WHERE = {
  nasal: ['Left nostril', 'Right nostril', 'Both nostrils'], ophthalmic: ['Left eye', 'Right eye', 'Both eyes'],
  oral: ['With food', 'Fasted', 'Before bed'], sublingual: ['With food', 'Fasted', 'Before bed'],
  topical: ['Face', 'Scalp', 'Neck', 'Arm L', 'Arm R', 'Abdomen', 'Back', 'Thigh L', 'Thigh R'],
  transdermal: ['Arm L', 'Arm R', 'Abdomen', 'Back', 'Thigh L', 'Thigh R'], iv: ['Arm L', 'Arm R', 'Hand L', 'Hand R'],
};
async function bindDoseForm(form, id) {
  const box = form.querySelector('[data-where]');
  if (!box) return;
  try { await loadRows('doses'); } catch { /* last-used hints are a convenience */ }
  const hidden = box.querySelector('input[type=hidden]'), body = box.querySelector('[data-where-body]');
  const route = form.elements.namedItem('route'), compound = form.elements.namedItem('compound');
  const last = lastUsedSites(state.cache.doses || []);
  let routeTouched = !!id || !!route.value;
  const render = () => {
    const r = route.value, cur = hidden.value;
    if (!r || INJECTION_ROUTES.includes(r)) {
      const counts = siteCounts(state.cache.doses || [], 90);
      const map = bodyMapHtml(counts).replaceAll('data-action="site"', 'data-where-site');
      const rest = ALL_SITES.map(([n]) => n).sort((a, b) => (last[a] || '').localeCompare(last[b] || ''))[0];
      body.innerHTML = `<div class="where-map">${map}</div>
        <div class="choice"><select data-where-select aria-label="Injection site"><option value="">${r ? 'Choose a site' : 'No site'}</option>${ALL_SITES.map(([n]) =>
          `<option ${n === cur ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select>
          <span class="muted small" data-where-last></span></div>
        ${rest ? `<div class="small muted">Rested longest: <button type="button" class="linklike" data-where-pick="${esc(rest)}">${esc(rest)}</button> (${last[rest] ? esc(daysAgo(last[rest])) : 'never used'})</div>` : ''}`;
      body.querySelectorAll('[data-where-site]').forEach(c => c.classList.toggle('picked', c.dataset.site === cur));
      const lastBox = body.querySelector('[data-where-last]');
      lastBox.textContent = cur ? (last[cur] ? `last used ${daysAgo(last[cur])}` : 'not used before') : '';
      return;
    }
    const opts = WHERE[r] || [];
    body.innerHTML = `${opts.length ? `<div class="choice" role="group" aria-label="Where">${opts.map(o =>
        `<button type="button" class="btn sm" data-where-opt="${esc(o)}" aria-pressed="${String(o === cur)}">${esc(o)}</button>`).join('')}</div>` : ''}
      <input type="text" data-where-text value="${esc(opts.includes(cur) ? '' : cur)}" placeholder="${opts.length ? 'Or describe it' : 'Where or how (optional)'}" aria-label="Where">`;
  };
  const set = v => { hidden.value = v; render(); };
  body.addEventListener('click', e => {
    const site = e.target.closest('[data-where-site]'), opt = e.target.closest('[data-where-opt]'), pick = e.target.closest('[data-where-pick]');
    if (site) set(site.dataset.site === hidden.value ? '' : site.dataset.site);
    else if (opt) set(opt.dataset.whereOpt === hidden.value ? '' : opt.dataset.whereOpt);
    else if (pick) set(pick.dataset.wherePick);
  });
  body.addEventListener('keydown', e => {
    if (e.key === 'Enter' && e.target.matches('[data-where-text]')) e.preventDefault();  // doesn't save the form
  });
  body.addEventListener('change', e => { if (e.target.matches('[data-where-select]')) set(e.target.value); });
  body.addEventListener('input', e => { if (e.target.matches('[data-where-text]')) { hidden.value = e.target.value.trim(); body.querySelectorAll('[data-where-opt]').forEach(b => b.setAttribute('aria-pressed', 'false')); } });
  route.addEventListener('change', () => { routeTouched = true; render(); });
  // a new dose: the compound's active protocol (or the compound) gives the route, and the protocol the amount and unit
  compound.addEventListener('change', () => {
    if (id) return;
    const k = compound.value.trim().toLowerCase();
    const p = (state.cache.protocols || []).find(x => x.active && String(x.compound || '').toLowerCase() === k);
    const c = (state.cache.compounds || []).find(x => x.name.toLowerCase() === k || aliasList(x).some(a => a.toLowerCase() === k));
    if (!routeTouched && (p?.route || c?.route)) { route.value = p?.route || c.route; render(); }
    if (p && !form.elements.namedItem('amount').value && p.dose_amount != null) {
      form.elements.namedItem('amount').value = p.dose_amount;
      if (p.dose_unit) form.elements.namedItem('unit').value = p.dose_unit;
      const pid = form.elements.namedItem('protocol_id');
      if (pid && !pid.value) pid.value = String(p.id);
    }
  });
  render();
}

/* ======================================================================= dashboard */
const statCard = (label, value, sub, href) =>
  `<a class="card stat" href="${href}"><div class="eyebrow">${esc(label)}</div><div class="value">${esc(value)}</div><div class="sub">${esc(sub)}</div></a>`;
const seg = (name, options, current) => `<div class="seg" role="group">${options.map(([v, l]) =>
  `<button type="button" data-seg="${esc(name)}" data-value="${esc(v)}" aria-pressed="${String(String(v) === String(current))}">${esc(l)}</button>`).join('')}</div>`;

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
}

function scheduleHtml(items) {
  if (!items.length) return `<div class="empty">Nothing scheduled today. <a href="#protocols">Add a protocol</a></div>`;
  return `<ul class="list">${items.map(p => {
    const done = p.taken_today >= p.expected_today;
    return `<li><div><div class="title">${esc(p.compound)} ${p.dose_amount != null ? esc(fmtNum(p.dose_amount) + ' ' + (p.dose_unit || '')) : ''}</div>
      <div class="muted small">${esc([p.time_of_day, describeSchedule(p)].filter(Boolean).join(' · '))}</div></div>
      <div style="display:flex;gap:8px;align-items:center"><span class="badge ${done ? 'ok' : 'warn'}">${p.taken_today}/${p.expected_today}</span>
      <button class="btn sm" data-action="log-protocol" data-id="${p.id}">Log</button></div></li>`;
  }).join('')}</ul>`;
}

function attentionHtml(s) {
  const a = s.attention;
  const group = (title, rows, fn) => rows.length ? `<div class="eyebrow" style="margin:10px 0 2px">${esc(title)}</div><ul class="list">${rows.map(fn).join('')}</ul>` : '';
  const html = group(`Deals ending soon (${a.ending_soon.length})`, a.ending_soon, r =>
      `<li><div><div class="title">${esc(r.item)}</div><div class="muted small">${esc([daysLeftText(r.days_left), r.source, r.items.join(', ')].filter(Boolean).join(' · '))}</div></div>
       <button class="btn sm" data-action="edit" data-table="future_buys" data-id="${r.id}">Open</button></li>`)
    + group(`Awaiting delivery (${s.counts.orders_not_received})`, a.not_received, r =>
      `<li><div><div class="title">${esc(r.product)} ${esc(r.dose_text || '')}</div><div class="muted small">${esc(fmtDate(r.order_date))} · ${esc(r.source || '')}</div></div>
       <button class="btn sm" data-action="order-card" data-id="${r.id}">Open</button></li>`)
    + group(`Received, not in inventory (${s.counts.orders_not_inventoried})`, a.not_inventoried, r =>
      `<li><div><div class="title">${esc(r.product)} ${esc(r.dose_text || '')}</div><div class="muted small">${esc(fmtDate(r.order_date))} · ${esc(r.source || '')}</div></div>
       <button class="btn sm" data-action="to-inventory" data-id="${r.id}">→ Inventory</button></li>`)
    + group('Low stock (1 or fewer)', a.low_stock, r =>
      `<li><div><div class="title">${esc(r.item)} ${esc(fmtNum(r.strength))}${esc(r.unit || '')}</div><div class="muted small">${esc(r.source || '')}</div></div>
       <span class="badge ${r.on_hand_count > 0 ? 'warn' : 'danger'}">${esc(fmtNum(r.on_hand_count))} left</span></li>`);
  return html || '<div class="empty">All caught up.</div>';
}

function sourcesHtml(rows) {
  if (!rows.length) return '<div class="empty">No priced orders yet.</div>';
  const max = Math.max(...rows.map(r => r.total));
  return `<ul class="list">${rows.map(r => `<li style="display:grid;grid-template-columns:1fr auto;gap:4px">
    <span>${esc(r.source)} <span class="muted small">· ${r.orders} order${r.orders === 1 ? '' : 's'}</span></span><strong>${esc(fmtMoney(r.total))}</strong>
    <span style="grid-column:1/-1;height:5px;border-radius:3px;background:var(--surface-2)"><span style="display:block;height:100%;width:${(r.total / max * 100).toFixed(1)}%;background:var(--accent);border-radius:3px"></span></span></li>`).join('')}</ul>`;
}

function metricsHtml(metrics) {
  const shown = METRIC_KINDS.filter(([k]) => (metrics[k] || []).length).slice(0, 8);
  if (!shown.length) return '<div class="empty">No body metrics yet. Add one, or connect Withings in Settings.</div>';
  return shown.map(([k, label]) => {
    const rows = metrics[k] || [];
    const last = rows[rows.length - 1];
    return `<div class="metric-row"><span>${esc(label)}</span>${sparkline(rows.map(r => r.value))}
      <span style="text-align:right">${last ? `<strong>${esc(fmtNum(last.value))}</strong> <span class="muted small">${esc(last.unit || '')}</span>` : '<span class="muted small">No data</span>'}</span></div>`;
  }).join('');
}


async function loadLevels() {
  const box = $('#levels');
  if (!box) return;
  try {
    const r = await api('GET', `levels?hours=${state.levelsHours}`);
    const missing = r.missing_half_life.length
      ? `<p class="muted small">No half-life set for: ${esc(r.missing_half_life.join(', '))}. Add one on the <a href="#compounds">Compounds</a> tab.</p>` : '';
    box.innerHTML = r.series.length
      ? lineChart(r) + `<p class="muted small">Rough estimate: each dose decays by its half-life. Not a medical measurement.</p>` + missing
      : `<div class="empty">No doses in this window for compounds with a half-life set.</div>${missing}`;
  } catch (e) { box.textContent = e.message; }
}

const VIEWS = {};
VIEWS.journal = journalView;
VIEWS.dashboard = async view => {
  const s = await api('GET', 'summary');
  state.summary = s;
  const c = s.counts;
  const today = new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });
  view.innerHTML = `<div class="dash"><div class="col">
    <section class="hero"><div class="eyebrow">${esc(today)}</div><h1>${greeting()}</h1>
      <p>${c.doses_7d} dose${c.doses_7d === 1 ? '' : 's'} logged in the last 7 days · ${c.compounds_in_stock} compound${c.compounds_in_stock === 1 ? '' : 's'} in stock</p></section>
    <section class="card"><div class="card-head"><h2>Today's schedule</h2><a class="btn sm" href="#protocols">Protocols</a></div>${scheduleHtml(s.schedule)}</section>
    <section class="card"><div class="card-head"><h2>Dose diary</h2><span class="choice"><a class="btn sm" href="#journal">Journal</a>
      <button class="btn sm primary" data-action="add" data-table="doses">Record dose</button></span></div>${doseDiaryHtml(s.recent_doses, s.recent_notes)}</section>
    <section class="card"><div class="card-head"><h2>Active levels <span class="muted small">(estimate)</span></h2>
      ${seg('levels-hours', [['24', '24 hours'], ['168', '7 days'], ['720', '30 days']], state.levelsHours)}</div><div id="levels" class="muted">Loading…</div></section>
    <section class="card"><div class="card-head"><h2>Body metrics</h2><button class="btn sm" data-action="add" data-table="metrics">Add</button></div>${metricsHtml(s.metrics)}</section>
  </div><div class="col">
    <div class="stats">
      ${statCard('Protocols', c.protocols_active, c.protocols_active ? 'active' : 'No protocols yet', '#protocols')}
      ${statCard('Inventory', c.inventory_in_stock, `in stock · ${c.inventory_rows} tracked`, '#inventory')}
      ${statCard('In transit', c.orders_not_received, `${c.orders} orders total`, '#orders')}
      ${statCard('Spend this year', fmtMoney(s.spend.this_year), `${fmtMoney(s.spend.last_30_days)} last 30 days`, '#orders')}
    </div>
    <section class="card"><div class="card-head"><h2>Needs attention</h2></div>${attentionHtml(s)}</section>
    <section class="card"><div class="card-head"><h2>Spend by month</h2><span class="muted small">${esc(fmtMoney(s.spend.all_time))} all time</span></div>
      ${barChart(s.spend.by_month.map(m => ({ label: monthLabel(m.month), value: m.total })))}
      ${c.orders_unknown_price ? `<p class="muted small">${c.orders_unknown_price} order${c.orders_unknown_price === 1 ? ' has' : 's have'} no price and ${c.orders_unknown_price === 1 ? "isn't" : "aren't"} counted.</p>` : ''}</section>
    <section class="card"><div class="card-head"><h2>Top sources by spend</h2></div>${sourcesHtml(s.spend.by_source)}</section>
  </div></div>`;
  loadLevels();
};

/* ======================================================================= tables */
function cmp(a, b) {
  const an = a === null || a === undefined || a === '', bn = b === null || b === undefined || b === '';
  if (an || bn) return an && bn ? 0 : an ? 1 : -1;
  if (typeof a === 'number' && typeof b === 'number') return a - b;
  return String(a).localeCompare(String(b), undefined, { numeric: true, sensitivity: 'base' });
}
const colValue = (r, [k, , , fn]) => fn ? fn(r) : r[k];
// Item / Product cells link to the compound they name (compound_id from the server); Source / Maker cells to the
// source on the Sources tab. Clicking elsewhere in the row still opens its edit form (links are left to the browser).
function cell(v, kind, r = {}) {
  switch (kind) {
    case 'num': return `<td class="num">${esc(fmtNum(v))}</td>`;
    case 'money': return `<td class="num">${esc(fmtMoney(v))}</td>`;
    case 'date': return `<td class="nowrap">${esc(fmtDate(v))}</td>`;
    case 'datetime': return `<td class="nowrap">${esc(fmtDateTime(v))}</td>`;
    case 'bool': return `<td>${v ? '<span class="badge ok">Yes</span>' : '<span class="badge">No</span>'}</td>`;
    case 'links': return `<td>${linksHtml(v)}</td>`;
    case 'tests': {
      const urls = allLinks(v).map(l => l.url), saved = urls.filter(u => testCopyItem(u).copy).length;
      return `<td>${linksHtml(v)}${saved ? `<span class="tc-mark" title="${saved === urls.length ? 'A copy is saved on this computer' : `${saved} of ${urls.length} tests have a saved copy`}" aria-label="saved copy">📄</span>` : ''}</td>`;
    }
    case 'review': return `<td>${v ? '<span class="badge warn">New: review</span>' : ''}</td>`;
    case 'icon': return `<td class="icon-cell"><span class="src-icon">${iconHtml(v)}</span></td>`;
    case 'source': {
      const src = findSource(v);
      const icon = src?.icon ? `<span class="src-icon sm">${iconHtml(src.icon)}</span> ` : '';
      return `<td>${icon}${src ? `<a class="cell-link" href="#sources/${src.id}" title="Show ${esc(src.name)} on the Sources tab">${esc(v)}</a>` : esc(v)}</td>`;
    }
    case 'compound': return `<td>${r.compound_id && v
      ? `<a class="cell-link" href="#compounds/${r.compound_id}" title="Open the compound">${esc(v)}</a>` : esc(v)}</td>`;
    default: return `<td>${esc(v)}</td>`;
  }
}
function tableHtml(table) {
  const sch = SCHEMAS[table], ts = tstate(table), rows = (state.cache[table] || []).filter(r => !sch.hide?.(r));
  let list = rows;
  if (ts.q) {
    const q = ts.q.toLowerCase();
    list = list.filter(r => sch.columns.some(c => c[2] !== 'icon' && String(colValue(r, c) ?? '').toLowerCase().includes(q))
      || ['notes', 'tracking', 'gb_name', 'transaction_id'].some(k => String(r[k] ?? '').toLowerCase().includes(q)));
  }
  const filter = sch.filters?.find(f => f[0] === ts.filter);
  if (filter?.[2]) list = list.filter(filter[2]);
  if (sch.categoryFilter && ts.cat) list = list.filter(r => catList(r).includes(ts.cat));
  if (ts.sort) {
    const col = sch.columns.find(c => c[0] === ts.sort.k);
    list = [...list].sort((a, b) => cmp(colValue(a, col), colValue(b, col)) * ts.sort.dir);
  }
  const head = sch.columns.map(([k, l]) =>
    `<th data-sort="${k}" data-table="${table}" aria-sort="${ts.sort?.k === k ? (ts.sort.dir > 0 ? 'ascending' : 'descending') : 'none'}">${esc(l)}</th>`).join('')
    + (sch.rowActions ? '<th aria-label="Actions"></th>' : '');
  const focus = state.tab === table && state.sub ? String(state.sub) : '';  // #sources/12 highlights that row
  const rowHtml = (r, cls = '', hidden = false) => {
    const classes = [cls, String(r.id) === focus ? 'row-focus' : ''].filter(Boolean).join(' ');
    return `<tr data-action="${sch.rowAction || 'edit'}" data-table="${table}" data-id="${r.id}"${classes ? ` class="${classes}"` : ''}${hidden ? ' hidden' : ''}>${sch.columns.map(c =>
      c[3] ? `<td>${esc(c[3](r))}</td>` : cell(r[c[0]], c[2], r)).join('')}${sch.rowActions ? `<td class="actions">${sch.rowActions(r)}</td>` : ''}</tr>`;
  };
  const body = sch.groupBy ? groupedRows(table, sch, ts, list, rowHtml, focus) : list.map(r => rowHtml(r)).join('');
  return `<div class="table-wrap"><table><thead><tr>${head}</tr></thead><tbody>${body
    || `<tr><td colspan="99" class="empty">${rows.length ? 'No records match.' : 'No records yet.'}</td></tr>`}</tbody></table></div>
    <p class="muted small">${list.length} of ${rows.length} shown</p>`;
}
// Rows with the same groupBy key (e.g. inventory lots of one compound) become one summary row: totals for groupSum
// columns, the value where every lot agrees, blank where they differ. Clicking it shows or hides the lots. A lone row
// stays a plain row; a search, or a focused row, opens its group.
function groupedRows(table, sch, ts, list, rowHtml, focus) {
  const groups = new Map();
  for (const r of list) {
    const k = sch.groupBy(r);
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(r);
  }
  ts.open ||= {};
  return [...groups].map(([k, rows]) => {
    if (rows.length < 2) return rowHtml(rows[0]);
    const open = !!ts.open[k] || !!ts.q || rows.some(r => String(r.id) === focus);
    const same = key => rows.every(r => (r[key] ?? '') === (rows[0][key] ?? ''));
    const sum = key => rows.reduce((t, r) => t + (Number(r[key]) || 0), 0);
    const first = rows[0];
    const cells = sch.columns.map((c, i) => {
      const [key, , kind] = c;
      if (i === 0) {
        const name = kind === 'compound' && first.compound_id
          ? `<a class="cell-link" href="#compounds/${first.compound_id}" title="Open the compound">${esc(first[key])}</a>` : esc(first[key]);
        return `<td><span class="group-caret" aria-hidden="true">${open ? '▾' : '▸'}</span> ${name} <span class="badge">${rows.length} lots</span></td>`;
      }
      // a dose total only adds up when every lot uses the same unit
      if (sch.groupSum?.includes(key) && (key !== 'on_hand_amount' || same('unit'))) {
        return rows.some(r => r[key] != null) ? cell(sum(key), 'num') : '<td></td>';
      }
      return same(key) && !c[3] ? cell(first[key], kind, first) : '<td></td>';
    }).join('');
    return `<tr class="group-row" data-action="toggle-group" data-table="${table}" data-group="${esc(k)}" aria-expanded="${open}"
        title="${open ? 'Hide' : 'Show'} the ${rows.length} lots">${cells}${sch.rowActions ? '<td></td>' : ''}</tr>`
      + rows.map(r => rowHtml(r, 'group-child', !open)).join('');
  }).join('');
}
const pullTitle = r => r.per_unit
  ? `Pull one strip (${fmtNum(r.per_unit)} pills): Used +1, On hand −1`
  : 'Pull one vial: Used +1, On hand −1';
/* Redraw one list. keepScroll (opening or closing a group) stays where you were; a new search, filter or sort starts at the top. */
const refreshTable = (table, keepScroll = false) => {
  const box = document.getElementById('tbl-' + table);
  if (!box) return;
  const w = box.querySelector(':scope > .table-wrap'), pos = keepScroll && w ? [w.scrollTop, w.scrollLeft] : null;
  box.innerHTML = tableHtml(table);
  const n = box.querySelector(':scope > .table-wrap');
  if (pos && n) { n.scrollTop = pos[0]; n.scrollLeft = pos[1]; }
};

async function tablePage(view, sections) {
  await Promise.all(sections.map(s => loadRows(s.table)));
  if (sections.some(s => ['protocols', 'doses', 'orders'].includes(s.table))) await ensureLookups();
  if (sections.some(s => s.table === 'sources')) await loadRows('orders');
  if (sections.some(s => ['inventory', 'orders'].includes(s.table))) await loadRows('sources');  // Source / Maker links
  view.innerHTML = sections.map(s => {
    const sch = SCHEMAS[s.table], ts = tstate(s.table);
    return `<section style="margin-bottom:28px">
      ${s.heading ? `<div class="card-head"><h2 style="margin:0;font-size:17px">${esc(s.heading)}</h2>${s.sub ? `<span class="muted small">${esc(s.sub)}</span>` : ''}</div>` : ''}
      <div class="toolbar"><input type="text" placeholder="Search…" data-search="${s.table}" value="${esc(ts.q)}" aria-label="Search ${esc(s.table)}">
        ${sch.filters ? seg('filter:' + s.table, sch.filters.map(f => [f[0], f[1]]), ts.filter) : ''}
        ${sch.categoryFilter ? `<div class="cat-filter">${seg('cat:' + s.table, [['', 'All categories'],
          ...RESEARCH_CATEGORIES.map(([code, label, icon]) => [code, `${icon} ${label} (${(state.cache[s.table] || []).filter(r => catList(r).includes(code)).length})`])], ts.cat)}</div>` : ''}
        <span class="spacer"></span>${IMPORTABLE.includes(s.table) ? `<label class="btn" title="Import a CSV export of your spreadsheet">Import CSV<input type="file" accept=".csv,text/csv" data-import="${s.table}" hidden></label>` : ''}
        <a class="btn" href="/api/export/${s.table}.csv">Export CSV</a>
        <button class="btn primary" data-action="add" data-table="${s.table}">Add ${esc(sch.title)}</button></div>
      <div id="tbl-${s.table}">${tableHtml(s.table)}</div></section>`;
  }).join('');
}

VIEWS.inventory = view => tablePage(view, [{ table: 'inventory', heading: 'Inventory', sub: 'Click a row for its card (quick reference, test QR code, Edit), the item to open its compound, or a source or maker to see it on the Sources tab. “Pull one” uses one vial, or one strip of pills. Lots of the same compound are grouped: click the group to show them.' }]);
VIEWS.orders = view => tablePage(view, [{ table: 'orders', heading: 'Orders', sub: 'Click a row for its card (quick reference, test QR code, Edit), the product to open its compound, or a source or maker to see it on the Sources tab. “→ Inventory” creates an inventory row from the order.' }]);
VIEWS.sources = async view => {
  await tablePage(view, [{ table: 'sources', heading: 'Sources',
    sub: 'Vendors, group buys and makers. Click a row for its card: its orders, inventory and a QR code for its link (Edit is there). These fill the Source and Maker drop-downs on orders; renaming one updates its orders.' }]);
  view.querySelector('tr.row-focus')?.scrollIntoView({ block: 'center' });  // arrived from a Source / Maker link
};
/* ======================================================================= future buys
   Cards, soonest-ending first. Bought, passed and ended ones fold away under Closed. */
const BUY_SOON_DAYS = 7;
function daysLeft(iso) {  // whole days from today to a YYYY-MM-DD date (local time); null without one
  if (!iso) return null;
  const [y, m, d] = String(iso).split('-').map(Number), today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.round((new Date(y, m - 1, d) - today) / 86400000);
}
const buyClosed = r => r.status !== 'open' || (daysLeft(r.expires_on) ?? 0) < 0;
const daysLeftText = n => n === 0 ? 'Ends today' : n === 1 ? '1 day left' : `${n} days left`;
/* Reminders: deals ending within 7 days are counted on the Future Buys tab and, when turned on in Settings, shown as a
   desktop notification once a day per deal (the server remembers the day, so other tabs don't repeat it). Checked at
   start, after changes, when the tab comes back into view, and every 30 minutes. */
const notifySupported = () => 'Notification' in window && window.isSecureContext;
const buyNotifyOn = () => notifySupported() && store.get('buyNotify', false) && Notification.permission === 'granted';
async function checkBuyReminders() {
  if (!state.configured) return;
  let due;
  try { due = await api('GET', 'buy-reminders'); } catch { return; }
  const tab = document.querySelector('.tabs [data-tab="buys"]');
  if (tab) {
    tab.querySelector('.tab-count')?.remove();
    if (due.length) tab.insertAdjacentHTML('beforeend', ` <span class="tab-count" title="${due.length} deal${due.length === 1 ? '' : 's'} ending within 7 days">${due.length}</span>`);
  }
  const fresh = due.filter(d => !d.notified_today);
  if (!fresh.length || !buyNotifyOn()) return;
  try { await api('POST', 'buy-reminders', { ids: fresh.map(d => d.id) }); } catch { return; }
  for (const d of fresh) {
    const n = new Notification(`${d.item}: ${daysLeftText(d.days_left).toLowerCase()}`, {
      body: [d.items.join(', '), d.source, `Ends ${fmtDate(d.expires_on)}`].filter(Boolean).join(' · '), tag: `future-buy-${d.id}` });
    n.onclick = () => { window.focus(); location.hash = 'buys'; n.close(); };
  }
}
function buyBadge(r) {
  if (r.status === 'bought') return '<span class="badge ok">Bought</span>';
  if (r.status === 'passed') return '<span class="badge">Passed</span>';
  const n = daysLeft(r.expires_on);
  if (n === null) return '<span class="badge">No end date</span>';
  if (n < 0) return '<span class="badge">Ended</span>';
  const text = daysLeftText(n);
  return `<span class="badge ${n <= 1 ? 'danger' : n <= BUY_SOON_DAYS ? 'warn' : 'ok'}">${text}</span>`;
}
function buyCardHtml(r) {
  const pic = parseImages(r.images).find(im => im.kind !== 'pill'), src = findSource(r.source), n = daysLeft(r.expires_on);
  const who = r.source ? `${src?.icon ? `<span class="src-icon sm">${iconHtml(src.icon)}</span> ` : ''}${esc(r.source)}` : '';
  const items = r.items || [], counted = items.filter(i => i.mark !== 'skip' && i.price != null);
  const total = counted.reduce((t, i) => t + buyLineTotal(i), 0);
  const meta = [who, counted.length ? `${esc(fmtMoney(total))}${items.length > 1 ? ' total' : ''}` : ''].filter(Boolean).join(' · ');
  const lines = items.length > 1 || items.some(i => i.dose_text || (i.quantity || 1) !== 1 || i.mark !== 'interested')
    ? `<ul class="buy-lines">${items.map(i => `<li class="${i.mark}"><span>${i.mark === 'bought' ? '<span class="badge ok">Bought</span> ' : ''}${esc(i.item)}${i.dose_text ? ` <span class="muted">${esc(i.dose_text)}</span>` : ''}${(i.quantity || 1) !== 1 ? ` ×${esc(fmtNum(i.quantity))}` : ''}</span>
        <span class="num">${i.price != null ? esc(fmtMoney(buyLineTotal(i))) : ''}</span></li>`).join('')}</ul>` : '';
  return `<article class="card buy-card" data-action="edit" data-table="future_buys" data-id="${r.id}" tabindex="0" title="Edit ${esc(r.item)}">
    ${pic ? `<button type="button" class="buy-art" data-action="buy-image" data-id="${r.id}" title="View the ad picture">
        <img src="${esc(imageSrc(pic))}" alt="Ad for ${esc(r.item)}" referrerpolicy="no-referrer" loading="lazy"></button>`
      : '<div class="buy-art"><span aria-hidden="true">🛒</span></div>'}
    <div class="buy-body"><div class="title">${esc(r.item)}</div>
      ${meta ? `<div class="muted small">${meta}</div>` : ''}${lines}
      <div>${buyBadge(r)}${r.expires_on ? ` <span class="muted small">${n < 0 ? 'Ended' : 'Ends'} ${esc(fmtDate(r.expires_on))}</span>` : ''}</div>
      ${r.notes ? `<div class="small buy-notes">${esc(r.notes)}</div>` : ''}
      <div class="choice"><button type="button" class="btn sm" data-action="edit" data-table="future_buys" data-id="${r.id}">Edit</button>
        ${r.link ? `<a class="btn sm" href="${esc(r.link)}" target="_blank" rel="noopener noreferrer">Open ad ↗</a>` : ''}
        ${items.some(i => i.mark === 'interested') ? `<button type="button" class="btn sm" data-action="buy-orders" data-id="${r.id}" title="Turn the items you bought into orders">Bought → orders</button>` : ''}</div></div></article>`;
}
/* Bought → orders: tick the items bought; each becomes an order (source, link, dose, pack, quantity, price filled in). */
async function openBuyOrders(id) {
  const b = await api('GET', `future_buys/${id}`), form = $('#modal-form'), dlg = $('#modal');
  const per = await api('GET', 'settings').then(x => !!x.price_is_per_unit).catch(() => false);
  const line = i => `<li><label class="check"><input type="checkbox" value="${i.id}" ${i.mark === 'interested' ? 'checked' : ''}>
      ${esc(i.item)}${i.dose_text ? ` <span class="muted">${esc(i.dose_text)}</span>` : ''}${(i.quantity || 1) !== 1 ? ` ×${esc(fmtNum(i.quantity))}` : ''}</label>
      <span class="choice">${i.mark === 'bought' ? '<span class="badge ok" title="Already made into an order, or marked bought">Bought</span>' : i.mark === 'skip' ? '<span class="badge">Skip</span>' : ''}
      <span class="num">${i.price != null ? esc(fmtMoney(buyLineTotal(i))) : ''}</span></span></li>`;
  form.innerHTML = `<h2>Bought → orders</h2>
    <p class="muted small">${esc(b.item)}${b.source ? ' · ' + esc(b.source) : ''}. Each ticked item becomes an order with the source, link, dose, pack, quantity and
      ${per ? 'price per unit' : 'price (price each × quantity)'} filled in, and is marked Bought. Received is left unticked.</p>
    <ul class="list buy-order-list">${(b.items || []).map(line).join('')}</ul>
    <label class="field">Order date<input type="date" name="order_date" value="${esc(todayISO())}"></label>
    <div class="form-actions"><button type="button" class="btn" data-form="cancel">Cancel</button><button class="btn primary">Create orders</button></div>`;
  form.querySelector('[data-form=cancel]').onclick = () => dlg.close();
  form.onsubmit = async e => {
    e.preventDefault();
    const ids = [...form.querySelectorAll('.buy-order-list input:checked')].map(i => +i.value);
    if (!ids.length) return toast('Tick at least one item to order', true);
    try {
      const r = await api('POST', `future_buys/${id}/orders`, { item_ids: ids, order_date: form.elements.namedItem('order_date').value });
      dlg.close();
      toast(`Created ${r.orders.length} order${r.orders.length === 1 ? '' : 's'}: ${r.orders.map(o => o.order_number).join(', ')}${r.status === 'bought' ? ' · deal closed as Bought' : ''}`);
      afterChange();
    } catch (err) { toast(err.message, true); }
  };
  showModal(dlg, form);
}
function buyListHtml() {
  const ts = tstate('future_buys'), all = state.cache.future_buys || [], q = ts.q.trim().toLowerCase();
  if (!all.length) return `<div class="empty">Nothing here yet. Add something you're thinking of buying: a picture of the ad, its link and when the offer ends.</div>`;
  const rows = q ? all.filter(r => [r.item, r.source, r.notes, r.link, ...(r.items || []).map(i => i.item)].some(v => String(v ?? '').toLowerCase().includes(q))) : all;
  const open = rows.filter(r => !buyClosed(r));  // the server lists them soonest-ending first
  const closed = rows.filter(buyClosed).sort((a, b) => cmp(b.expires_on, a.expires_on) || b.id - a.id);
  return (open.length ? `<div class="buy-grid">${open.map(buyCardHtml).join('')}</div>` : `<div class="empty">${q ? 'No open buys match.' : 'No open buys.'}</div>`)
    + (closed.length ? `<details class="buy-closed" data-buy-closed ${ts.closedOpen || q ? 'open' : ''}><summary>Closed (${closed.length}) <span class="muted small">bought, passed or ended</span></summary>
      <div class="buy-grid">${closed.map(buyCardHtml).join('')}</div></details>` : '');
}
VIEWS.buys = async view => {
  await Promise.all([loadRows('future_buys'), loadRows('sources')]);
  const ts = tstate('future_buys');
  view.innerHTML = `<section>
    <div class="card-head"><h2 style="margin:0;font-size:17px">Future Buys</h2><span class="muted small">Deals you're considering, soonest-ending first. Click a card to edit it or mark it bought or passed.</span></div>
    <div class="toolbar"><input type="text" placeholder="Search…" data-buy-search value="${esc(ts.q)}" aria-label="Search future buys">
      <span class="spacer"></span><a class="btn" href="/api/export/future_buys.csv">Export CSV</a>
      <button class="btn primary" data-action="add" data-table="future_buys">Add future buy</button></div>
    <div id="buy-list">${buyListHtml()}</div></section>`;
  view.querySelector('[data-buy-search]').addEventListener('input', e => { ts.q = e.target.value; $('#buy-list').innerHTML = buyListHtml(); });
  view.querySelector('#buy-list').addEventListener('toggle', e => {
    if (e.target.matches('[data-buy-closed]') && !ts.q.trim()) ts.closedOpen = e.target.open;
  }, true);
};
VIEWS.protocols = view => tablePage(view, [
  { table: 'protocols', heading: 'Protocols', sub: 'Click a row for its card: dose, schedule, what to draw, the test of the inventory item it uses (QR code) and its logged doses. Active protocols appear on the dashboard schedule.' },
]);
VIEWS.compounds = view => state.sub ? compoundDetail(view, state.sub) : tablePage(view, [{ table: 'compounds', heading: 'Compounds',
  sub: 'One entry per compound. New products on orders are added automatically and marked for review. Click a row for details.' }]);

/* ======================================================================= compound detail */
const aliasList = c => String(c.aliases || '').split('\n').filter(Boolean);
const multiline = v => esc(v).replace(/\n/g, '<br>');
function refLinksHtml(text) {
  return String(text || '').split('\n').filter(l => l.trim()).map(line => {
    const html = esc(line).replace(/https?:\/\/[^\s<]+/g, u => `<a href="${u}" target="_blank" rel="noopener noreferrer">${esc(shortUrl(u.replace(/&amp;/g, '&')))}</a>`);
    return `<li>${html}</li>`;
  }).join('');
}
/* Readable text for the compound page, from plain text as typed or imported:
   '•' / '-' lines -> bullet list, '1.' lines -> numbered steps, '## Heading' -> subheading, a short line followed by a
   list -> lead-in, 'Label: text' -> bold label, [4] -> link to reference 4, URLs -> links. Everything is escaped. */
function inlineFmt(s) {
  return esc(s)
    .replace(/https?:\/\/[^\s<]+/g, u => `<a href="${u}" target="_blank" rel="noopener noreferrer" title="${u}">${esc(shortUrl(u.replace(/&amp;/g, '&')))}</a>`)
    .replace(/\[(\d{1,3})\]/g, (m, n) => `<button type="button" class="cite" data-action="cite" data-n="${n}" title="Reference ${n}">[${n}]</button>`)
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
}
function labelFmt(s) {
  const m = s.match(/^([^:]{2,40}):\s+(\S.*)$/);
  return m && !/https?$|\d$/i.test(m[1]) ? `<strong>${esc(m[1])}:</strong> ${inlineFmt(m[2])}` : inlineFmt(s);
}
const RT_BULLET = /^[•·▪●◦*–-]\s+/, RT_NUM = /^(\d{1,3})[.)]\s+/;
const RT_EMOJI = /^\p{Extended_Pictographic}/u;
/* Text imported before 1.11 may start with an icon font's name glued to the sentence ('warningNo human data…'):
   show the emoji the page showed. Only names from the app's icon table, and only when a capital follows. */
const iconFix = s => s.replace(/^([a-z][a-z_]{1,24})(?=[A-Z0-9])/, (m, w) => state.iconEmoji?.[w] ? `${state.iconEmoji[w]} ` : m);
const liHtml = h => `<li${RT_EMOJI.test(h) ? ' class="rt-icon"' : ''}>${h}</li>`;
function richText(text) {
  const lines = String(text || '').replace(/\r/g, '').split('\n').map(l => l.trim());
  const out = [];
  let list = null;
  const flush = () => {
    if (list) out.push(`<${list.type} class="rt-list">${list.items.map(i => i.v ? `<li value="${i.v}">${i.h}</li>` : liHtml(i.h)).join('')}</${list.type}>`);
    list = null;
  };
  const add = (type, item) => { if (list?.type !== type) { flush(); list = { type, items: [] }; } list.items.push(item); };
  lines.forEach((t, i) => {
    if (!t) return flush();
    let m;
    if ((m = t.match(/^#{1,6}\s+(.+)/))) { flush(); out.push(`<h3 class="rt-sub">${inlineFmt(m[1])}</h3>`); return; }
    if (RT_BULLET.test(t)) return add('ul', { h: labelFmt(iconFix(t.replace(RT_BULLET, ''))) });
    if ((m = t.match(RT_NUM))) return add('ol', { v: m[1], h: labelFmt(iconFix(t.slice(m[0].length))) });
    flush();
    t = iconFix(t);
    const next = lines.slice(i + 1).find(Boolean) || '';
    if (t.length <= 90 && (RT_BULLET.test(next) || RT_NUM.test(next)) && !/^[^:]{1,40}:\s+\S/.test(t)) out.push(`<p class="rt-lead">${inlineFmt(t)}</p>`);
    else out.push(`<p>${labelFmt(t)}</p>`);
  });
  flush();
  return `<div class="rt">${out.join('')}</div>`;
}
/* References: lines that start with a number ('4. Journal – Title https://…') become a numbered list that [4] in the
   text links to; other lines (where the information came from) are listed under Sources. */
function referencesHtml(text) {
  const lines = String(text || '').split('\n').map(l => l.replace(/^\s*[•·]\s*/, '').trim()).filter(Boolean);
  const numbered = [], other = [];
  for (const l of lines) { const m = l.match(RT_NUM); if (m) numbered.push([m[1], l.slice(m[0].length)]); else other.push(l); }
  const seen = new Set();
  const item = (n, body) => { const id = seen.has(n) ? '' : ` id="ref-${n}"`; seen.add(n); return `<li value="${n}"${id}>${inlineFmt(body)}</li>`; };
  if (!numbered.length) return `<ol class="refs numbered">${lines.map((l, i) => item(String(i + 1), l)).join('')}</ol>`;
  return `<ol class="refs numbered">${numbered.map(([n, b]) => item(n, b)).join('')}</ol>`
    + (other.length ? `<div class="eyebrow" style="margin-top:14px">Sources</div><ul class="refs">${other.map(l => `<li>${inlineFmt(l)}</li>`).join('')}</ul>` : '');
}
/* Long text sections fold to a fixed height with Show more. */
function collapseLongText(root) {
  root.querySelectorAll('.prof-sec .rt').forEach(rt => {
    if (rt.scrollHeight < 560) return;
    rt.classList.add('folded');
    rt.insertAdjacentHTML('afterend', '<button type="button" class="btn sm rt-more">Show more</button>');
    const b = rt.nextElementSibling;
    b.addEventListener('click', () => { const open = rt.classList.toggle('folded'); b.textContent = open ? 'Show more' : 'Show less'; });
  });
}
/* Side navigation: highlight the section being read. */
function watchToc(root) {
  state.tocObserver?.disconnect();
  const links = new Map([...root.querySelectorAll('.toc [data-sec]')].map(b => [`sec-${b.dataset.sec}`, b]));
  if (!links.size || !('IntersectionObserver' in window)) return;
  const visible = new Set();
  state.tocObserver = new IntersectionObserver(entries => {
    entries.forEach(e => e.isIntersecting ? visible.add(e.target.id) : visible.delete(e.target.id));
    const first = [...links.keys()].find(id => visible.has(id));
    if (first) links.forEach((b, id) => b.classList.toggle('active', id === first));
  }, { rootMargin: '-80px 0px -55% 0px' });
  root.querySelectorAll('.prof-sec[id]').forEach(s => state.tocObserver.observe(s));
}
/* ======================================================================= pill drawing
   Draws a tablet or capsule from its FDA label description (shape, colours, size in mm, score, imprint "front;back").
   pillFace returns SVG elements centred on (cx, cy); maxW is the width a 22 mm pill gets, smaller pills scale down. */
const PILL_HEX = { BLACK: '#3b3b3d', BLUE: '#6b9bd6', BROWN: '#a5774f', GRAY: '#b9bec2', GREEN: '#76b77a', ORANGE: '#f0a050',
  PINK: '#f0a6bb', PURPLE: '#9d7fc8', RED: '#d4504a', TURQUOISE: '#58c4bd', WHITE: '#f6f5f1', YELLOW: '#f2d572' };
function mixHex(hex, other, t) {
  const n = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  const a = n(hex), b = n(other);
  return '#' + a.map((v, i) => Math.round(v + (b[i] - v) * t).toString(16).padStart(2, '0')).join('');
}
function pillColor(p, i = 0) {
  let hex = PILL_HEX[(p.colors || [])[i]] || PILL_HEX.WHITE;
  const words = String(p.color_text || '').toLowerCase().split(',')[i] || String(p.color_text || '').toLowerCase();
  if (/pale|light/.test(words)) hex = mixHex(hex, '#ffffff', .45);
  else if (/dark|deep/.test(words)) hex = mixHex(hex, '#000000', .28);
  return hex;
}
let pillSeq = 0;
function pillFace(p, side, cx, cy, maxW, minK = .42) {
  const id = `pf${++pillSeq}`;
  const shape = (p.shape || 'ROUND').toUpperCase();
  const k = Math.min(1, Math.max(minK, (p.size_mm || 10) / 22));
  const w = maxW * k;
  const ratio = { ROUND: 1, 'DOUBLE CIRCLE': 1, SQUARE: 1, GEAR: 1, CLOVER: 1, OVAL: .56, CAPSULE: .42, BULLET: .45, RECTANGLE: .5, TEAR: .62,
    TRIANGLE: .9, DIAMOND: .8, TRAPEZOID: .7, 'SEMI-CIRCLE': .55, PENTAGON: .95, 'PENTAGON (5 SIDED)': .95, 'HEXAGON (6 SIDED)': .88,
    'HEPTAGON (7 SIDED)': .95, 'OCTAGON (8 SIDED)': 1, FREEFORM: .7 }[shape] ?? .6;
  const h = w * ratio, x0 = cx - w / 2, y0 = cy - h / 2;
  const c1 = pillColor(p, 0), c2 = (p.colors || []).length > 1 ? pillColor(p, 1) : c1;
  const capsule = shape === 'CAPSULE' && /capsule/i.test(p.form || '');  // two-piece capsule (not a capsule-shaped tablet)
  const grad = (gid, col) => `<radialGradient id="${gid}" cx=".38" cy=".3" r=".85"><stop offset="0" stop-color="${mixHex(col, '#ffffff', .55)}"/>
    <stop offset=".55" stop-color="${col}"/><stop offset="1" stop-color="${mixHex(col, '#000000', .18)}"/></radialGradient>`;
  const stroke = mixHex(c1, '#000000', .32);
  const poly = n => Array.from({ length: n }, (_, i) => {
    const a = -Math.PI / 2 + i * 2 * Math.PI / n;
    return `${(cx + Math.cos(a) * w / 2).toFixed(2)},${(cy + Math.sin(a) * h / 2).toFixed(2)}`;
  }).join(' ');
  let outline;
  if (['ROUND', 'DOUBLE CIRCLE', 'GEAR', 'CLOVER'].includes(shape)) outline = `<ellipse cx="${cx}" cy="${cy}" rx="${w / 2}" ry="${h / 2}"/>`;
  else if (['OVAL', 'TEAR', 'FREEFORM'].includes(shape)) outline = `<ellipse cx="${cx}" cy="${cy}" rx="${w / 2}" ry="${h / 2}"/>`;
  else if (['CAPSULE', 'BULLET'].includes(shape)) outline = `<rect x="${x0}" y="${y0}" width="${w}" height="${h}" rx="${h / 2}"/>`;
  else if (['RECTANGLE', 'SQUARE'].includes(shape)) outline = `<rect x="${x0}" y="${y0}" width="${w}" height="${h}" rx="${Math.min(w, h) * .22}"/>`;
  else if (shape === 'TRIANGLE') outline = `<polygon points="${poly(3)}" stroke-linejoin="round"/>`;
  else if (shape === 'DIAMOND') outline = `<polygon points="${cx},${y0} ${x0 + w},${cy} ${cx},${y0 + h} ${x0},${cy}" stroke-linejoin="round"/>`;
  else if (shape === 'TRAPEZOID') outline = `<polygon points="${x0 + w * .18},${y0} ${x0 + w * .82},${y0} ${x0 + w},${y0 + h} ${x0},${y0 + h}" stroke-linejoin="round"/>`;
  else if (shape === 'SEMI-CIRCLE') outline = `<path d="M${x0},${y0 + h} A${w / 2},${h} 0 0 1 ${x0 + w},${y0 + h} Z"/>`;
  else if (/^PENTAGON/.test(shape)) outline = `<polygon points="${poly(5)}" stroke-linejoin="round"/>`;
  else if (/^HEXAGON/.test(shape)) outline = `<polygon points="${poly(6)}" stroke-linejoin="round"/>`;
  else if (/^HEPTAGON/.test(shape)) outline = `<polygon points="${poly(7)}" stroke-linejoin="round"/>`;
  else if (/^OCTAGON/.test(shape)) outline = `<polygon points="${poly(8)}" stroke-linejoin="round"/>`;
  else outline = `<ellipse cx="${cx}" cy="${cy}" rx="${w / 2}" ry="${h / 2}"/>`;
  const shadow = `<ellipse cx="${cx}" cy="${cy + h / 2 + 2.2}" rx="${w * .42}" ry="${Math.max(1.4, h * .07)}" fill="rgba(0,0,0,.13)"/>`;
  let body;
  if (capsule) {  // two halves, the cap a little longer
    body = `<clipPath id="${id}c">${outline}</clipPath>
      <g clip-path="url(#${id}c)"><rect x="${x0 - 1}" y="${y0 - 1}" width="${w * .52 + 1}" height="${h + 2}" fill="url(#${id}a)"/>
      <rect x="${x0 + w * .52}" y="${y0 - 1}" width="${w * .48 + 1}" height="${h + 2}" fill="url(#${id}b)"/></g>
      <line x1="${x0 + w * .52}" y1="${y0 + 1}" x2="${x0 + w * .52}" y2="${y0 + h - 1}" stroke="${mixHex(c2, '#000000', .3)}" stroke-width=".7"/>
      <g fill="none" stroke="${stroke}" stroke-width=".8">${outline}</g>`;
  } else {
    body = `<g fill="url(#${id}a)" stroke="${stroke}" stroke-width=".8">${outline}</g>
      ${shape === 'DOUBLE CIRCLE' ? `<ellipse cx="${cx}" cy="${cy}" rx="${w * .36}" ry="${h * .36}" fill="none" stroke="${stroke}" stroke-width=".5" opacity=".6"/>` : ''}`;
  }
  // score lines (score = number of pieces it breaks into); only on the front
  const pieces = side === 0 ? (p.score || 1) : 1;
  let score = '';
  if (pieces >= 2) score += `<line x1="${cx}" y1="${y0 + h * .12}" x2="${cx}" y2="${y0 + h * .88}"/>`;
  if (pieces === 3) score = `<line x1="${x0 + w / 3}" y1="${y0 + h * .14}" x2="${x0 + w / 3}" y2="${y0 + h * .86}"/><line x1="${x0 + w * 2 / 3}" y1="${y0 + h * .14}" x2="${x0 + w * 2 / 3}" y2="${y0 + h * .86}"/>`;
  if (pieces >= 4) score += `<line x1="${x0 + w * .12}" y1="${cy}" x2="${x0 + w * .88}" y2="${cy}"/>`;
  score = score ? `<g stroke="${mixHex(c1, '#000000', .35)}" stroke-width="1" opacity=".55">${score}</g>` : '';
  /* imprint parts are separated by ";". A tablet shows the first part on the front and the rest on the back,
     embossed tone on tone. A two-piece capsule is printed in ink, one part on each half, seen from either side. */
  const parts = String(p.imprint || '').split(';').map(t => t.trim()).filter(Boolean);
  const ink = capsule ? '#1e1e1e' : mixHex(c1, '#000000', .5);
  const block = (text, x, width) => {
    if (!text) return '';
    const lines = text.length > 7 && text.includes(' ') ? text.split(/\s+/) : [text];
    const longest = Math.max(1, ...lines.map(l => l.length));
    const fs = Math.min(h * (lines.length > 1 ? .3 : .42), width / (longest * .62));
    return `<g font-size="${fs.toFixed(2)}">${lines.map((l, i) => {
      const y = cy + fs * .36 + (i - (lines.length - 1) / 2) * fs * 1.05;
      return `${capsule ? '' : `<text x="${x}" y="${y + .5}" fill="#fff" opacity=".45">${esc(l)}</text>`}<text x="${x}" y="${y}" fill="${ink}" opacity="${capsule ? .85 : .62}">${esc(l)}</text>`;
    }).join('')}</g>`;
  };
  let textEl;
  if (capsule && parts.length > 1) textEl = block(parts[0], x0 + w * .27, w * .4) + block(parts.slice(1).join(' '), x0 + w * .76, w * .38);
  else if (capsule) textEl = block(parts[0] || '', cx, w * .7);
  else {
    const t = side === 0 ? parts[0] || '' : parts.slice(1).join(' ');
    const halves = pieces === 2 && t.includes(' ') ? [t.slice(0, t.indexOf(' ')), t.slice(t.indexOf(' ') + 1)] : null;
    textEl = halves  // "G 45" on a bisected tablet: one half each side of the score line
      ? block(halves[0], cx - w * .22, w * .34) + block(halves[1], cx + w * .22, w * .34)
      : block(t, cx, w * (score && pieces >= 2 ? .38 : .78));
  }
  return `<defs>${grad(`${id}a`, c1)}${grad(`${id}b`, c2)}</defs>${shadow}${body}${score}
    <g font-family="system-ui, 'Segoe UI', sans-serif" font-weight="700" text-anchor="middle" letter-spacing=".3">${textEl}</g>`;
}
// both sides side by side, for result lists
function pillPairSvg(p, cls = 'pill-pair') {
  return `<svg class="${cls}" viewBox="0 0 120 52" role="img" aria-label="${esc(pillWords(p))}">${pillFace(p, 0, 31, 26, 56)}${pillFace(p, 1, 89, 26, 56)}</svg>`;
}
const pillWords = p => {
  const shape = (p.shape || '').toLowerCase().replace(/ \(.*\)/, ''), kind = /capsule/i.test(p.form || '') ? 'capsule' : 'tablet';
  return [p.color_text || (p.colors || []).join(' / ').toLowerCase(), shape === kind ? '' : shape, kind,
    p.size_mm ? `${fmtNum(p.size_mm)} mm` : ''].filter(Boolean).join(' ');
};
const pillImprint = p => String(p.imprint || '').split(';').map(t => t.trim()).filter(Boolean).join(' / ');

/* ======================================================================= picture carousel
   The Quick reference picture: the default picture (illustration or saved pill) and the compound's own images,
   cycling every few seconds. Previous / next controls show on hover (always on touch screens), dots jump to one. */
const parseImages = v => { try { const a = typeof v === 'string' ? JSON.parse(v) : v; return Array.isArray(a) ? a : []; } catch { return []; } };
const imageSrc = im => im.kind === 'file' ? `/images/${encodeURIComponent(im.name)}` : im.url;
// the Quick reference "Pill" row for a picture: [value, small print]
const pillRow = p => p ? [pillWords(p).replace(/^\w/, ch => ch.toUpperCase()),
  [p.strength, pillImprint(p) && `imprint ${pillImprint(p)}`, p.ndc && `NDC ${p.ndc}`, p.labeler].filter(Boolean).join(' · ')] : ['', ''];
const manualPillRow = m => {
  const imprint = String(m.imprint || '').split(';').map(t => t.trim()).filter(Boolean).join(' / ');
  return [m.description || m.strength || '', [m.description ? m.strength : '', imprint && `imprint ${imprint}`, m.ndc && `NDC ${m.ndc}`, m.labeler].filter(Boolean).join(' · ')];
};
const hasPillInfo = m => m && ['description', 'strength', 'imprint', 'ndc', 'labeler'].some(k => String(m[k] || '').trim());
/* The pictures for a compound page, each with what its Pill row should say: the default picture uses the saved pill,
   an extra pill uses its own, an uploaded / linked picture uses its hand-entered pill details or else the saved pill. */
function compoundSlides(c, cur, pill) {
  const drawnPill = pill && (!cur || artShape(cur) === 'bottle');
  const main = pillRow(pill);
  const slides = [{ html: productArt(c, cur), pillRow: main, caption: drawnPill
    ? `Drawn from the FDA label${pill.setid ? ` · <a href="https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=${esc(pill.setid)}" target="_blank" rel="noopener noreferrer">DailyMed</a>` : ''}${pill.image ? ` · <a href="${esc(pill.image)}" target="_blank" rel="noopener noreferrer">photo</a>` : ''}`
    : 'Illustration' }];
  for (const im of parseImages(c.images)) {
    if (im.kind === 'pill' && im.pill) slides.push({ html: pillArt(im.pill, c.name), pillRow: pillRow(im.pill), caption: esc(im.caption || 'Drawn from the FDA label') });
    else if (im.kind === 'file' || im.kind === 'url') {
      let host = 'Picture';
      try { host = im.kind === 'url' ? new URL(im.url).hostname : host; } catch { /* keep the default */ }
      slides.push({ html: `<img class="car-img" src="${esc(imageSrc(im))}" alt="${esc(im.caption || c.name)}" loading="lazy" referrerpolicy="no-referrer">`,
        pillRow: hasPillInfo(im.pill_info) ? manualPillRow(im.pill_info) : main, caption: esc(im.caption || host) });
    }
  }
  return slides;
}
function carouselHtml(c, slides) {
  const many = slides.length > 1;
  return `<figure class="qr-art carousel" ${many ? `data-carousel tabindex="0" aria-roledescription="carousel" aria-label="Pictures of ${esc(c.name)}: use the arrow keys"` : ''}>
    <div class="car-track">${slides.map((sl, i) => `<div class="car-slide${i ? '' : ' active'}" ${i ? 'aria-hidden="true"' : ''} ${many ? `aria-label="${i + 1} of ${slides.length}"` : ''}
      data-pill-value="${esc(sl.pillRow[0])}" data-pill-sub="${esc(sl.pillRow[1])}">
      ${sl.html}<div class="car-cap">${sl.caption}</div></div>`).join('')}</div>
    ${many ? `<button type="button" class="car-btn prev" data-car="-1" aria-label="Previous picture">‹</button>
      <button type="button" class="car-btn next" data-car="1" aria-label="Next picture">›</button>
      <div class="car-dots">${slides.map((_, i) => `<button type="button" data-car-go="${i}" aria-label="Picture ${i + 1}" ${i ? '' : 'aria-current="true"'}></button>`).join('')}</div>` : ''}
  </figure>`;
}
function startCarousel(root) {
  clearInterval(state.carTimer);
  const car = root.querySelector('[data-carousel]');
  if (!car) return;
  const slides = [...car.querySelectorAll('.car-slide')], dots = [...car.querySelectorAll('[data-car-go]')];
  let i = 0;
  const go = n => {
    i = (n + slides.length) % slides.length;
    slides.forEach((sl, j) => { sl.classList.toggle('active', j === i); sl.toggleAttribute('aria-hidden', j !== i); });
    dots.forEach((d, j) => d.toggleAttribute('aria-current', j === i));
    const row = root.querySelector('.qr-row[data-qr="pill"]');
    if (row) {  // the Pill row describes the pill in the picture being shown
      row.querySelector('.qr-value').textContent = slides[i].dataset.pillValue || '—';
      row.querySelector('.qr-sub').textContent = slides[i].dataset.pillSub || 'No pill details for this picture';
    }
  };
  car.addEventListener('click', e => {
    const step = e.target.closest('[data-car]'), dot = e.target.closest('[data-car-go]');
    if (step) go(i + +step.dataset.car); else if (dot) go(+dot.dataset.carGo);
  });
  car.addEventListener('keydown', e => {
    if (e.key === 'ArrowRight') { e.preventDefault(); go(i + 1); } else if (e.key === 'ArrowLeft') { e.preventDefault(); go(i - 1); }
  });
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;  // no automatic cycling
  state.carTimer = setInterval(() => {
    if (!car.isConnected) return clearInterval(state.carTimer);
    // paused while the mouse is over it or it (or one of its buttons) has keyboard focus
    if (!document.hidden && !car.matches(':hover') && !car.contains(document.activeElement)) go(i + 1);
  }, 5000);
}

/* ======================================================================= compound image
   A default illustration for the compound page, picked by route: a vial (injections and anything without a better
   picture), a nasal spray or a pill bottle. The label is HTML over the SVG and shows the compound's own details.
   A real photo or pill-identifier image can take this slot later. */
const ART_CAPS = {  // cap colours, chosen from the compound name so each compound keeps its own
  teal: ['#0d5a58', '#2ab5b0', '#1b8482', '#146d6b', '#0a4442'], blue: ['#1f3a63', '#4870ad', '#33578a', '#274a76', '#16294a'],
  red: ['#8f2a15', '#e15a34', '#c8462a', '#a5361f', '#7d2412'], amber: ['#8a660b', '#e3b53c', '#c2911d', '#9c7610', '#6b4e08'],
  green: ['#1c4a25', '#3a7a45', '#2f6b3a', '#245530', '#173d1e'],
};
const ART_BAND = { teal: '#0f6660', blue: '#2b4c7e', red: '#a83a20', amber: '#8a6510', green: '#2a5f34' };
const artShape = route => route === 'nasal' ? 'spray' : ['oral', 'sublingual'].includes(route) ? 'bottle' : 'vial';
function artStrength(c) {
  if (c.std_form === 'premixed') {
    const u = (c.std_vial_unit || 'mg') === 'iu' ? 'IU' : 'mg';
    return c.std_concentration ? `${fmtNum(c.std_concentration)} ${u}/mL` : c.std_volume_ml ? `${fmtNum(c.std_volume_ml)} mL` : '';
  }
  if (c.std_vial_amount) return `${fmtNum(c.std_vial_amount)} ${(c.std_vial_unit || 'mg') === 'iu' ? 'IU' : 'mg'}`;
  const m = String(c.vial_sizes || '').match(/(\d+(?:\.\d+)?)\s*(mg|mcg|iu|g|ml)\b/i);
  return m ? `${m[1]} ${m[2].toLowerCase() === 'iu' ? 'IU' : m[2].toLowerCase()}` : '';
}
function pillArt(pill, name) {
  return `<div class="pa-pill" role="img" aria-label="Drawing of ${esc(pillWords(pill))}, imprint ${esc(pillImprint(pill) || 'none')}">
      <svg viewBox="0 0 100 120" aria-hidden="true">${pillFace(pill, 0, 54, 31, 66, .6)}${pillFace(pill, 1, 54, 89, 66, .6)}
        <g font-family="system-ui, 'Segoe UI', sans-serif" font-size="4.6" fill="#8a7d62" text-anchor="middle" letter-spacing=".8">
          <text transform="translate(7 31) rotate(-90)">FRONT</text><text transform="translate(7 89) rotate(-90)">BACK</text></g></svg>
      <div class="pa-pill-cap"><strong>${esc(pill.strength || name || '')}</strong><span>${esc(pillWords(pill))}</span>${pillImprint(pill) ? `<span>Imprint ${esc(pillImprint(pill))}</span>` : ''}</div></div>`;
}
function productArt(c, route) {
  const pill = (() => { try { return c.pill ? (typeof c.pill === 'string' ? JSON.parse(c.pill) : c.pill) : null; } catch { return null; } })();
  if (pill && (!route || artShape(route) === 'bottle')) return pillArt(pill, c.name);
  const keys = Object.keys(ART_CAPS);
  const hue = keys[[...String(c.name || '')].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) >>> 0, 7) % keys.length];
  const shape = artShape(route);
  const stops = (id, cols) => `<linearGradient id="${id}" x1="0" y1="0" x2="1" y2="0">${cols.map((col, i) =>
    `<stop offset="${[0, .24, .52, .8, 1][i]}" stop-color="${col}"/>`).join('')}</linearGradient>`;
  const defs = `<defs>
    <linearGradient id="paGlass" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#c4d5cf" stop-opacity=".5"/><stop offset=".13" stop-color="#fff" stop-opacity=".82"/>
      <stop offset=".36" stop-color="#e6efeb" stop-opacity=".22"/><stop offset=".64" stop-color="#fff" stop-opacity=".16"/><stop offset=".88" stop-color="#dae7e1" stop-opacity=".3"/>
      <stop offset="1" stop-color="#a6bcb5" stop-opacity=".55"/></linearGradient>
    <linearGradient id="paAmber" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#7a3f06" stop-opacity=".85"/><stop offset=".15" stop-color="#e2a04a" stop-opacity=".7"/>
      <stop offset=".45" stop-color="#b8651a" stop-opacity=".62"/><stop offset=".85" stop-color="#a65612" stop-opacity=".7"/><stop offset="1" stop-color="#6b3605" stop-opacity=".88"/></linearGradient>
    ${stops('paCrimp', ['#828b91', '#eef2f4', '#b3bbc1', '#f6f8f9', '#747b81'])}
    ${stops('paWhite', ['#c9cfd3', '#ffffff', '#eef1f3', '#dfe4e7', '#b9c0c5'])}
    ${stops('paCap', ART_CAPS[hue])}
    <linearGradient id="paPowder" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".9"/><stop offset="1" stop-color="#e9efec" stop-opacity=".95"/></linearGradient>
    <linearGradient id="paLiquid" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#dceef2" stop-opacity=".45"/><stop offset="1" stop-color="#b9d9e2" stop-opacity=".6"/></linearGradient>
  </defs>`;
  const vial = `<clipPath id="paBody"><path d="M15,52 L85,52 L85,142 Q85,148 78,148 L22,148 Q15,148 15,142 Z"/></clipPath>
    <path d="M22,148 Q15,148 15,142 L15,53 Q15,42 30,39 L33,38 L33,35 L67,35 L67,38 L70,39 Q85,42 85,53 L85,142 Q85,148 78,148 Z" fill="url(#paGlass)" stroke="rgba(118,138,132,.5)" stroke-width="1"/>
    ${c.std_form === 'premixed'
      ? '<path d="M15,92 Q35,88 50,90 Q65,92 85,89 L85,142 Q85,148 78,148 L22,148 Q15,148 15,142 Z" clip-path="url(#paBody)" fill="url(#paLiquid)"/>'
      : '<path d="M15,131 Q35,125 50,127 Q65,129 85,126 L85,142 Q85,148 78,148 L22,148 Q15,148 15,142 Z" clip-path="url(#paBody)" fill="url(#paPowder)"/>'}
    <rect x="22" y="55" width="5" height="88" rx="2.2" fill="#fff" opacity=".55" clip-path="url(#paBody)"/>
    <rect x="79" y="59" width="3" height="74" rx="1.4" fill="#fff" opacity=".26" clip-path="url(#paBody)"/>
    <path d="M26,37 L74,37 L74,26 Q74,22 68,21.5 L32,21.5 Q26,22 26,26 Z" fill="url(#paCrimp)"/>
    <path d="M26,26 Q26,22 32,21.5 L68,21.5 Q74,22 74,26" fill="none" stroke="rgba(255,255,255,.55)" stroke-width=".8"/>
    <rect x="26" y="35.8" width="48" height="1.5" fill="rgba(0,0,0,.16)"/>
    <g stroke="rgba(0,0,0,.07)" stroke-width=".6">${[34, 42, 50, 58, 66].map(x => `<line x1="${x}" y1="23" x2="${x}" y2="36"/>`).join('')}</g>
    <rect x="22" y="6" width="56" height="17" rx="4.5" fill="url(#paCap)"/>
    <ellipse cx="50" cy="10.5" rx="24" ry="3.4" fill="#fff" opacity=".16"/>
    <rect x="22" y="20" width="56" height="3" rx="1.3" fill="rgba(0,0,0,.2)"/>`;
  const spray = `<clipPath id="paBody"><path d="M15,66 L85,66 L85,140 Q85,148 77,148 L23,148 Q15,148 15,140 Z"/></clipPath>
    <path d="M44,5 Q50,1.5 56,5 L58.5,31 L41.5,31 Z" fill="url(#paCap)"/>
    <ellipse cx="50" cy="5.2" rx="3.2" ry="1.3" fill="rgba(0,0,0,.35)"/>
    <rect x="31" y="30" width="38" height="11" rx="3" fill="url(#paCap)"/>
    <rect x="31" y="38.5" width="38" height="2.5" rx="1" fill="rgba(0,0,0,.18)"/>
    <rect x="35" y="41" width="30" height="11" fill="url(#paCrimp)"/>
    <path d="M23,148 Q15,148 15,140 L15,66 Q15,56 29,53 L35,51.5 L65,51.5 L71,53 Q85,56 85,66 L85,140 Q85,148 77,148 Z" fill="url(#paGlass)" stroke="rgba(118,138,132,.5)" stroke-width="1"/>
    <path d="M15,104 Q35,100 50,102 Q65,104 85,101 L85,148 L15,148 Z" clip-path="url(#paBody)" fill="url(#paLiquid)"/>
    <rect x="49.3" y="52" width="1.4" height="92" fill="rgba(120,140,140,.35)"/>
    <rect x="21" y="62" width="5" height="80" rx="2.2" fill="#fff" opacity=".5" clip-path="url(#paBody)"/>`;
  const bottle = `<rect x="15" y="40" width="70" height="108" rx="9" fill="url(#paAmber)" stroke="rgba(90,50,10,.45)" stroke-width="1"/>
    ${[[30, 50], [44, 47], [58, 51], [70, 48], [37, 56], [64, 57]].map(([x, y]) => `<ellipse cx="${x}" cy="${y}" rx="6" ry="3.2" fill="#f4efe6" opacity=".9"/>`).join('')}
    <rect x="21" y="44" width="5" height="98" rx="2.2" fill="#fff" opacity=".35"/>
    <rect x="20" y="34" width="60" height="8" rx="2" fill="url(#paWhite)"/>
    <rect x="16" y="8" width="68" height="28" rx="5" fill="url(#paWhite)" stroke="rgba(0,0,0,.12)" stroke-width=".6"/>
    <g stroke="rgba(0,0,0,.09)" stroke-width=".7">${Array.from({ length: 15 }, (_, i) => 20 + i * 4.3).map(x => `<line x1="${x}" y1="11" x2="${x}" y2="33"/>`).join('')}</g>
    <rect x="16" y="8" width="68" height="5" rx="3" fill="url(#paCap)" opacity=".9"/>`;
  const name = c.name || '';
  const size = name.length <= 6 ? 12 : name.length <= 9 ? 10 : name.length <= 13 ? 8 : name.length <= 18 ? 6.4 : 5.4;
  const strength = artStrength(c);
  const foot = c.std_form === 'premixed' && shape === 'vial' ? 'Premixed solution' : route ? { vial: 'Lyophilized powder', spray: 'Nasal spray', bottle: route === 'sublingual' ? 'Sublingual tablets' : 'Oral capsules' }[shape] : '';
  return `<div class="pa pa-${shape}" style="--band:${ART_BAND[hue]}" role="img" aria-label="Illustration: ${esc(name)}${foot ? ` ${esc(foot.toLowerCase())}` : ''}${strength ? `, ${esc(strength)}` : ''}">
    <svg viewBox="0 0 100 150" preserveAspectRatio="xMidYMid meet" aria-hidden="true">${defs}${{ vial, spray, bottle }[shape]}</svg>
    <div class="pa-label"><div class="pa-eyebrow">${esc((c.category || 'Compound').toUpperCase())}</div>
      <div class="pa-name" style="font-size:${size}cqw">${esc(name)}</div>
      ${strength || route ? `<div class="pa-row">${strength ? `<span class="pa-strength">${esc(strength.toUpperCase())}</span>` : ''}${route ? `<span class="pa-route">${esc(routeShort(route).toUpperCase())}</span>` : ''}</div>` : ''}
      ${foot ? `<div class="pa-foot">${esc(foot.toUpperCase())}</div>` : ''}</div></div>`;
}
// small line icons for the Quick reference rows
const QR_ICONS = {
  route: '<path d="M4 17h7a4 4 0 0 0 4-4V7"/><path d="m12 10 3-3 3 3"/><circle cx="4" cy="17" r="1.5"/>',
  vial: '<rect x="8" y="3" width="8" height="3" rx="1"/><path d="M9 6v2a3 3 0 0 0-2 3v8a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2v-8a3 3 0 0 0-2-3V6"/><path d="M7 14h10"/>',
  drop: '<path d="M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z"/>',
  conc: '<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M8 7h8M8 12h2M12 12h2M8 16h2M12 16h2"/>',
  syringe: '<path d="m18 2 4 4M15 5l4 4M17 7l-9.5 9.5L4 20l3.5-3.5M13 7l4 4M10 10l2 2M7.5 12.5l2 2"/>',
  dose: '<rect x="3" y="9" width="18" height="6" rx="3" transform="rotate(-35 12 12)"/><path d="m9.5 8.2 5 7.6"/>',
  repeat: '<path d="M17 2l3 3-3 3"/><path d="M4 11V9a4 4 0 0 1 4-4h12"/><path d="m7 22-3-3 3-3"/><path d="M20 13v2a4 4 0 0 1-4 4H4"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M8 3v4M16 3v4M3 10h18"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
};
const qrIcon = k => `<svg class="qr-icon" viewBox="0 0 24 24" aria-hidden="true">${QR_ICONS[k] || ''}</svg>`;

async function compoundDetail(view, id) {
  await loadRows('sources');
  const d = await api('GET', `compounds/${id}/detail`);
  if (state.detailRouteFor !== d.compound.id) Object.assign(state, { detailRouteFor: d.compound.id, detailRoute: 0, detailRotated: false });
  state.detailData = d;
  renderCompoundDetail(view, d);
}
/* The compound page. With several routes, state.detailRoute picks the one shown: its own values (route_overrides)
   replace the main route's, and the dosage chart is filtered to it once the reader has switched. */
function renderCompoundDetail(view, d) {
  const base = d.compound, s = d.stats;
  const routes = routeList(base);
  const cur = routes.length ? routes[state.detailRoute % routes.length] : '';
  const own = cur && cur !== base.route ? parseOverrides(base.route_overrides)[cur] || {} : {};
  const c = { ...base, ...Object.fromEntries(Object.entries(own).filter(([, v]) => v)) };  // values for the shown route
  const forRoute = k => own[k] ? `<span class="badge ok" title="Specific to this route">${esc(routeShort(cur))}</span>` : '';
  const vialUnit = (c.std_vial_unit || 'mg') === 'iu' ? 'IU' : 'mg';
  const conc = concentrationText(c).split(' · ');
  const pill = (() => { try { return c.pill ? JSON.parse(c.pill) : null; } catch { return null; } })();
  // One U-100 syringe unit is 0.01 mL; only meaningful for an injected route (or none set)
  const vm = vialMath(c), parts = perMlParts(c);
  const perUnit = vm.amount && vm.ml && (!cur || INJECTED.has(cur)) ? (() => {
    const conc1 = vm.amount / vm.ml / 100;
    return (c.std_vial_unit || 'mg') === 'iu' ? `${fmtNum(Math.round(conc1 * 1000) / 1000)} IU in 0.01 mL`
      : conc1 >= 1 ? `${fmtNum(Math.round(conc1 * 100) / 100)} mg in 0.01 mL` : `${fmtNum(Math.round(conc1 * 10000) / 10)} mcg in 0.01 mL`;
  })() : '';
  const slides = compoundSlides(c, cur, pill);
  const tiles = [  // Quick reference rows: [label, value, small print, icon, route switch]
    ['Route', routeShort(cur), routes.length > 1 ? `also ${routes.filter(r => r !== cur).map(routeShort).join(', ')}` : '', 'route', routes.length > 1],
    vm.premixed
      ? ['Vial', c.std_volume_ml ? `${fmtNum(c.std_volume_ml)} mL premixed solution` : 'Premixed solution',
        parts.length ? parts.map(([n, a, u]) => `${n} ${fmtNum(a)} ${u}/mL`).join(' · ') : '', 'vial']
      : [{ vial: 'Vial contents', spray: 'Bottle contents', bottle: 'Strength' }[artShape(cur)],
        c.std_vial_amount ? `${fmtNum(c.std_vial_amount)} ${vialUnit}${artShape(cur) === 'bottle' ? '' : ` ${c.name}`}` : '', '', artShape(cur) === 'bottle' ? 'dose' : 'vial'],
    ['Final volume', !vm.premixed && c.std_water_ml ? `${fmtNum(c.std_water_ml)} mL` : '', !vm.premixed && c.std_water_ml ? 'bacteriostatic water added' : '', 'drop'],
    ['Concentration', conc[0], '', 'conc'],
    ['One U-100 unit', perUnit, '', 'syringe'],
    ['Typical dose', c.typical_dose, own.typical_dose ? `for ${routeShort(cur)}` : '', 'dose'],
    ['Frequency', c.typical_frequency, own.typical_frequency ? `for ${routeShort(cur)}` : '', 'repeat'],
    ['Cycle length', c.cycle_length, '', 'calendar'],
    ['Pill', slides.some(sl => sl.pillRow[0]) ? slides[0].pillRow[0] || '—' : '', slides[0].pillRow[1] || (slides[0].pillRow[0] ? '' : 'No pill details for this picture'), 'dose'],
    ['Half-life', c.half_life_hours != null ? `${fmtNum(c.half_life_hours)} h` : '', c.half_life_hours >= 48 ? `about ${fmtNum(Math.round(c.half_life_hours / 2.4) / 10)} days` : '', 'clock'],
  ].filter(([, v]) => v);
  const quickHtml = `<div class="qr"><div class="qr-facts">${tiles.map(([k, v, sub, icon, rotate]) => `<div class="qr-row" data-qr="${esc(k.toLowerCase().replace(/[^a-z]+/g, '-'))}">${qrIcon(icon)}<div>
      <div class="qr-label">${esc(k)}</div><div class="qr-value">${esc(v)}</div>
      ${rotate ? `<button type="button" class="sub route-rotate" data-action="rotate-route"
        title="Show the ${esc(routeShort(routes[(state.detailRoute + 1) % routes.length]))} values">${esc(sub)} ⇄</button>`
        : sub || k === 'Pill' ? `<div class="qr-sub">${esc(sub)}</div>` : ''}</div></div>`).join('')}
      ${tiles.length <= 1 ? '<div class="qr-row muted small">Add the standard vial, water, typical dose and half-life with Edit to fill this in.</div>' : ''}</div>
    ${carouselHtml(c, slides)}</div>`;
  const chart = parseChart(c.dosage_chart);
  state.detailCompound = { ...c, chart, shownRoute: cur };
  const rowRoute = r => r.route || c.route || '';
  const chartRoutes = [...new Set(chart.map(rowRoute))];
  const showRoute = chartRoutes.length > 1 || chart.some(r => r.route && r.route !== c.route);
  const showEvidence = chart.some(r => r.evidence);
  const only = state.detailRotated && chartRoutes.length > 1 && chartRoutes.includes(cur) ? cur : '';  // after switching route
  const chartFilter = chartRoutes.length > 1 ? `<div class="seg chart-routes" role="group" aria-label="Show route">
      <button type="button" data-action="chart-route" data-route="" aria-pressed="${!only}">All routes</button>
      ${chartRoutes.map(r => `<button type="button" data-action="chart-route" data-route="${esc(r)}" aria-pressed="${r === only}">${esc(r ? routeShort(r) : 'Unspecified')}</button>`).join('')}</div>` : '';
  const chartBody = chart.length ? `${chartFilter}<div class="chart-scroll"><table class="data chart-view"><thead><tr><th>Weeks / phase</th><th class="num">Dose</th>${showRoute ? '<th>Route</th>' : ''}<th>Frequency</th><th class="num">To draw</th>${showEvidence ? '<th>Evidence</th>' : ''}<th>Notes</th><th></th></tr></thead><tbody>
    ${chart.map((r, i) => `<tr data-route="${esc(rowRoute(r))}" ${only && rowRoute(r) !== only ? 'hidden' : ''}><td>${esc(r.weeks)}</td><td class="num">${r.dose != null ? `${esc(fmtNum(r.dose))} ${esc((CHART_UNITS.find(u => u[0] === r.unit) || [0, r.unit || ''])[1])}` : ''}</td>
      ${showRoute ? `<td>${esc(routeShort(rowRoute(r)))}</td>` : ''}
      <td>${esc(r.frequency)}</td><td class="num">${esc(doseAmountText(r.dose, r.unit, rowRoute(r), c))}</td>
      ${showEvidence ? `<td>${r.evidence ? `<span class="badge ev-${esc(r.evidence)}">${esc(evidenceLabel(r.evidence))}</span>` : ''}</td>` : ''}
      <td class="small">${esc(r.notes)}</td>
      <td>${r.dose != null ? `<button class="btn sm" data-action="chart-protocol" data-i="${i}" title="Start a protocol with this dose">Protocol…</button>` : ''}</td></tr>`).join('')}
    </tbody></table></div>` : '';
  const chem = [
    ['Formula', c.molecular_formula], ['Molecular weight', c.molecular_weight != null ? `${fmtNum(c.molecular_weight)} g/mol` : ''],
    ['PubChem', c.pubchem_cid ? `<a href="https://pubchem.ncbi.nlm.nih.gov/compound/${encodeURIComponent(c.pubchem_cid)}" target="_blank" rel="noopener noreferrer">CID ${esc(c.pubchem_cid)}</a>` : ''],
  ].filter(([, v]) => v);
  const dl = rows => `<dl class="facts">${rows.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${k === 'PubChem' ? v : multiline(v)}</dd>`).join('')}</dl>`;
  const missing = !tiles.length && !chem.length && !c.summary && !c.protocol_overview && !chart.length;
  const list = (rows, empty, fn) => rows.length ? `<ul class="list">${rows.map(fn).join('')}</ul>` : `<div class="empty">${empty}</div>`;
  const moreFacts = [['Vial sizes / forms', c.vial_sizes], ['Blend composition', c.components]].filter(([, v]) => v);
  // [id, navigation label, heading, body html, extra header html]; sections without a body are left out
  const sections = [
    ['quick', 'Quick reference', 'Quick reference', quickHtml],
    ['overview', 'Overview', 'Overview', (c.summary ? richText(c.summary) : '') + (moreFacts.length ? dl(moreFacts) : '')
      + (missing ? '<div class="empty">No details yet. Use Edit to add them, read them from a web page with Import from page, or from PubChem with Look up by name.</div>' : '')],
    ['chart', 'Dosage chart', 'Dosage chart', chartBody, `<span class="muted small">${vm.premixed
      ? (vm.amount ? `To draw: U-100 syringe, ${esc(fmtNum(vm.amount))} ${vialUnit}/mL premixed` : parts.length ? 'Doses in mL show syringe units and what each contains' : 'Set the concentration (Edit) to see units to draw')
      : c.std_vial_amount && c.std_water_ml
      ? `To draw: U-100 syringe${routeList(c).includes('nasal') || chart.some(r => r.route === 'nasal') ? ` or ~${SPRAY_ML} mL sprays` : ''}, ${esc(fmtNum(c.std_vial_amount))} ${vialUnit} vial + ${esc(fmtNum(c.std_water_ml))} mL` : 'Set the standard vial and water (Edit) to see units to draw'}</span>`],
    ['protocol', 'Protocol', 'Protocol overview', c.protocol_overview && richText(c.protocol_overview), forRoute('protocol_overview')],
    ['cycling', 'Cycling', 'Cycling', c.cycling && richText(c.cycling), forRoute('cycling')],
    ['reconstitution', 'Reconstitution', 'Reconstitution', c.reconstitution && richText(c.reconstitution), forRoute('reconstitution')],
    ['storage', 'Storage', 'Storage', c.storage && richText(c.storage), forRoute('storage')],
    ['stacking', 'Stacking', 'Stacking / related protocols', c.stacking && communityNote + richText(c.stacking), communityBadge],
    ['mechanism', 'Mechanism of action', 'Mechanism of action', c.mechanism_of_action && richText(c.mechanism_of_action)],
    ['pharmacokinetics', 'Pharmacokinetics', 'Pharmacokinetics', c.pharmacokinetics && richText(c.pharmacokinetics)],
    ['research', 'Research', 'Research applications', c.research_applications && richText(c.research_applications)],
    ['benefits', 'Benefits', 'Benefits', c.benefits && richText(c.benefits)],
    ['results', 'Results & timeline', 'Results & timeline', c.results_timeline && communityNote + richText(c.results_timeline), communityBadge],
    ['side-effects', 'Side effects', 'Side effects', c.side_effects && richText(c.side_effects)],
    ['contraindications', 'Contraindications', 'Contraindications', c.contraindications && richText(c.contraindications)],
    ['warnings', 'Warnings & precautions', 'Warnings & precautions', c.warnings && richText(c.warnings)],
    ['interactions', 'Drug interactions', 'Drug interactions', c.drug_interactions && richText(c.drug_interactions)],
    ['lifestyle', 'Lifestyle', 'Lifestyle factors', c.lifestyle && richText(c.lifestyle)],
    ['regulatory', 'Regulatory status', 'Regulatory status', c.regulatory_status && richText(c.regulatory_status)],
    ['chemistry', 'Chemistry', 'Chemistry', chem.length && dl(chem)],
    ['notes', 'Notes', 'Notes', c.notes && richText(c.notes)],
    ['references', 'References', 'References', c.reference_links ? referencesHtml(c.reference_links)
      : '<div class="empty">No references recorded. Note where dosing or half-life figures came from.</div>'],
  ].filter(x => x[3]);
  const secHtml = ([id, , heading, body, extra]) => `<section class="card prof-sec" id="sec-${id}"><div class="card-head"><h2>${esc(heading)}</h2>${extra || ''}</div>${body}</section>`;
  state.detail = d;
  const nav = [...sections.map(([id, label]) => [id, label]), ['experiences', `Experiences${d.experiences.length ? ` (${d.experiences.length})` : ''}`], ...(d.prices?.length ? [['prices', 'Price history']] : []), ['records', 'Your records'], ['attachments', `Attachments${d.attachments.length ? ` (${d.attachments.length})` : ''}`]];
  view.innerHTML = `<div class="crumbs"><a href="#compounds">← Compounds</a></div>
  <div class="card-head detail-head"><div><h1 class="detail-title">${esc(c.name)}</h1>
    <div class="chips">${c.evidence_level ? `<span class="badge ev-${esc(c.evidence_level)}" title="Evidence behind this profile">${esc(evidenceLabel(c.evidence_level))}</span>` : ''}${c.seed_id ? '<span class="badge" title="From the starter compounds that come with the app. Fields you edit are never overwritten by updates.">Starter</span>' : ''}${c.category ? `<span class="badge ok">${esc(c.category)}</span>` : ''}${catList(c).map(code => { const [, label, icon] = catInfo(code);
      return `<button type="button" class="badge cat" data-action="cat-filter" data-cat="${code}" title="Show all ${esc(label)} compounds">${icon} ${esc(label)}</button>`; }).join('')}${routeList(c).map((r, i) => `<span class="badge ok" title="${i ? 'Also used' : 'Main route'}">${esc(routeLabel(r))}</span>`).join('')}${c.needs_review ? '<span class="badge warn">New from an order: review and save</span>' : ''}
      ${aliasList(c).map(a => `<span class="badge">${esc(a)}</span>`).join('')}</div></div>
    <div class="choice"><button class="btn" data-action="merge-compound" data-id="${c.id}">Merge into…</button>
      <button class="btn primary" data-action="edit" data-table="compounds" data-id="${c.id}">Edit</button></div></div>
  <div class="compound-layout">
    <nav class="toc" aria-label="On this page"><div class="eyebrow">On this page</div>
      ${nav.map(([id, label]) => `<button type="button" data-action="toc" data-sec="${id}">${esc(label)}</button>`).join('')}</nav>
    <div class="compound-main">
      ${sections.map(secHtml).join('')}
      ${experiencesHtml(c, d)}
      ${priceHistoryHtml(d.prices)}
      <section class="prof-sec" id="sec-records"><h2 class="sec-title">Your records</h2>
        <div class="stats stats-4">
          <div class="card stat"><div class="eyebrow">Orders</div><div class="value">${s.orders}</div><div class="sub">${s.last_ordered ? 'last ' + esc(fmtDate(s.last_ordered)) : 'none yet'}</div></div>
          <div class="card stat"><div class="eyebrow">Spent</div><div class="value">${esc(fmtMoney(s.spend))}</div><div class="sub">${s.unpriced_orders ? `${s.unpriced_orders} without a price` : 'all orders priced'}</div></div>
          <div class="card stat"><div class="eyebrow">On hand</div><div class="value">${esc(fmtNum(s.on_hand))}</div><div class="sub">${s.in_transit} order${s.in_transit === 1 ? '' : 's'} not received</div></div>
          <div class="card stat"><div class="eyebrow">Doses logged</div><div class="value">${d.dose_count}</div><div class="sub">${d.protocols.filter(p => p.active).length} active protocol${d.protocols.filter(p => p.active).length === 1 ? '' : 's'}</div></div>
        </div>
        <div class="grid-2 detail-grid" style="margin-top:14px">
          <div class="col">
            <section class="card"><div class="card-head"><h2>Orders</h2><span class="muted small">${esc(s.sources.join(', '))}</span></div>
              ${list(d.orders, 'No orders match this compound or its aliases.', o => `<li><div><div class="title">${esc(fmtDate(o.order_date))} · ${esc(o.product)} ${esc(o.dose_text || '')}</div>
                <div class="muted small">${esc([o.quantity != null ? `qty ${fmtNum(o.quantity)}` : '', o.pack_size ? `pack ${o.pack_size}` : '', o.source, o.price != null ? fmtMoney(o.line_total) : 'no price'].filter(Boolean).join(' · '))}</div></div>
                <div class="choice">${o.received ? '<span class="badge ok">Received</span>' : '<span class="badge warn">In transit</span>'}
                <button class="btn sm" data-action="order-card" data-id="${o.id}">Open</button></div></li>`)}</section>
            <section class="card"><div class="card-head"><h2>Inventory</h2></div>
              ${list(d.inventory, 'Nothing in inventory.', i => `<li><div><div class="title">${esc(i.item)} ${esc(fmtNum(i.strength))}${esc(i.unit || '')}</div>
                <div class="muted small">${esc([i.source, i.manufacturer, i.dop_exp ? 'DOP/EXP ' + fmtDate(i.dop_exp) : ''].filter(Boolean).join(' · '))}</div></div>
                <div class="choice"><span class="badge ${(i.on_hand_count || 0) > 0 ? 'ok' : ''}">${esc(fmtNum(i.on_hand_count) || 0)} on hand</span>
                <button class="btn sm" data-action="inv-card" data-id="${i.id}">Open</button></div></li>`)}</section>
          </div>
          <div class="col">
            <section class="card"><div class="card-head"><h2>Protocols</h2><button class="btn sm" data-action="add-protocol" data-name="${esc(c.name)}">Add</button></div>
              ${list(d.protocols, 'No protocols.', p => `<li><div><div class="title">${esc(fmtNum(p.dose_amount))} ${esc(p.dose_unit || '')}${p.route ? ` ${esc(routeShort(p.route))}` : ''} · ${esc(describeSchedule(p))}</div>
                <div class="muted small">${esc([p.start_date ? 'from ' + fmtDate(p.start_date) : '', p.end_date ? 'to ' + fmtDate(p.end_date) : ''].filter(Boolean).join(' '))}</div></div>
                <div class="choice">${p.active ? '<span class="badge ok">Active</span>' : '<span class="badge">Inactive</span>'}
                <button class="btn sm" data-action="protocol-card" data-id="${p.id}">Open</button></div></li>`)}</section>
            <section class="card"><div class="card-head"><h2>Recent doses</h2>${d.dose_count > d.doses.length ? `<span class="muted small">latest ${d.doses.length} of ${d.dose_count}</span>` : ''}</div>
              ${list(d.doses, 'No doses logged.', x => `<li><div><div class="title">${esc(fmtNum(x.amount))} ${esc(x.unit || '')}</div>
                <div class="muted small">${esc(fmtDateTime(x.taken_at))}${x.site ? ' · ' + esc(x.site) : ''}</div></div>
                <button class="btn sm" data-action="edit" data-table="doses" data-id="${x.id}">Edit</button></li>`)}</section>
          </div></div></section>
      <section class="card prof-sec" id="sec-attachments"><div class="card-head"><h2>Attachments</h2>
        <button class="btn sm" data-action="edit" data-table="compounds" data-id="${c.id}">Add</button></div>
        ${d.attachments.length ? `<ul class="list att-list">${d.attachments.map(attachmentItemHtml).join('')}</ul>`
          : '<div class="empty">No attachments. Use Edit to upload a document or add a link.</div>'}</section>
    </div></div>`;
  collapseLongText(view);
  startCarousel(view);
  watchToc(view);
  const onPriceBasis = e => {  // Per mg / Per vial redraws the price section
    const btn = e.target.closest('[data-price-basis]');
    if (!btn) return;
    state.priceBasis = btn.dataset.priceBasis;
    const sec = view.querySelector('#sec-prices'), open = sec.querySelector('details')?.open;
    sec.outerHTML = priceHistoryHtml(d.prices);
    const fresh = view.querySelector('#sec-prices');
    if (open) fresh.querySelector('details').open = true;
    fresh.addEventListener('click', onPriceBasis);
  };
  view.querySelector('#sec-prices')?.addEventListener('click', onPriceBasis);
  state.detailOthers = d.others;
  state.detailAttachments = d.attachments;
}


/* ======================================================================= price history
   What you paid (orders) and what future buys offered, per mg (per IU for IU products) or per vial. The server works
   the unit prices out (price_points in app.py); this draws them. */
const fmtUnitPrice = v => v == null ? '' : v === 0 ? '$0' : '$' + (v >= 100 ? v.toFixed(0) : v >= 1 ? v.toFixed(2) : v >= 0.01 ? v.toFixed(3) : v.toPrecision(2));
const amountLabel = u => u === 'iu' ? 'IU' : 'mg';
function priceBasis(points) {  // 'per_amount' when any price has a per mg / per IU value, else 'per_unit'; and its unit
  const counts = {};
  points.forEach(p => { if (p.per_amount != null) counts[p.amount_unit] = (counts[p.amount_unit] || 0) + 1; });
  const unit = Object.keys(counts).sort((a, b) => counts[b] - counts[a])[0] || null;
  const want = state.priceBasis || 'per_amount';
  return { key: unit && want === 'per_amount' ? 'per_amount' : 'per_unit', unit, canAmount: !!unit };
}
function priceChartSvg(points, key, unit, w = 640, h = 230) {
  const pts = points.filter(p => p[key] != null && p.date && (key !== 'per_amount' || p.amount_unit === unit));
  if (!pts.length) return '<div class="empty">No prices with enough detail for this view. Per mg needs the dose (e.g. 10mg).</div>';
  const pad = { l: 58, r: 14, t: 12, b: 26 }, day = 864e5;
  const ts = pts.map(p => parseLocal(p.date).getTime());
  let x0 = Math.min(...ts), x1 = Math.max(...ts);
  if (x1 - x0 < 30 * day) { x0 -= 15 * day; x1 += 15 * day; }
  const max = Math.max(...pts.map(p => p[key])) * 1.15;
  const x = t => pad.l + (w - pad.l - pad.r) * ((t - x0) / (x1 - x0));
  const y = v => pad.t + (h - pad.t - pad.b) * (1 - v / max);
  const sources = [...new Set(pts.map(p => p.source || '(no source)'))];
  const color = p => PALETTE[sources.indexOf(p.source || '(no source)') % PALETTE.length];
  const grid = [0, 0.25, 0.5, 0.75, 1].map(f => `<line class="grid" x1="${pad.l}" x2="${w - pad.r}" y1="${y(max * f)}" y2="${y(max * f)}"/>
    <text class="axis" x="${pad.l - 6}" y="${y(max * f) + 3}" text-anchor="end">${esc(fmtUnitPrice(max * f))}</text>`).join('');
  const xt = [0, 0.5, 1].map(f => { const t = x0 + (x1 - x0) * f;
    return `<text class="axis" x="${x(t)}" y="${h - 6}" text-anchor="${f === 0 ? 'start' : f === 1 ? 'end' : 'middle'}">${esc(new Date(t).toLocaleDateString(undefined, { month: 'short', year: 'numeric' }))}</text>`; }).join('');
  const paid = pts.filter(p => p.kind === 'paid');
  const line = paid.length > 1 ? `<path class="price-line" d="${paid.map((p, i) => `${i ? 'L' : 'M'}${x(parseLocal(p.date).getTime()).toFixed(1)},${y(p[key]).toFixed(1)}`).join('')}"/>` : '';
  const per = key === 'per_amount' ? `/${amountLabel(unit)}` : '/vial';
  const dots = pts.map(p => {
    const cx = x(parseLocal(p.date).getTime()).toFixed(1), cy = y(p[key]).toFixed(1), c = color(p);
    const tip = `${p.kind === 'paid' ? 'Paid' : 'Quoted'} ${fmtUnitPrice(p[key])}${per} · ${fmtDate(p.date)} · ${p.source || 'no source'} · ${[p.item, p.dose_text].filter(Boolean).join(' ')}`;
    return p.kind === 'paid'
      ? `<circle cx="${cx}" cy="${cy}" r="5" fill="${c}"><title>${esc(tip)}</title></circle>`
      : `<circle cx="${cx}" cy="${cy}" r="5" fill="var(--surface)" stroke="${c}" stroke-width="2"><title>${esc(tip)}</title></circle>`;
  }).join('');
  const legend = sources.map((s, i) => `<span><i style="background:${PALETTE[i % PALETTE.length]}"></i>${esc(s)}</span>`).join('')
    + '<span class="muted">● paid · ○ quoted</span>';
  return `<svg class="chart" viewBox="0 0 ${w} ${h}" role="img" aria-label="Price history ${per}">${grid}${xt}${line}${dots}</svg><div class="legend">${legend}</div>`;
}
function priceHistoryHtml(points) {
  if (!points?.length) return '';
  const b = priceBasis(points), per = b.key === 'per_amount' ? `/${amountLabel(b.unit)}` : '/vial';
  const usable = points.filter(p => p[b.key] != null && (b.key !== 'per_amount' || p.amount_unit === b.unit));
  const pick = (kind, fn) => { const l = usable.filter(p => p.kind === kind); return l.length ? fn(l) : null; };
  const lowest = l => l.reduce((m, p) => p[b.key] < m[b.key] ? p : m);
  const chip = (label, p) => p ? `<div class="price-chip"><span class="eyebrow">${label}</span><strong>${esc(fmtUnitPrice(p[b.key]))}${per}</strong>
    <span class="muted small">${esc([fmtDate(p.date), p.source].filter(Boolean).join(' · '))}</span></div>` : '';
  const chips = chip('Latest paid', pick('paid', l => l[l.length - 1])) + chip('Lowest paid', pick('paid', lowest)) + chip('Lowest quote', pick('quoted', lowest));
  const seg = b.canAmount ? `<div class="seg" role="group">${[['per_amount', `Per ${amountLabel(b.unit)}`], ['per_unit', 'Per vial']].map(([v, l]) =>
    `<button type="button" data-price-basis="${v}" aria-pressed="${String(b.key === v)}">${l}</button>`).join('')}</div>` : '';
  const rows = [...points].reverse().map(p => `<tr><td class="nowrap">${esc(fmtDate(p.date))}</td>
    <td>${p.kind === 'paid' ? '<span class="badge ok">Paid</span>' : `<span class="badge" title="From a future buy${p.mark && p.mark !== 'interested' ? ` (${p.mark})` : ''}">Quote</span>`}</td>
    <td>${esc(p.source || '')}</td><td>${esc([p.item, p.dose_text].filter(Boolean).join(' '))}${p.pack_size ? ` <span class="muted small">pack ${esc(p.pack_size)}</span>` : ''}</td>
    <td class="num">${esc(fmtMoney(p.per_pack))}</td><td class="num">${esc(fmtUnitPrice(p.per_unit))}</td>
    <td class="num">${p.per_amount != null ? esc(fmtUnitPrice(p.per_amount)) + ' <span class="muted small">/' + amountLabel(p.amount_unit) + '</span>' : ''}</td>
    <td>${p.order_id ? `<button class="btn sm" data-action="order-card" data-id="${p.order_id}">Order</button>` : p.buy_id ? `<button class="btn sm" data-action="edit" data-table="future_buys" data-id="${p.buy_id}">Deal</button>` : ''}</td></tr>`).join('');
  return `<section class="card prof-sec" id="sec-prices"><div class="card-head"><h2>Price history</h2>${seg}</div>
    ${chips ? `<div class="price-chips">${chips}</div>` : ''}
    <div data-price-chart>${priceChartSvg(points, b.key, b.unit)}</div>
    <details class="price-table"><summary class="small">All ${points.length} price${points.length === 1 ? '' : 's'}</summary>
      <div class="table-wrap"><table><thead><tr><th>Date</th><th></th><th>Source</th><th>Item</th><th>Price</th><th>Per vial / pill</th><th>Per mg / IU</th><th></th></tr></thead><tbody>${rows}</tbody></table></div></details>
    <p class="muted small">Paid prices come from your orders, quotes from Future Buys (kept after a deal ends or you pass on it). Per vial divides a box by its pack (10 = 10 vials); per mg also divides by the dose.</p></section>`;
}

/* ======================================================================= attachments */
const fmtSize = n => n == null ? '' : n < 1024 ? `${n} B` : n < 1048576 ? `${nf.format(n / 1024)} KB` : `${nf.format(n / 1048576)} MB`;
const attIcon = a => a.kind === 'link' ? '🔗' : a.ext === 'pdf' ? '📄' : ['png', 'jpg', 'jpeg', 'gif', 'webp'].includes(a.ext) ? '🖼️' : '📎';
const attHost = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return u; } };
function attachmentMeta(a) {
  const parts = a.kind === 'link' ? [attHost(a.url), 'link'] : [a.original_name !== a.title ? a.original_name : '', a.ext?.toUpperCase(), fmtSize(a.size)];
  parts.push(a.created_at ? 'added ' + fmtDate(a.created_at.slice(0, 10)) : '');
  return parts.filter(Boolean).join(' · ');
}
function attachmentItemHtml(a) {
  const href = a.kind === 'link' ? a.url : a.href;
  const open = `<a class="btn sm" href="${esc(href)}" target="_blank" rel="noopener noreferrer">Open</a>`;
  return `<li class="att" data-att="${a.id}"><div class="att-main"><span class="att-icon" aria-hidden="true">${attIcon(a)}</span><div>
      <div class="title"><a href="${esc(href)}" target="_blank" rel="noopener noreferrer">${esc(a.title || a.original_name || a.url)}</a></div>
      <div class="muted small">${esc(attachmentMeta(a))}${a.missing ? ' · <span class="badge danger">file missing from the attachments folder</span>' : ''}</div>
      ${a.shared_with?.length ? `<div class="muted small">Also on: ${a.shared_with.map(u => `<a href="#compounds/${u.id}">${esc(u.name)}</a>`).join(', ')}</div>` : ''}</div></div>
    <div class="choice">${a.inline && !a.missing ? `<button class="btn sm" data-action="preview-att" data-id="${a.id}" aria-expanded="false">Preview</button>` : ''}${open}
      ${a.kind === 'file' && !a.missing ? `<a class="btn sm" href="${esc(a.href)}?download=1">Download</a>` : ''}</div>
    <div class="att-preview" hidden></div></li>`;
}
function togglePreview(id, btn) {
  const a = (state.detailAttachments || []).find(x => String(x.id) === String(id));
  const box = btn.closest('li.att')?.querySelector('.att-preview');
  if (!a || !box) return;
  const show = box.hidden;
  box.hidden = !show; btn.setAttribute('aria-expanded', String(show)); btn.textContent = show ? 'Hide' : 'Preview';
  if (show && !box.innerHTML) {
    box.innerHTML = ['png', 'jpg', 'jpeg', 'gif', 'webp'].includes(a.ext)
      ? `<img src="${esc(a.href)}" alt="${esc(a.title || '')}">`
      : `<iframe src="${esc(a.href)}" title="${esc(a.title || 'Attachment')}"></iframe>`;
  }
}

/* Attachment controls inside the compound edit form. Uploads, links and removals take effect immediately. */
function attachmentEditorHtml(id) {
  if (!id) return `<div class="att-editor"><div class="eyebrow">Attachments</div><p class="muted small">Save the compound first, then edit it to add documents or links.</p></div>`;
  return `<div class="att-editor"><div class="eyebrow">Attachments</div>
    <p class="muted small" style="margin:2px 0 8px">Changes here take effect right away (no need to press Save). Files are kept in the app's attachments folder on this computer.</p>
    <ul class="list att-list" data-att-list><li class="muted small">Loading…</li></ul>
    <div class="att-library" data-att-lib hidden>
      <div class="att-lib-head"><strong class="small">Local library</strong>
        <input type="text" data-att-lib-search placeholder="Search by name, file or compound…" aria-label="Search the local library">
        <button type="button" class="btn sm" data-att-lib-close>Close</button></div>
      <ul class="list att-list" data-att-lib-list></ul></div>
    <div class="att-add">
      <button type="button" class="btn sm" data-att-lib-open title="Attach a file or link already uploaded for another compound">Local library</button>
      <label class="btn sm">Upload files<input type="file" multiple data-att-file hidden
        accept=".pdf,.png,.jpg,.jpeg,.gif,.webp,.txt,.md,.csv,.doc,.docx,.xls,.xlsx,.pptx"></label>
      <input type="url" data-att-url placeholder="https://… link to a document or page" aria-label="Link address">
      <input type="text" data-att-title placeholder="Title (optional)" aria-label="Link title">
      <button type="button" class="btn sm" data-att-add-link>Add link</button>
    </div>
    <p class="muted small" style="margin:6px 0 0">PDF, images, text, CSV and Office files up to 15 MB.</p></div>`;
}
function bindAttachmentEditor(form, id, onChange) {
  const list = form.querySelector('[data-att-list]');
  if (!list) return;
  let current = new Map();
  const sharedNote = a => a.shared_with?.length ? `Shared with ${a.shared_with.map(u => u.name).join(', ')}` : '';
  const refresh = async () => {
    try {
      const rows = await api('GET', `compounds/${id}/attachments`);
      current = new Map(rows.map(a => [String(a.id), a]));
      list.innerHTML = rows.length ? rows.map(a => `<li data-att-row="${a.id}"><div class="att-main"><span class="att-icon" aria-hidden="true">${attIcon(a)}</span>
          <div class="att-text"><div class="title" data-att-title-text>${esc(a.title || a.original_name || a.url)}</div>
            <div class="att-rename" hidden><input type="text" data-att-rename value="${esc(a.title || a.original_name || '')}" aria-label="New name" maxlength="200">
              <button type="button" class="btn sm primary" data-att-rename-save="${a.id}">Save name</button><button type="button" class="btn sm" data-att-rename-cancel>Cancel</button>
              ${a.shared_with?.length ? `<span class="muted small">Renames it on all ${a.shared_with.length + 1} compounds.</span>` : ''}</div>
            <div class="muted small">${esc(attachmentMeta(a))}</div>
            ${a.shared_with?.length ? `<div class="muted small">${esc(sharedNote(a))}</div>` : ''}</div></div>
          <div class="choice"><button type="button" class="btn sm" data-att-rename-open>Rename</button>
          <button type="button" class="btn sm danger" data-att-del="${a.id}">Remove</button></div></li>`).join('')
        : '<li class="muted small">None yet.</li>';
    } catch (err) { list.innerHTML = `<li class="muted small">${esc(err.message)}</li>`; }
  };
  const readB64 = file => new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(String(r.result).split(',')[1] || '');
    r.onerror = () => rej(new Error(`Could not read ${file.name}`));
    r.readAsDataURL(file);
  });
  form.querySelector('[data-att-file]').addEventListener('change', async e => {
    const files = [...e.target.files]; e.target.value = '';
    for (const f of files) {
      if (f.size > 15 * 1024 * 1024) { toast(`${f.name} is over 15 MB`, true); continue; }
      try {
        await api('POST', `compounds/${id}/attachments`, { kind: 'file', name: f.name, title: f.name.replace(/\.[^.]+$/, ''), data: await readB64(f) });
        toast(`Attached ${f.name}`); onChange();
      } catch (err) { toast(`${f.name}: ${err.message}`, true); }
    }
    refresh();
  });
  const urlIn = form.querySelector('[data-att-url]'), titleIn = form.querySelector('[data-att-title]');
  const addLink = async () => {
    const url = urlIn.value.trim();
    if (!url) return urlIn.focus();
    try {
      await api('POST', `compounds/${id}/attachments`, { kind: 'link', url, title: titleIn.value.trim() });
      urlIn.value = titleIn.value = ''; toast('Link added'); onChange(); refresh();
    } catch (err) { toast(err.message, true); }
  };
  form.querySelector('[data-att-add-link]').addEventListener('click', addLink);
  [urlIn, titleIn].forEach(i => i.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); addLink(); } }));
  const renameMode = (row, on) => {
    row.querySelector('.att-rename').hidden = !on;
    row.querySelector('[data-att-title-text]').hidden = on;
    row.querySelector('[data-att-rename-open]').hidden = on;
    if (on) { const i = row.querySelector('[data-att-rename]'); i.focus(); i.select(); }
  };
  const saveName = async row => {
    const input = row.querySelector('[data-att-rename]'), title = input.value.trim();
    if (!title) { input.focus(); return toast('Enter a name', true); }
    try {
      await api('PUT', `attachments/${row.dataset.attRow}`, { title });
      toast('Renamed'); onChange(); refresh();
    } catch (err) { toast(err.message, true); }
  };
  list.addEventListener('keydown', e => {
    const row = e.target.matches('[data-att-rename]') && e.target.closest('[data-att-row]');
    if (!row) return;
    if (e.key === 'Enter') { e.preventDefault(); saveName(row); }  // don't submit the compound form
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); renameMode(row, false); }  // don't close the dialog
  });
  list.addEventListener('click', async e => {
    const row = e.target.closest('[data-att-row]');
    if (row && e.target.closest('[data-att-rename-open]')) return renameMode(row, true);
    if (row && e.target.closest('[data-att-rename-cancel]')) return renameMode(row, false);
    if (row && e.target.closest('[data-att-rename-save]')) return saveName(row);
    const b = e.target.closest('[data-att-del]');
    if (!b) return;
    const a = current.get(b.dataset.attDel);
    const msg = a?.shared_with?.length
      ? `Remove “${a.title}” from this compound? It stays attached to ${a.shared_with.map(u => u.name).join(', ')}.`
      : `Remove “${a?.title || 'this attachment'}”? No other compound uses it, so it is deleted${a?.kind === 'file' ? ' along with its file in the attachments folder' : ''}.`;
    if (!confirm(msg)) return;
    try {
      const r = await api('DELETE', `compounds/${id}/attachments/${b.dataset.attDel}`);
      toast(r.deleted ? 'Deleted' : 'Removed from this compound'); onChange(); refresh(); if (!lib.hidden) loadLibrary();
    } catch (err) { toast(err.message, true); }
  });

  /* Local library: attach something already uploaded or linked for another compound. */
  const lib = form.querySelector('[data-att-lib]'), libList = form.querySelector('[data-att-lib-list]');
  const libSearch = form.querySelector('[data-att-lib-search]');
  let library = [];
  const libText = a => [a.title, a.original_name, a.url, ...a.used_by.map(u => u.name)].filter(Boolean).join(' ').toLowerCase();
  const renderLibrary = () => {
    const q = libSearch.value.trim().toLowerCase();
    const available = library.filter(a => !a.already);
    const shown = available.filter(a => !q || libText(a).includes(q));
    libList.innerHTML = !library.length ? '<li class="muted small">The library is empty. Upload a file or add a link first.</li>'
      : !available.length ? '<li class="muted small">Everything in the library is already on this compound.</li>'
      : !shown.length ? '<li class="muted small">Nothing matches.</li>'
      : shown.map(a => `<li><div class="att-main"><span class="att-icon" aria-hidden="true">${attIcon(a)}</span><div class="att-text">
          <div class="title">${esc(a.title || a.original_name || a.url)}</div><div class="muted small">${esc(attachmentMeta(a))}</div>
          <div class="muted small">${a.used_by.length ? 'On ' + esc(a.used_by.map(u => u.name).join(', ')) : 'Not on any compound'}</div></div></div>
          <button type="button" class="btn sm primary" data-att-lib-add="${a.id}">Add</button></li>`).join('');
  };
  const loadLibrary = async () => {
    libList.innerHTML = '<li class="muted small">Loading…</li>';
    try { library = await api('GET', `attachments?for=${id}`); renderLibrary(); } catch (err) { libList.innerHTML = `<li class="muted small">${esc(err.message)}</li>`; }
  };
  const closeLibrary = () => { lib.hidden = true; form.querySelector('[data-att-lib-open]').focus(); };
  form.querySelector('[data-att-lib-open]').addEventListener('click', () => {
    if (!lib.hidden) return closeLibrary();
    lib.hidden = false; libSearch.value = ''; loadLibrary(); libSearch.focus();
  });
  form.querySelector('[data-att-lib-close]').addEventListener('click', closeLibrary);
  libSearch.addEventListener('input', renderLibrary);
  libSearch.addEventListener('keydown', e => {
    if (e.key === 'Enter') e.preventDefault();  // don't submit the compound form
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeLibrary(); }
  });
  libList.addEventListener('click', async e => {
    const b = e.target.closest('[data-att-lib-add]');
    if (!b) return;
    b.disabled = true;
    try {
      await api('POST', `compounds/${id}/attachments`, { kind: 'existing', attachment_id: +b.dataset.attLibAdd });
      const a = library.find(x => String(x.id) === b.dataset.attLibAdd);
      if (a) a.already = true;
      toast(`Attached ${a?.title || 'it'} from the library`); onChange(); refresh(); renderLibrary();
    } catch (err) { b.disabled = false; toast(err.message, true); }
  });
  refresh();
  return refresh;
}

/* The shared dialog closes on a click outside it (the backdrop), asking first when the form has been edited.
   Edits are found by comparing field values against a snapshot taken on open, so values filled in by
   tools (PubChem, page import) count too. */
const formSnapshot = form => Array.from(form.elements, el => el.dataset.noDirty !== undefined ? '' :  // e.g. a list filter
  el.type === 'checkbox' || el.type === 'radio' ? el.checked : el.type === 'file' ? el.files.length : el.value).join('\u0001');
function showModal(dlg, form) {
  dlg.showModal();
  form._snapshot = formSnapshot(form);
}
function modalCanClose() {
  const form = $('#modal-form');
  return form._snapshot === undefined || formSnapshot(form) === form._snapshot || confirm('Discard your changes?');
}
{
  const dlg = $('#modal');
  let downOnBackdrop = false;  // a drag that starts inside (selecting text) and ends outside must not close
  dlg.addEventListener('mousedown', e => { downOnBackdrop = e.target === dlg; });
  dlg.addEventListener('click', e => {
    if (e.target !== dlg || !downOnBackdrop) return;
    const r = dlg.getBoundingClientRect();  // the dialog box itself also targets dlg on its padding edge
    const inside = e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
    if (!inside && modalCanClose()) dlg.close();
  });
  dlg.addEventListener('cancel', e => { if (!modalCanClose()) e.preventDefault(); });  // Escape asks too
}

function openMerge(id) {
  const others = state.detailOthers || [];
  const form = $('#modal-form'), dlg = $('#modal');
  form.innerHTML = `<h2>Merge into another compound</h2>
    <p class="muted small">This compound is removed. Its name and aliases become aliases of the one you choose, so its orders and
    inventory link there. Empty fields on that compound are filled from this one, notes are combined, and protocols and doses are renamed.</p>
    <label class="field">Merge into<select name="into" required><option value=""></option>${others.map(o => `<option value="${o.id}">${esc(o.name)}</option>`).join('')}</select></label>
    <div class="form-actions"><button type="button" class="btn" data-form="cancel">Cancel</button><button class="btn primary">Merge</button></div>`;
  form.onsubmit = async e => {
    e.preventDefault();
    try {
      const r = await api('POST', `compounds/${id}/merge`, { into: form.elements.into.value });
      dlg.close(); toast('Merged'); state.cache = {}; location.hash = `compounds/${r.id}`;
    } catch (err) { toast(err.message, true); }
  };
  form.querySelector('[data-form=cancel]').onclick = () => dlg.close();
  showModal(dlg, form);
}

/* PubChem inside the compound form. "Look up by name" finds the CID; "Fill from CID" uses the CID field. Both read
   the PubChem record, fill CID / formula / weight, fill Summary and Half-life only when empty, and list the rest
   (indication, drug classes, mechanism, storage, other half-life values, synonyms) for the user to apply.
   Nothing is saved until Save. */
const PUBCHEM_SECTIONS = [
  ['description', 'Description', 'summary', 'Use as summary'],
  ['half_life', 'Half-life', null, null],
  ['indication', 'Indication', 'notes', 'Add to notes'],
  ['drug_classes', 'Drug classes', 'notes', 'Add to notes'],
  ['mechanism', 'Mechanism of action', 'notes', 'Add to notes'],
  ['storage', 'Storage (chemical handling)', 'storage', 'Use as storage'],
];
function bindPubchem(form) {
  const out = form.querySelector('#pubchem-result');
  const el = n => form.elements[n];
  const key = s => s.toLowerCase().replace(/[^a-z0-9]+/g, '');
  const appendLine = (name, line) => {
    const cur = el(name).value.split('\n').map(s => s.trim()).filter(Boolean);
    if (!cur.some(c => key(c) === key(line))) el(name).value = [...cur, line].join('\n');
  };
  const appendBlock = (name, block) => {
    const cur = el(name).value.trim();
    if (!cur.includes(block)) el(name).value = cur ? `${cur}\n\n${block}` : block;
  };
  let rec = null;
  const cite = (label, entry) => appendLine('reference_links', `${label}: ${entry.source} via PubChem CID ${rec.cid}${entry.source_url ? ' ' + entry.source_url : ''}`);
  const sourceHtml = e => e.source_url
    ? `<a href="${esc(e.source_url)}" target="_blank" rel="noopener noreferrer">${esc(e.source)}</a>` : esc(e.source);
  const textHtml = t => t.length > 320
    ? `<details><summary>${esc(t.slice(0, 300))}… <span class="muted">more</span></summary>${multiline(t)}</details>` : multiline(t);

  async function run(body, btn) {
    btn.disabled = true; out.innerHTML = '<span class="muted small">Reading the PubChem record…</span>';
    try {
      const r = await api('POST', 'pubchem', body);
      if (!r.found) {
        out.innerHTML = `<span class="muted small">No PubChem match for ${esc(r.tried.join(', '))}. Many research peptides and blends are not listed. Add an alias with another spelling, or enter a CID and use Fill from CID.</span>`;
        return;
      }
      rec = r;
      const filled = ['CID', 'formula', 'weight'];
      el('pubchem_cid').value = r.cid; el('molecular_formula').value = r.formula || ''; el('molecular_weight').value = r.weight ?? '';
      appendLine('reference_links', `PubChem CID ${r.cid}: ${r.url}`);
      const desc = r.sections.description[0];
      if (desc && !el('summary').value.trim()) { el('summary').value = desc.text; cite('Summary', desc); filled.push('summary'); }
      const hl = r.half_life_candidates[0];
      if (hl && !el('half_life_hours').value) { el('half_life_hours').value = hl.hours; cite('Half-life', r.sections.half_life[0]); filled.push(`half-life (${fmtNum(hl.hours)} h)`); }
      const sections = PUBCHEM_SECTIONS.filter(([k]) => r.sections[k]?.length).map(([k, label, target, verb]) => `
        <div class="pc-section"><div class="eyebrow">${esc(label)}</div>
        ${k === 'half_life' && r.half_life_candidates.length ? `<div class="chips" style="margin:4px 0">${r.half_life_candidates.map(c =>
          `<button type="button" class="badge chip" data-hl="${c.hours}" title="From “${esc(c.match)}”">Set ${esc(fmtNum(c.hours))} h${c.range ? ' (range midpoint)' : ''}</button>`).join('')}</div>` : ''}
        ${r.sections[k].map((e, i) => `<div class="pc-entry"><div class="muted">${sourceHtml(e)}</div><div>${textHtml(e.text)}</div>
          ${target ? `<button type="button" class="btn sm" data-apply="${k}" data-i="${i}">${verb}</button>` : ''}</div>`).join('')}</div>`).join('');
      out.innerHTML = `<div class="small">
        <strong>${esc(r.title)}</strong> · CID ${esc(r.cid)}${r.moved_from ? ` (record moved from CID ${esc(r.moved_from)})` : ''}${r.matched ? ` · matched “${esc(r.matched)}”` : ''}
        · <a href="${esc(r.url)}" target="_blank" rel="noopener noreferrer">open on PubChem</a>
        <div style="margin:4px 0 8px">Filled ${esc(filled.join(', '))}. Summary and half-life are only filled when empty. Check everything before saving.</div>
        ${sections || '<div class="muted">This record has no description, pharmacology or storage text.</div>'}
        ${r.synonyms.length ? `<div class="pc-section"><div class="eyebrow">Synonyms: click to add as an alias</div><div class="chips">${r.synonyms.map(s =>
          `<button type="button" class="badge chip" data-syn="${esc(s)}">${esc(s)}</button>`).join('')}</div></div>` : ''}</div>`;
      out.querySelectorAll('[data-syn]').forEach(b => b.addEventListener('click', () => { appendLine('aliases', b.dataset.syn); b.classList.add('ok'); b.disabled = true; }));
      out.querySelectorAll('[data-hl]').forEach(b => b.addEventListener('click', () => {
        el('half_life_hours').value = b.dataset.hl; cite('Half-life', r.sections.half_life[0]);
        out.querySelectorAll('[data-hl]').forEach(x => x.classList.toggle('ok', x === b)); toast(`Half-life set to ${b.dataset.hl} h`);
      }));
      out.querySelectorAll('[data-apply]').forEach(b => b.addEventListener('click', () => {
        const [k, label, target] = PUBCHEM_SECTIONS.find(s => s[0] === b.dataset.apply);
        const entry = r.sections[k][+b.dataset.i];
        if (target === 'notes') appendBlock('notes', `${label} (${entry.source}): ${entry.text}`);
        else el(target).value = entry.text;
        cite(label, entry); b.textContent = 'Added'; b.disabled = true;
      }));
    } catch (err) { out.innerHTML = ''; toast(err.message, true); } finally { btn.disabled = false; }
  }
  form.querySelector('[data-form=pubchem]')?.addEventListener('click', e => {
    const name = el('name').value.trim();
    if (!name) return toast('Enter a name first', true);
    run({ name, aliases: el('aliases').value }, e.currentTarget);
  });
  form.querySelector('[data-form=pubchem-cid]')?.addEventListener('click', e => {
    const cid = el('pubchem_cid').value.trim();
    if (!/^\d+$/.test(cid)) { el('pubchem_cid').focus(); return toast('Enter a PubChem CID (a number) in the PubChem CID field first', true); }
    run({ cid }, e.currentTarget);
  });
}
/* Import from page inside the compound form. Reads one page by its link (or pasted text / HTML) through the app,
   split into sections by heading. Nothing is applied automatically: each section has buttons for the field it
   suits, and every applied item adds the page to References. Vendor pages are marketing copy, so the panel says so. */
// section kind -> [badge, field it suits, field name in the button]; the rest can only go to Notes
const PAGE_KINDS = {
  summary: ['Overview', 'summary', 'overview'], storage: ['Storage', 'storage', 'storage'],
  reconstitution: ['Reconstitution', 'reconstitution', 'reconstitution'],
  dosage: ['Dosing / protocol', 'protocol_overview', 'protocol overview'],
  cycling: ['Cycling', 'cycling', 'cycling'],
  research: ['Research', 'research_applications', 'research applications'],
  benefits: ['Benefits', 'benefits', 'benefits'], effects: ['Benefits', 'benefits', 'benefits'],
  side_effects: ['Side effects', 'side_effects', 'side effects'],
  results: ['Results & timeline', 'results_timeline', 'results & timeline'],
  stacking: ['Stacking', 'stacking', 'stacking'],
  lifestyle: ['Lifestyle', 'lifestyle', 'lifestyle factors'], references: ['References', 'reference_links', 'references'],
  regulatory: ['Regulatory', 'regulatory_status', 'regulatory status'],
  components: ['Blend composition', 'components', 'blend composition'],
  mechanism: ['Mechanism of action', 'mechanism_of_action', 'mechanism of action'],
  pharmacokinetics: ['Pharmacokinetics', 'pharmacokinetics', 'pharmacokinetics'],
  contraindications: ['Contraindications', 'contraindications', 'contraindications'],
  warnings: ['Warnings & precautions', 'warnings', 'warnings & precautions'],
  interactions: ['Drug interactions', 'drug_interactions', 'drug interactions'],
  half_life: ['Half-life', null], specs: ['Specifications', null], safety: ['Safety', null],
  faq: ['FAQ', null], other: ['Other', null],
};
// every text field a section can be sent to with "Use in another field…": [field, label]
const PAGE_TARGETS = [['summary', 'Overview'], ['protocol_overview', 'Protocol overview'], ['cycling', 'Cycling'], ['reconstitution', 'Reconstitution'],
  ['storage', 'Storage'], ['stacking', 'Stacking'], ['research_applications', 'Research applications'], ['benefits', 'Benefits'],
  ['results_timeline', 'Results & timeline'], ['side_effects', 'Side effects'],
  ['mechanism_of_action', 'Mechanism of action'], ['pharmacokinetics', 'Pharmacokinetics'], ['contraindications', 'Contraindications'],
  ['warnings', 'Warnings & precautions'], ['drug_interactions', 'Drug interactions'], ['lifestyle', 'Lifestyle factors'],
  ['regulatory_status', 'Regulatory status'], ['components', 'Blend composition'], ['reference_links', 'References'], ['notes', 'Notes']];
const FIELD_LABELS = Object.fromEntries([...PAGE_TARGETS, ['typical_dose', 'Typical dose'], ['typical_frequency', 'Typical frequency']]);
/* Is (most of) a text already in one of these [label, value, set] fields? Compares its longer lines, ignoring case,
   spaces and punctuation; returns the first field holding 60 % or more of them, else null. */
function textCopiedIn(text, candidates) {
  const lines = String(text || '').split('\n').map(normText).filter(l => l.length > 40);
  const whole = normText(text);
  if (!lines.length && whole.length < 40) return null;
  for (const [label, value] of candidates) {
    const hay = normText(value);
    if (hay && (lines.length ? lines.filter(l => hay.includes(l)).length / lines.length >= 0.6 : hay.includes(whole))) return [label, value, arguments[1].find(c => c[0] === label)?.[2]];
  }
  return null;
}
// every text field of the compound form as [label, value, set(newValue)], route tabs included (all routes' values)
function formTexts(form, except = []) {
  const routeTexts = form._routeTabs?.texts();
  const out = PAGE_TARGETS.filter(([k]) => !except.includes(k) && k !== 'reference_links' && form.elements[k] && !(routeTexts && ROUTE_FIELDS.includes(k)))
    .map(([k, label]) => [label, form.elements[k].value, v => { form.elements[k].value = v; }]);
  if (routeTexts) out.push(...routeTexts.filter(t => !except.includes(t[2]))
    .map(([label, value, k, route]) => [label, value, v => form._routeTabs.setText(route, k, v)]));
  return out;
}
const PAGE_SUGGESTED = new Set(['summary', 'storage', 'reconstitution', 'dosage', 'research', 'effects', 'benefits', 'side_effects', 'results', 'stacking', 'lifestyle', 'regulatory', 'references', 'half_life', 'specs',
  'mechanism', 'pharmacokinetics', 'contraindications', 'warnings', 'interactions', 'components', 'cycling']);
const FACT_LABELS = { cas: 'CAS', sequence: 'Sequence', purity: 'Purity', form: 'Form', developer: 'Developer', half_life: 'Half-life',
  pubchem: 'PubChem', vial: 'Vial', water: 'Water', cycle: 'Cycle' };
function pageImportHtml() {
  return `<div class="pubchem page-import"><strong class="small">Import from page</strong>
    <input type="url" data-pi-url placeholder="https://… product page or article" aria-label="Page address">
    <button type="button" class="btn" data-pi-read>Read page</button>
    <button type="button" class="btn" data-pi-paste-open>Paste text</button>
    <button type="button" class="btn" data-pi-label title="Read this compound's FDA label from DailyMed">FDA label</button>
    <div class="pi-recipes" data-pi-recipes></div>
    <div class="pi-history" data-pi-history></div>
    <div class="pi-paste" data-pi-paste hidden>
      <textarea data-pi-text rows="6" placeholder="Open the page in your browser, press Ctrl+A then Ctrl+C, and paste here. Headings on their own line become sections."
        aria-label="Pasted page text"></textarea>
      <input type="url" data-pi-source placeholder="Copied from (page address, optional): it is cited in References" aria-label="Address the text was copied from">
      <div class="choice"><button type="button" class="btn sm primary" data-pi-read-text>Read text</button>
        <button type="button" class="btn sm" data-pi-paste-close>Close</button></div></div>
    <span class="muted small" style="flex-basis:100%">Splits the page into sections you can apply to the matching field (Summary, Protocol overview, Research applications, Storage, Mechanism of action, Drug interactions, References, ...) or to Notes. <strong>FDA label</strong> reads the compound's official label from DailyMed instead (US-approved medications), section by section. Your sources are buttons for the sites you read often: they find this compound's page and mark the sections you used last time. Dosing tables and dose lines are offered as dosage chart rows. Nothing is applied until you click, or saved until you press Save. Vendor pages are marketing copy: check anything you use.</span>
    <div id="page-import-result"></div></div>`;
}
// Form: powder shows vial amount + water to add; premixed shows concentration + vial volume
function bindVialForm(form) {
  const sel = form.elements.std_form;
  if (!sel) return;
  const show = () => {
    const pre = sel.value === 'premixed';
    ['std_vial_amount', 'std_water_ml'].forEach(k => { form.elements[k].closest('.field').hidden = pre; });
    ['std_concentration', 'std_volume_ml'].forEach(k => { form.elements[k].closest('.field').hidden = !pre; });
  };
  sel.addEventListener('change', show);
  show();
}
/* Notes is where imports overflow, so it collects copies: remove the blocks another field already has (an imported
   block's "Heading (source):" lead is ignored when comparing) and blocks repeated within Notes itself. */
function bindNotesTidy(form) {
  const notes = form.elements.notes;
  if (!notes) return;
  notes.closest('label').insertAdjacentHTML('afterend', `<div class="field wide notes-tidy"><div class="choice">
    <button type="button" class="btn sm" data-notes-tidy>Tidy duplicates in Notes</button>
    <span class="small muted">Removes from Notes what another field (or Notes itself) already has.</span></div></div>`);
  form.querySelector('[data-notes-tidy]').addEventListener('click', () => {
    const others = formTexts(form, ['notes']);
    const seen = new Set(), keep = [];
    let removed = 0;
    for (const block of notes.value.split(/\n\s*\n/)) {
      if (!block.trim()) continue;
      const body = block.replace(/^[^\n]{1,160}?\([^)\n]{1,80}\):\s*/, '');
      const key = normText(body);
      if (seen.has(key) || textCopiedIn(body, others)) { removed++; continue; }
      seen.add(key); keep.push(block.trim());
    }
    if (!removed) return toast('No duplicates in Notes');
    notes.value = keep.join('\n\n');
    toast(`Removed ${removed} block${removed === 1 ? '' : 's'} from Notes. Save to keep the change.`);
  });
}

/* ======================================================================= new source (a recipe made on purpose)
   Name, one compound's page (read, or pasted for a paste-only site), a field for each heading to remember, and the
   address pattern learned from the page's address. Opens in its own dialog, so it works over the compound form. */
const RECIPE_TARGETS = new Set(PAGE_TARGETS.map(([k]) => k));
const slugWords = name => String(name || '').toLowerCase().match(/[a-z0-9]+/g) || [];
function lookupExample(lookup, name) {
  const w = slugWords(name);
  if (!lookup || !w.length) return '';
  return lookup.replace('{slug}', w.join('-')).replace('{slug_}', w.join('_')).replace('{slugx}', w.join(''))
    .replace('{query}', encodeURIComponent(name));
}
async function openNewSource({ compound = '', aliases = '', onDone = null } = {}) {
  const dlg = $('#modal2'), form = $('#modal2-form');
  try { await loadRows('compounds'); } catch { /* the name list is a convenience */ }
  let read = null, learned = null, saved = null;
  form.innerHTML = `<h2>New source</h2>
    <p class="muted small">A source is a button under <em>Your sources</em> in Import from page. It finds a compound's page on one
      site and marks the sections you choose here. It keeps headings and field names only, never code.</p>
    <div class="form-grid">
      <label class="field">Button name<input type="text" data-ns="name" placeholder="e.g. Peptide Wiki"></label>
      <label class="field">This page is about<input type="text" data-ns="compound" list="dl-compounds" value="${esc(compound)}" placeholder="e.g. BPC-157"></label>
      <label class="field wide">Address of one compound's page<input type="url" data-ns="url" placeholder="https://site.com/peptides/bpc-157"></label>
      <label class="check wide"><input type="checkbox" data-ns="paste"> Paste only: the app never fetches this site. Open the page in your browser, press Ctrl+A then Ctrl+C, and paste it below.</label>
      <label class="field wide" data-ns-paste hidden>The page's text<textarea data-ns="text" rows="6" placeholder="Paste the whole page here"></textarea></label>
    </div>
    <div class="choice"><button type="button" class="btn primary" data-ns-read>Read the page</button><span class="muted small" data-ns-status></span></div>
    <div data-ns-result></div>
    <div class="form-actions"><button type="button" class="btn" data-ns-close>Close</button></div>${datalists()}`;
  const v = k => form.querySelector(`[data-ns="${k}"]`), status = t => { form.querySelector('[data-ns-status]').textContent = t; };
  const out = form.querySelector('[data-ns-result]');
  const names = () => [v('compound').value.trim(), ...(v('compound').value.trim() === compound ? aliases.split('\n') : [])].filter(Boolean);
  const otherName = () => (v('compound').value.trim().toLowerCase() === 'tb-500' ? 'BPC-157' : 'TB-500');
  form.onsubmit = e => e.preventDefault();  // Enter in a box doesn't close the dialog
  form.querySelector('[data-ns-close]').onclick = () => dlg.close();
  dlg.onclose = () => { dlg.onclose = null; if (saved) onDone?.(saved); };
  v('paste').onchange = () => { form.querySelector('[data-ns-paste]').hidden = !v('paste').checked; };

  function showExample() {
    const lk = v('lookup').value.trim(), ex = form.querySelector('[data-ns-example]');
    ex.innerHTML = !lk ? 'No address: the button offers likely pages from the site\'s sitemap or search instead.'
      : /\{(slug|slug_|slugx|query)\}/.test(lk) ? `For ${esc(otherName())} the button opens <code>${esc(lookupExample(lk, otherName()))}</code>`
      : '<span class="pi-warn">Put {slug} (or {slugx}, {slug_}, {query}) where the compound\'s name goes.</span>';
  }
  function showResult() {
    const remembered = new Map((read.recipe?.matched || []).map(m => [m.section, m.field]));
    const rows = read.sections.map((sec, i) => {
      const [label, guess] = PAGE_KINDS[sec.kind] || PAGE_KINDS.other;
      const pick = remembered.get(i) || (PAGE_SUGGESTED.has(sec.kind) && RECIPE_TARGETS.has(guess) ? guess : '');
      return `<tr><td><strong>${esc(sec.heading)}</strong><details class="small"><summary class="muted">${esc(label)} · preview</summary>
          ${multiline(sec.text.slice(0, 400))}${sec.text.length > 400 ? '…' : ''}</details></td>
        <td><select data-ns-field="${i}" aria-label="Field for ${esc(sec.heading)}"><option value="">Skip</option>${PAGE_TARGETS.map(([k, l]) =>
          `<option value="${k}" ${k === pick ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></td></tr>`;
    }).join('');
    out.innerHTML = `<div class="ns-result">
      ${learned.existing ? `<div class="pi-warn small">You already have a source for ${esc(learned.host)}: “${esc(learned.existing)}”. Saving adds these headings to it.</div>` : ''}
      ${read.sections.length ? `<p class="small"><strong>${read.sections.length} headings</strong> on “${esc(read.title || learned.host)}”. Pick a field for each one to remember; the rest stay Skip.</p>
        <div class="table-wrap"><table class="ns-map"><thead><tr><th>Heading on the page</th><th>Goes to</th></tr></thead><tbody>${rows}</tbody></table></div>`
        : '<div class="pi-warn small">No headings were found on this page. If it looks full in your browser, tick Paste only and paste its text.</div>'}
      <label class="field">Address pattern<input type="text" data-ns="lookup" value="${esc(learned.lookup || '')}" placeholder="https://${esc(learned.host)}/…/{slug}"></label>
      <div class="muted small" data-ns-example></div>
      <div class="choice" style="margin-top:10px"><button type="button" class="btn primary" data-ns-save ${read.sections.length ? '' : 'disabled'}>Save source</button></div>
      <div class="ns-try" data-ns-try hidden><strong class="small">Try with another compound</strong>
        <div class="choice"><input type="text" data-ns="try" list="dl-compounds" value="${esc(otherName())}" aria-label="Another compound">
          <button type="button" class="btn" data-ns-try-go>Try</button></div><div class="small" data-ns-try-out></div></div></div>`;
    v('lookup').addEventListener('input', showExample);
    showExample();
  }
  async function readPage() {
    const url = v('url').value.trim(), name = v('compound').value.trim();
    if (!/^https?:\/\/[^\s/]+\.[^\s]+/i.test(url)) return toast('Enter the full address of one compound\'s page (https://…)', true);
    if (!name) return toast('Enter which compound the page is about', true);
    if (v('paste').checked && !v('text').value.trim()) return toast('Paste the page\'s text first', true);
    const btn = form.querySelector('[data-ns-read]');
    btn.disabled = true; status(v('paste').checked ? 'Reading the text…' : 'Reading the page…'); out.innerHTML = '';
    try {
      const body = v('paste').checked ? { text: v('text').value, source: url } : { url };
      [read, learned] = await Promise.all([api('POST', 'page-import', { ...body, name, aliases: names().slice(1).join('\n') }),
        api('POST', 'source-recipes/learn', { url, name })]);
      if (!v('name').value.trim()) v('name').value = learned.existing || read.site || learned.host;
      status(''); saved = null; showResult();
    } catch (err) { status(''); out.innerHTML = `<div class="pi-warn small">${esc(err.message)}</div>`; }
    finally { btn.disabled = false; }
  }
  async function save(btn) {
    const mapping = [...form.querySelectorAll('[data-ns-field]')].filter(sel => sel.value)
      .map(sel => ({ heading: read.sections[+sel.dataset.nsField].heading, field: sel.value }));
    if (!mapping.length) return toast('Pick a field for at least one heading', true);
    if (!v('name').value.trim()) return toast('Give the button a name', true);
    btn.disabled = true;
    try {
      saved = await api('POST', 'source-recipes', { host: learned.host, name: v('name').value.trim(), mapping, names: names(),
        url: v('url').value.trim(), paste_only: v('paste').checked });
      const lk = v('lookup').value.trim();
      if (lk !== (saved.lookup || '')) saved = await api('PUT', `source-recipes/${saved.id}`, { lookup: lk });
      toast(`Saved “${saved.name}”: ${saved.mapping.length} heading${saved.mapping.length === 1 ? '' : 's'}`);
      form.querySelector('[data-ns-try]').hidden = false;
      btn.textContent = 'Save changes';
    } catch (err) { toast(err.message, true); }
    finally { btn.disabled = false; }
  }
  async function tryIt(btn) {
    const name = v('try').value.trim(), box = form.querySelector('[data-ns-try-out]');
    if (!name) return toast('Enter a compound to try', true);
    btn.disabled = true; box.textContent = 'Looking…';
    try {
      const res = await api('POST', `source-recipes/${saved.id}/find`, { name, aliases: '' });
      if (res.page) {
        const r = res.page.recipe;
        box.innerHTML = `<span class="badge ${r.matched.length === r.expected ? 'ok' : 'warn'}">${r.matched.length} of ${r.expected} fields</span>
          found on <a href="${esc(res.page.url)}" target="_blank" rel="noopener noreferrer">${esc(shortUrl(res.page.url))}</a>`;
      } else if (res.paste) {
        box.innerHTML = `Paste only: for ${esc(name)} the button opens <a href="${esc(res.paste)}" target="_blank" rel="noopener noreferrer">${esc(shortUrl(res.paste))}</a> for you to copy.`;
      } else {
        box.innerHTML = `Not at the address.${res.candidates.length ? ` Likely pages: ${res.candidates.slice(0, 5).map(c =>
          `<a href="${esc(c.url)}" target="_blank" rel="noopener noreferrer">${esc(c.title || shortUrl(c.url))}</a>`).join(', ')}.` : ' No likely pages found.'}
          Check the address pattern above.`;
      }
    } catch (err) { box.innerHTML = `<span class="pi-warn">${esc(err.message)}</span>`; }
    finally { btn.disabled = false; }
  }
  form.addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.matches('[data-ns-read]')) readPage();
    else if (b.matches('[data-ns-save]')) save(b);
    else if (b.matches('[data-ns-try-go]')) tryIt(b);
  });
  form.addEventListener('keydown', e => {
    if (e.key !== 'Enter' || e.target.tagName === 'TEXTAREA') return;
    e.preventDefault();
    if (e.target.matches('[data-ns="try"]')) form.querySelector('[data-ns-try-go]').click();
    else if (['name', 'compound', 'url'].includes(e.target.dataset.ns)) readPage();
  });
  dlg.showModal();
  (compound ? v('url') : v('name')).focus();
}

/* ======================================================================= picture viewer
   A larger view of pictures (a future buy's ad, a form's thumbnails): ‹ › or the arrow keys for the next one, Esc or a
   click outside the picture to close, and a link to the full-size file. */
function openImageViewer(images, start = 0, title = '') {
  const dlg = $('#img-viewer');
  let i = Math.max(0, Math.min(start, images.length - 1));
  const step = d => { i = (i + d + images.length) % images.length; show(); };
  const show = () => {
    const im = images[i], src = imageSrc(im), many = images.length > 1;
    dlg.innerHTML = `<div class="iv-bar"><span class="iv-title">${esc([title, many ? `${i + 1} of ${images.length}` : '', im.caption].filter(Boolean).join(' · '))}</span>
        <a class="btn sm" href="${esc(src)}" target="_blank" rel="noopener noreferrer">Open full size ↗</a>
        <button type="button" class="btn sm" data-iv-close aria-label="Close">✕</button></div>
      <div class="iv-stage">${many ? '<button type="button" class="iv-nav" data-iv="-1" aria-label="Previous picture">‹</button>' : ''}
        <img src="${esc(src)}" alt="${esc(im.caption || title || 'Picture')}" referrerpolicy="no-referrer">
        ${many ? '<button type="button" class="iv-nav" data-iv="1" aria-label="Next picture">›</button>' : ''}</div>`;
  };
  dlg.onclick = e => {
    if (e.target === dlg || e.target.matches('.iv-stage') || e.target.closest('[data-iv-close]')) return dlg.close();
    const nav = e.target.closest('[data-iv]');
    if (nav) step(+nav.dataset.iv);
  };
  dlg.onkeydown = e => {
    if (images.length > 1 && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) { e.preventDefault(); step(e.key === 'ArrowLeft' ? -1 : 1); }
  };
  show();
  dlg.showModal();
  dlg.querySelector('[data-iv-close]').focus();
}

/* ======================================================================= compound images (form) */
async function shrinkImage(file, max = 1200) {
  // re-encode in the browser: big photos become ~100-300 KB WebP (JPEG where WebP can't be written)
  const bmp = await createImageBitmap(file);
  const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bmp.width * k); canvas.height = Math.round(bmp.height * k);
  canvas.getContext('2d').drawImage(bmp, 0, 0, canvas.width, canvas.height);
  let blob = await new Promise(res => canvas.toBlob(res, 'image/webp', .86));
  if (!blob || blob.type !== 'image/webp') blob = await new Promise(res => canvas.toBlob(res, 'image/jpeg', .88));
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}
function bindImageEditor(form) {
  const box = form.querySelector('[data-images]');
  if (!box) return;
  const hidden = box.querySelector('input[type=hidden]'), list = box.querySelector('[data-img-list]');
  let items = parseImages(hidden.value);
  const plain = 'plain' in box.dataset;  // a future buy's ad pictures: no pill details
  const sync = () => { hidden.value = items.length ? JSON.stringify(items) : ''; form._pillRefresh?.(); };
  const thumb = im => im.kind === 'pill' ? pillPairSvg(im.pill, 'img-thumb pill')
    : `<img class="img-thumb" src="${esc(imageSrc(im))}" alt="" referrerpolicy="no-referrer">`;
  const render = () => {
    list.innerHTML = items.map((im, i) => `<div class="img-item">${thumb(im)}
      <input type="text" data-img-cap="${i}" value="${esc(im.caption || '')}" placeholder="Caption" aria-label="Caption for image ${i + 1}">
      ${im.kind === 'pill' || plain ? '' : `<details class="img-pill" ${hasPillInfo(im.pill_info) ? 'open' : ''}><summary class="small">Pill details</summary>
        ${[['description', 'e.g. white round tablet 10 mm'], ['strength', 'Strength, e.g. 10 mg'], ['imprint', 'Imprint, front;back'], ['ndc', 'NDC'], ['labeler', 'Maker']].map(([k, ph]) =>
          `<input type="text" data-img-pill="${i}:${k}" value="${esc(im.pill_info?.[k] || '')}" placeholder="${ph}" aria-label="${ph} (image ${i + 1})">`).join('')}
        <span class="small muted">Shown in the Quick reference Pill row while this picture is up.</span></details>`}
      <div class="choice"><button type="button" class="btn sm" data-img-move="${i}:-1" ${i ? '' : 'disabled'} aria-label="Move earlier">←</button>
        <button type="button" class="btn sm" data-img-move="${i}:1" ${i < items.length - 1 ? '' : 'disabled'} aria-label="Move later">→</button>
        <button type="button" class="btn sm danger" data-img-del="${i}" aria-label="Remove image">×</button></div></div>`).join('')
      || `<div class="small muted">${plain ? 'No picture yet.' : 'No images yet. The default picture is always shown first.'}</div>`;
  };
  const add = im => {
    if (items.length >= 12) return toast('Up to 12 images can be added', true);
    items.push(im); sync(); render();
  };
  form._addImage = add;
  form._imageItems = () => items;
  form._removeImages = test => { items = items.filter(im => !test(im)); sync(); render(); };
  box.querySelector('[data-img-file]').addEventListener('change', async e => {
    const files = [...e.target.files];
    e.target.value = '';
    for (const file of files) {
      try {
        const { name } = await api('POST', 'images', { data: await shrinkImage(file) });
        add({ kind: 'file', name, caption: file.name.replace(/\.[^.]+$/, '') });
      } catch (err) { toast(`${file.name}: ${err.message}`, true); }
    }
  });
  // a screenshot on the clipboard (Ctrl+V anywhere in the form) is uploaded like a file
  form.addEventListener('paste', async e => {
    const files = [...(e.clipboardData?.files || [])].filter(f => f.type.startsWith('image/'));
    if (!files.length) return;
    e.preventDefault();
    for (const file of files) {
      try {
        const { name } = await api('POST', 'images', { data: await shrinkImage(file) });
        add({ kind: 'file', name, caption: '' });
        toast('Picture added');
      } catch (err) { toast(err.message, true); }
    }
  });
  const urlIn = box.querySelector('[data-img-url]');
  const addUrl = () => {
    const url = urlIn.value.trim();
    if (!/^https:\/\/\S+$/i.test(url)) return toast('Enter an https:// link to an image', true);
    add({ kind: 'url', url, caption: '' }); urlIn.value = '';
  };
  box.querySelector('[data-img-add-url]').addEventListener('click', addUrl);
  urlIn.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); addUrl(); } });
  list.addEventListener('input', e => {
    const c = e.target.closest('[data-img-cap]');
    if (c) { items[+c.dataset.imgCap].caption = c.value; sync(); }
    const pf = e.target.closest('[data-img-pill]');
    if (pf) {
      const [i, k] = pf.dataset.imgPill.split(':');
      items[+i].pill_info = { ...(items[+i].pill_info || {}), [k]: pf.value };
      sync();
    }
  });
  list.addEventListener('click', e => {
    const thumb = e.target.closest('img.img-thumb');
    if (thumb) {  // a larger view of this picture
      const pics = items.filter(im => im.kind !== 'pill'), at = [...list.querySelectorAll('.img-item')].indexOf(thumb.closest('.img-item'));
      return openImageViewer(pics, Math.max(0, pics.indexOf(items[at])), form.elements.namedItem('item')?.value || form.elements.namedItem('name')?.value || '');
    }
    const mv = e.target.closest('[data-img-move]'), del = e.target.closest('[data-img-del]');
    if (mv) {
      const [i, d] = mv.dataset.imgMove.split(':').map(Number);
      [items[i], items[i + d]] = [items[i + d], items[i]];
    } else if (del) items.splice(+del.dataset.imgDel, 1);
    else return;
    sync(); render();
  });
  render();
}

/* ======================================================================= pill identifier */
function pillToolHtml() {
  return `<div class="pubchem pill-box"><strong class="small">Pill identifier</strong>
    <input type="text" data-pill-ndc placeholder="NDC (optional), e.g. 0597-0152" aria-label="NDC code">
    <button type="button" class="btn" data-pill-search>Search DailyMed</button>
    <span class="muted small">Reads the FDA labels on DailyMed (by this compound's name and aliases, or an NDC) and draws each tablet or capsule front and back from its colour, shape, size, score and imprint. US-labelled medications only; research peptides have none.</span>
    <div id="pill-current"></div><div id="pill-result"></div></div>`;
}
function bindPillTool(form) {
  const box = form.querySelector('.pill-box');
  if (!box) return;
  const out = box.querySelector('#pill-result'), current = box.querySelector('#pill-current');
  const ndcIn = box.querySelector('[data-pill-ndc]'), btn = box.querySelector('[data-pill-search]');
  const el = n => form.elements[n];
  const key = s => s.toLowerCase().replace(/[^a-z0-9]+/g, '');
  const appendLine = (name, line) => {
    const cur = el(name).value.split('\n').map(s => s.trim()).filter(Boolean);
    if (!cur.some(c => key(c) === key(line))) el(name).value = [...cur, line].join('\n');
  };
  let r = null, filter = '';
  const saved = () => { try { return el('pill').value ? JSON.parse(el('pill').value) : null; } catch { return null; } };
  const showCurrent = () => {
    const p = saved();
    current.innerHTML = p ? `<div class="pill-card current">${pillPairSvg(p)}<div class="small"><strong>Saved pill:</strong> ${esc(p.strength || '')}
      <div>${esc(pillWords(p))}${pillImprint(p) ? ` · imprint ${esc(pillImprint(p))}` : ''}</div>
      <div class="muted">${esc([p.name, p.labeler, p.ndc && `NDC ${p.ndc}`].filter(Boolean).join(' · '))}</div></div>
      <button type="button" class="btn sm" data-pill-remove>Remove</button></div>` : '';
  };
  // a result is "the same pill" as a saved one when imprint and strength match and one of its NDCs is the saved NDC
  const samePill = (p, s) => s && (s.imprint || '') === (p.imprint || '') && (s.strength || '') === (p.strength || '')
    && (p.ndcs || [p.ndc]).includes(s.ndc);
  const isMain = p => samePill(p, saved());
  const isExtra = p => (form._imageItems?.() || []).some(im => im.kind === 'pill' && samePill(p, im.pill));
  const matches = p => !filter || key([p.strength, p.imprint, pillWords(p), p.labelers.join(' '), p.ndcs.join(' '), p.name].join(' ')).includes(key(filter));
  function render() {
    const shown = r.pills.map((p, i) => [p, i]).filter(([p]) => matches(p));
    out.innerHTML = `<div class="small ct-head"><span><strong>${r.pills.length}</strong> different pill${r.pills.length === 1 ? '' : 's'} in ${r.read} label${r.read === 1 ? '' : 's'}${r.labels > r.read ? ` (of ${r.labels}; search by NDC for a specific one)` : ''}.</span>
        <input type="search" data-pill-filter placeholder="Filter: imprint, colour, maker, strength" value="${esc(filter)}" aria-label="Filter pills"></div>
      <div class="pill-list">${shown.map(([p, i]) => { const main = isMain(p), extra = isExtra(p); return `<div class="pill-card${main ? ' is-main' : ''}${extra ? ' is-extra' : ''}">${pillPairSvg(p)}
        <div class="small">${main || extra ? `<div class="pill-tags">${main ? '<span class="badge ok">Saved pill</span>' : ''}${extra ? '<span class="badge ok">Extra image</span>' : ''}</div>` : ''}
          <strong>${esc(p.strength || p.generic)}</strong>${p.name && key(p.name) !== key(p.generic) ? ` <span class="muted">(${esc(p.name)})</span>` : ''}
          <div>${esc(pillWords(p))}${pillImprint(p) ? ` · imprint <strong>${esc(pillImprint(p))}</strong>` : ' · no imprint'}${p.score > 1 ? ` · scored (${p.score} parts)` : ''}</div>
          <div class="muted">${esc(p.form.toLowerCase())} · ${esc(p.labelers.slice(0, 3).join(', '))}${p.labelers.length > 3 ? ` +${p.labelers.length - 3} more` : ''} · NDC ${esc(p.ndcs.slice(0, 3).join(', '))}
            ${p.repackaged_from ? ` · repackaged from NDC ${esc(p.repackaged_from)}` : ''}
            ${p.image ? ` · <a href="${esc(p.image)}" target="_blank" rel="noopener noreferrer">label photo</a>` : ''}</div></div>
        <div class="pill-actions">${main ? `<button type="button" class="btn sm" data-pill-unuse="${i}">Remove this pill</button>`
            : `<button type="button" class="btn sm" data-pill-use="${i}">Use this pill</button>`}
          ${extra ? `<button type="button" class="btn sm" data-pill-unextra="${i}">Remove extra image</button>`
            : `<button type="button" class="btn sm" data-pill-extra="${i}" title="Keep the saved pill and show this one too">Add as extra image</button>`}</div></div>`; }).join('') || '<div class="muted small">Nothing matches the filter.</div>'}</div>`;
  }
  async function search() {
    if (!el('name').value.trim() && !ndcIn.value.trim()) return toast('Enter the compound name or an NDC first', true);
    btn.disabled = true; out.innerHTML = '<span class="muted small">Reading DailyMed labels…</span>';
    try {
      r = await api('POST', 'pills', { name: el('name').value, aliases: el('aliases').value, ndc: ndcIn.value.trim() });
      filter = '';
      if (!r.pills.length) out.innerHTML = `<span class="muted small">No tablets or capsules found in DailyMed labels for ${esc(r.tried.join(', '))}. Try another spelling or alias, or an NDC from the package.</span>`;
      else render();
    } catch (err) { out.innerHTML = ''; toast(err.message, true); }
    finally { btn.disabled = false; }
  }
  btn.addEventListener('click', search);
  ndcIn.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); search(); } });
  out.addEventListener('input', e => {
    if (!e.target.matches('[data-pill-filter]')) return;
    filter = e.target.value; const pos = e.target.selectionStart;
    render(); const f = out.querySelector('[data-pill-filter]'); f.focus(); f.setSelectionRange(pos, pos);
  });
  out.addEventListener('keydown', e => { if (e.target.matches('[data-pill-filter]') && e.key === 'Enter') e.preventDefault(); });
  box.addEventListener('click', e => {
    const redraw = () => { if (r?.pills.length) render(); };
    if (e.target.closest('[data-pill-remove]') || e.target.closest('[data-pill-unuse]')) {
      el('pill').value = ''; showCurrent(); redraw(); return toast('Pill removed. Save to keep the change.');
    }
    const unextra = e.target.closest('[data-pill-unextra]');
    if (unextra) {
      const p = r.pills[+unextra.dataset.pillUnextra];
      form._removeImages?.(im => im.kind === 'pill' && samePill(p, im.pill));
      redraw(); return toast('Extra image removed. Save to keep the change.');
    }
    const extra = e.target.closest('[data-pill-extra]');
    const use = e.target.closest('[data-pill-use]');
    if (!use && !extra) return;
    const p = r.pills[+(use || extra).dataset[use ? 'pillUse' : 'pillExtra']];
    const pick = { shape: p.shape, colors: p.colors, color_text: p.color_text, size_mm: p.size_mm, score: p.score,
      imprint: p.imprint, form: p.form, strength: p.strength, generic: p.generic, name: p.name, labeler: p.labelers[0], ndc: p.ndcs[0],
      setid: p.setid, image: p.image };
    appendLine('reference_links', `DailyMed – ${p.name || p.generic} ${p.form.toLowerCase()} (${p.labelers[0]}), NDC ${p.ndcs[0]} https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=${p.setid}`);
    if (extra) {
      form._addImage?.({ kind: 'pill', pill: pick, caption: `${p.strength}${p.labelers[0] ? ` (${p.labelers[0]})` : ''}` });
      redraw(); return toast('Added under Images. Save to keep it.');
    }
    el('pill').value = JSON.stringify(pick);
    if (!el('route').value) { el('route').value = 'oral'; el('route').dispatchEvent(new Event('change', { bubbles: true })); }
    showCurrent(); redraw();
    toast('Pill chosen. Save to keep it; the compound page will show it as the picture.');
  });
  form._pillRefresh = () => { if (r?.pills.length) render(); };  // the Images list changed
  showCurrent();
}

/* ======================================================================= ClinicalTrials.gov lookup */
function trialsHtml() {
  return `<div class="pubchem trials-box"><strong class="small">Clinical trials</strong>
    <input type="text" data-ct-term placeholder="Keyword (optional), e.g. intranasal" aria-label="Clinical trials keyword">
    <button type="button" class="btn" data-ct-search>Search ClinicalTrials.gov</button>
    <span class="muted small">Registered human studies of this compound (by name and aliases). Each arm's dose, route and schedule can be added to the dosage chart as clinical-trial evidence.</span>
    <div id="trials-result"></div></div>`;
}
function bindTrials(form, setChart) {
  const box = form.querySelector('.trials-box');
  if (!box || !setChart) return;
  const out = box.querySelector('#trials-result'), term = box.querySelector('[data-ct-term]'), btn = box.querySelector('[data-ct-search]');
  const el = n => form.elements[n];
  const key = s => s.toLowerCase().replace(/[^a-z0-9]+/g, '');
  const appendLine = (name, line) => {
    const cur = el(name).value.split('\n').map(s => s.trim()).filter(Boolean);
    if (!cur.some(c => key(c) === key(line))) el(name).value = [...cur, line].join('\n');
  };
  const unitText = u => (CHART_UNITS.find(x => x[0] === u) || [0, u || ''])[1];
  const rowText = x => [x.dose != null ? `${fmtNum(x.dose)} ${unitText(x.unit)}` : '', x.route ? routeShort(x.route) : 'route not stated',
    x.frequency, x.weeks].filter(Boolean).join(' · ');
  const nice = s => (s || '').replace(/_/g, ' ').toLowerCase().replace(/^\w/, c => c.toUpperCase());
  const appendBlock = (name, block) => {
    const cur = el(name).value.trim();
    if (!cur.includes(block)) el(name).value = cur ? `${cur}\n${block}` : block;
  };
  let r = null, routeFilter = null, resultsOnly = false;
  const picked = new Set();  // "study:row"
  const visible = x => routeFilter === null || (x.route || '') === routeFilter;
  const tabRoute = () => form._routeTabs?.current() || '';
  const VERDICT = { met: 'ok', not_met: 'warn', stopped: 'warn', results: '' };
  const valuesText = o => o.values.map(v => `${v.group} ${v.value}${v.spread ? ` (±${v.spread})` : ''}`).join(' · ') + (o.unit ? ` ${o.unit}` : '');
  function outcomesHtml(s, i) {
    if (!s.primary.length && !s.serious.length && !s.publications.length) return s.why_stopped && s.verdict !== 'stopped' ? `<div class="small muted">Stopped: ${esc(s.why_stopped)}</div>` : '';
    return `<details class="ct-results"><summary class="small">Results${s.publications.length ? ` · ${s.publications.length} paper${s.publications.length === 1 ? '' : 's'}` : ''}</summary>
      ${s.primary.map(o => `<div class="small"><strong>Primary:</strong> ${esc(o.title)}${o.time_frame ? ` <span class="muted">(${esc(o.time_frame)})</span>` : ''}
        ${o.values.length ? `<div>${o.values.map(v => `<span class="${v.ours ? 'ct-ours' : ''}">${esc(v.group)}: ${esc(v.value)}${v.spread ? ` ±${esc(v.spread)}` : ''}</span>`).join(' · ')}${o.unit ? ` <span class="muted">${esc(o.unit)}</span>` : ''}</div>` : ''}
        ${o.analyses.map(a => `<div>p ${/^[<>=≤≥]/.test(a.p) ? '' : '= '}${esc(a.p)}${a.method ? ` (${esc(a.method)})` : ''}${a.groups.length ? `, ${esc(a.groups.join(' vs '))}` : ''}
          ${a.significant === true ? '<span class="badge ok">p &lt; 0.05</span>' : a.significant === false ? '<span class="badge">not significant</span>' : ''}</div>`).join('')}</div>`).join('')}
      ${s.serious.length ? `<div class="small"><strong>Serious adverse events:</strong> ${s.serious.map(x => `${esc(x.group)} ${x.affected ?? '?'} of ${x.at_risk ?? '?'}`).join(' · ')}</div>` : ''}
      ${s.publications.map(p => `<div class="small"><a href="${esc(p.url)}" target="_blank" rel="noopener noreferrer">PMID ${esc(p.pmid)}</a> ${esc(p.citation)}</div>`).join('')}
      <div class="small muted">From the registry as posted by the investigators. p &lt; 0.05 means a difference was found, not which way: compare the group values.</div>
      <button type="button" class="btn sm" data-ct-summary="${i}">Add summary to Research applications</button></details>`;
  }
  const summaryLine = s => {
    const o = s.primary[0];
    return `• ${s.nct} (${[s.phase, nice(s.status), s.enrolled ? `n=${s.enrolled}` : ''].filter(Boolean).join(', ')})${s.conditions.length ? ` – ${s.conditions.join(', ')}` : ''}: `
      + `${s.verdict_text || 'no results posted'}.${o ? ` ${o.title}: ${valuesText(o)}.` : ''}`
      + `${s.serious.length ? ` Serious adverse events: ${s.serious.map(x => `${x.affected ?? '?'}/${x.at_risk ?? '?'}`).join(', ')}.` : ''}`
      + `${s.publications.length ? ` PMID ${s.publications.map(p => p.pmid).join(', ')}.` : ''}`;
  };

  function render() {
    const routes = [...new Set(r.studies.flatMap(s => s.rows.map(x => x.route || '')))];
    const shown = r.studies.map((s, i) => [s, i]).filter(([s]) => (routeFilter === null || s.rows.some(visible)) && (!resultsOnly || s.has_results));
    const withResults = r.studies.filter(s => s.has_results).length;
    const withRows = r.studies.filter(s => s.rows.length).length;
    out.innerHTML = `<div class="small ct-head"><span><strong>${r.studies.length}</strong> stud${r.studies.length === 1 ? 'y' : 'ies'} give ${esc(r.names.join(' / '))}${r.keyword ? ` (keyword “${esc(r.keyword)}”)` : ''};
        ${withRows} state a dose. ${r.total > r.returned ? `${r.total} matched; the first ${r.returned} were read, so add a keyword to narrow.` : ''}
        <a href="${esc(r.search_url)}" target="_blank" rel="noopener noreferrer">Open the search on ClinicalTrials.gov</a></span>
      ${routes.length > 1 ? `<div class="seg" role="group" aria-label="Route">${[[null, 'All routes'], ...routes.map(x => [x, x ? routeShort(x) : 'Not stated'])].map(([v, l]) =>
        `<button type="button" data-ct-route="${v ?? '*'}" aria-pressed="${v === routeFilter}">${esc(l)}</button>`).join('')}</div>` : ''}
      ${withResults ? `<label class="check small"><input type="checkbox" data-ct-results ${resultsOnly ? 'checked' : ''}> With results only (${withResults})</label>` : ''}</div>
      <div class="ct-list">${shown.map(([s, i]) => `<div class="pc-section">
        <div><a href="${esc(s.url)}" target="_blank" rel="noopener noreferrer">${esc(s.nct)}</a> <strong>${esc(s.title)}</strong>
          ${s.verdict_text ? `<span class="badge ${VERDICT[s.verdict] || ''}">${esc(s.verdict_text.length > 70 ? s.verdict_text.slice(0, 67) + '…' : s.verdict_text)}</span>` : ''}</div>
        <div class="muted small">${esc([s.phase, nice(s.status), s.enrolled ? `${s.enrolled} people` : '', s.start ? `started ${s.start}` : '',
          s.has_results ? 'results posted' : '', s.conditions.join(', ')].filter(Boolean).join(' · '))}</div>
        ${s.rows.length ? s.rows.map((x, j) => visible(x) ? `<label class="check ct-row"><input type="checkbox" data-ct="${i}:${j}" ${picked.has(`${i}:${j}`) ? 'checked' : ''}>
          <span><strong>${esc(rowText(x))}</strong>${x.notes.includes('per kg') ? ' <span class="badge warn">per kg</span>' : ''}
          <span class="muted small">${esc(x.source)}: ${esc(x.text)}</span></span></label>` : '').join('')
          : '<div class="muted small">No dose stated in the registry entry: open the study to read it.</div>'}
        ${outcomesHtml(s, i)}</div>`).join('')}</div>
      <div class="ct-actions"><button type="button" class="btn sm primary" data-ct-add ${picked.size ? '' : 'disabled'}>Add ${picked.size || ''} selected to dosage chart</button>
        <span class="muted small">${tabRoute() ? `On the ${esc(routeShort(tabRoute()))} tab: rows go to its chart (a row whose route isn't stated takes ${esc(routeShort(tabRoute()))}). ` : ''}Rows are marked Clinical trial and the trials go into References. Check each against the study before relying on it.</span></div>`;
  }
  async function search() {
    if (!el('name').value.trim()) return toast('Enter the compound name first', true);
    btn.disabled = true; out.innerHTML = '<span class="muted small">Searching ClinicalTrials.gov…</span>';
    try {
      r = await api('POST', 'trials', { name: el('name').value, aliases: el('aliases').value, keyword: term.value });
      picked.clear(); resultsOnly = false;
      const here = tabRoute();  // on a route's tab, start with that route's arms
      routeFilter = here && r.studies.some(s => s.rows.some(x => x.route === here)) ? here : null;
      if (!r.studies.length) {
        out.innerHTML = `<span class="muted small">No registered trials give ${esc(r.names.join(' / '))}${r.keyword ? ` with “${esc(r.keyword)}”` : ''}. Many research peptides have none; try an alias or no keyword.</span>`;
      } else render();
    } catch (err) { out.innerHTML = ''; toast(err.message, true); }
    finally { btn.disabled = false; }
  }
  form._trialsRefresh = () => { if (r?.studies.length) render(); };  // the footer says which tab rows go to
  btn.addEventListener('click', search);
  term.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); search(); } });  // not the form's Save
  out.addEventListener('change', e => {
    if (e.target.matches('[data-ct-results]')) { resultsOnly = e.target.checked; return render(); }
    const c = e.target.closest('[data-ct]');
    if (!c) return;
    c.checked ? picked.add(c.dataset.ct) : picked.delete(c.dataset.ct);
    const add = out.querySelector('[data-ct-add]');
    add.disabled = !picked.size; add.textContent = `Add ${picked.size || ''} selected to dosage chart`;
  });
  out.addEventListener('click', e => {
    const f = e.target.closest('[data-ct-route]');
    if (f) { routeFilter = f.dataset.ctRoute === '*' ? null : f.dataset.ctRoute; return render(); }
    const sum = e.target.closest('[data-ct-summary]');
    if (sum) {
      if (tabRoute()) return toast(`Research applications is shared by all routes. Switch to the ${form._routeTabs.mainName()} (main) tab first.`, true);
      const s = r.studies[+sum.dataset.ctSummary];
      appendBlock('research_applications', summaryLine(s));
      appendLine('reference_links', `ClinicalTrials.gov ${s.nct} – ${s.title} (${[s.phase, nice(s.status), s.enrolled ? `n=${s.enrolled}` : ''].filter(Boolean).join(', ')}) ${s.url}`);
      s.publications.forEach(p => appendLine('reference_links', `PubMed ${p.pmid}: ${p.citation} ${p.url}`));
      sum.disabled = true; sum.textContent = 'Added to Research applications';
      return;
    }
    if (!e.target.closest('[data-ct-add]') || !picked.size) return;
    const chosen = [...picked].map(p => p.split(':').map(Number)).map(([i, j]) => [r.studies[i], r.studies[i].rows[j]]);
    const here = tabRoute();
    const m = mergeChartRows(readChart(form), chosen.map(([, x]) => ({ weeks: x.weeks, dose: x.dose, unit: x.unit, route: x.route || here,
      frequency: x.frequency, evidence: 'clinical', notes: x.notes })));
    if (!m.added) return toast('Those rows are already in the dosage chart');
    if (m.rows.length > 40) return toast(`A dosage chart holds up to 40 rows; this would make ${m.rows.length}. Pick fewer.`, true);
    const added = m.rows.slice(m.rows.length - m.added);
    setChart(m.rows);
    const tabs = [...form.querySelectorAll('[data-routes="other_routes"] input:checked')].map(i => i.value).filter(v => v !== el('route').value);
    const elsewhere = added.filter(x => here ? x.route !== here : tabs.includes(x.route)).length;  // rows that land on another tab
    for (const s of new Set(chosen.map(([s]) => s))) {
      appendLine('reference_links', `ClinicalTrials.gov ${s.nct} – ${s.title} (${[s.phase, nice(s.status), s.enrolled ? `n=${s.enrolled}` : ''].filter(Boolean).join(', ')}) ${s.url}`);
    }
    toast(`Added ${m.added} row${m.added === 1 ? '' : 's'} to the dosage chart${elsewhere ? ` (${elsewhere} for another route, on that route's tab)` : ''}${mergeNote(m)}. Save to keep them.`);
    picked.clear(); render();
  });
}

function bindPageImport(form, id, onAttach, setChart) {
  const box = form.querySelector('.page-import');
  if (!box) return;
  const out = box.querySelector('#page-import-result');
  const el = n => form.elements[n];
  const key = s => s.toLowerCase().replace(/[^a-z0-9]+/g, '');
  const appendLine = (name, line) => {
    const cur = el(name).value.split('\n').map(s => s.trim()).filter(Boolean);
    if (!cur.some(c => key(c) === key(line))) el(name).value = [...cur, line].join('\n');
  };
  const appendBlock = (name, block) => {
    const cur = el(name).value.trim();
    if (!cur.includes(block)) el(name).value = cur ? `${cur}\n\n${block}` : block;
  };
  const urlIn = box.querySelector('[data-pi-url]'), paste = box.querySelector('[data-pi-paste]'), textIn = box.querySelector('[data-pi-text]');
  let r = null, showAll = false;
  const sourceName = () => r.site || (r.url ? shortUrl(r.url) : 'Pasted text');
  // a restricted site's text was pasted by hand: its References line says so, so it can be found and reworded later
  const cite = () => appendLine('reference_links', `${sourceName()}${r.title ? ` – ${r.title}` : ''}${r.url ? ' ' + r.url : ''} (${r.restricted ? 'pasted' : 'read'} ${r.read_on})${r.restricted ? ' [pasted; site terms: no republishing]' : ''}`);
  const textHtml = t => t.length > 420
    ? `<details><summary>${multiline(t.slice(0, 380))}… <span class="muted">more</span></summary>${multiline(t.slice(380))}</details>` : multiline(t);
  const b64 = s => { const bytes = new TextEncoder().encode(s); let bin = ''; for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000)); return btoa(bin); };

  function factChips() {
    const chips = [];
    for (const [i, f] of r.facts.entries()) {
      if (f.key === 'formula') chips.push(`<button type="button" class="badge chip" data-pi-fact="${i}">Set formula: ${esc(f.value)}</button>`);
      else if (f.key === 'weight' && f.number) chips.push(`<button type="button" class="badge chip" data-pi-fact="${i}">Set molecular weight: ${esc(fmtNum(f.number))}</button>`);
      else if (f.key === 'vial' && f.number) chips.push(`<button type="button" class="badge chip" data-pi-fact="${i}">Standard vial: ${esc(fmtNum(f.number))} ${esc(f.unit === 'iu' ? 'IU' : 'mg')}</button>`);
      else if (f.key === 'water' && f.number) chips.push(`<button type="button" class="badge chip" data-pi-fact="${i}">Water: ${esc(fmtNum(f.number))} mL</button>`);
      else if (f.key === 'cycle') chips.push(`<button type="button" class="badge chip" data-pi-fact="${i}">Cycle length: ${esc(f.value.length > 50 ? f.value.slice(0, 47) + '…' : f.value)}</button>`);
      else if (f.key === 'typical_dose') chips.push(`<button type="button" class="badge chip" data-pi-fact="${i}">Typical dose: ${esc(f.value)}</button>`);
      else if (f.key === 'typical_frequency') chips.push(`<button type="button" class="badge chip" data-pi-fact="${i}">Frequency: ${esc(f.value)}</button>`);
      else if (f.key === 'routes') chips.push(`<button type="button" class="badge chip" data-pi-fact="${i}" title="Sets the main route if none is set and ticks the others">Routes: ${esc(f.routes.map(routeShort).join(', '))}</button>`);
      else if (f.key === 'vialwater') chips.push(`<button type="button" class="badge chip" data-pi-fact="${i}" title="Sets the standard vial and water">Standard vial: ${esc(f.value)}</button>`);
      else if (f.key === 'components') chips.push(`<button type="button" class="badge chip" data-pi-fact="${i}" title="${esc(f.value)}">Blend composition: ${esc(f.names.join(', '))}</button>`);
      else if (f.key === 'categories') chips.push(f.codes?.length
        ? `<button type="button" class="badge chip" data-pi-fact="${i}" title="Tick these research categories">Categories: ${esc(f.value)}</button>`
        : `<span class="badge" title="Research categories on the source page">Categories: ${esc(f.value)}</span>`);
      else if (f.key === 'pubchem' && /^\d+$/.test(f.value)) chips.push(`<button type="button" class="badge chip" data-pi-fact="${i}">Set PubChem CID: ${esc(f.value)}</button>`);
      else if (f.key === 'synonyms') chips.push(...f.names.filter(n => key(n) !== key(el('name').value)).map(n => `<button type="button" class="badge chip" data-pi-alias="${esc(n)}">Alias: ${esc(n)}</button>`));
      else chips.push(`<button type="button" class="badge chip" data-pi-fact="${i}" title="Add to notes">${esc(FACT_LABELS[f.key] || f.label)}: ${esc(f.value.length > 60 ? f.value.slice(0, 57) + '…' : f.value)}</button>`);
    }
    for (const c of r.half_life_candidates) chips.push(`<button type="button" class="badge chip" data-pi-hl="${c.hours}" title="From “${esc(c.match)}”">Set half-life ${esc(fmtNum(c.hours))} h${c.range ? ' (range midpoint)' : ''}</button>`);
    if (r.chart?.length && setChart) {
      const tip = esc(r.chart.map(c => `${c.weeks ? `${c.weeks}: ` : ''}${c.dose ?? ''} ${c.unit || ''} ${c.route ? routeShort(c.route) : ''} ${c.frequency}`).join('\n'));
      chips.push(r.chart_mode === 'append'
        ? `<button type="button" class="badge chip" data-pi-chart title="${tip}">Add ${r.chart.length} baseline dosage row${r.chart.length === 1 ? '' : 's'}${r.chart.some(c => c.route) ? ` (${[...new Set(r.chart.map(c => c.route).filter(Boolean))].map(routeShort).join(', ')})` : ''}</button>`
        : `<button type="button" class="badge chip" data-pi-chart title="${tip}">Dosage chart: ${r.chart.length} row${r.chart.length === 1 ? '' : 's'}${readChart(form).length ? ' (replaces current)' : ''}</button>`);
    }
    for (const o of r.woo?.options || []) if (o.amounts) chips.push(`<button type="button" class="badge chip" data-pi-vials="${esc(o.values.join(', '))}">Vial sizes: ${esc(o.values.join(', '))}</button>`);
    return chips;
  }
  function render() {
    const remembered = i => r.recipe?.matched.find(m => m.section === i);
    const sections = r.sections.map((s, i) => [s, i]).filter(([s, i]) => showAll || PAGE_SUGGESTED.has(s.kind) || remembered(i));
    const hidden = r.sections.length - sections.length;
    const chips = factChips();
    out.innerHTML = `<div class="small">
      <strong>${esc(r.title || 'Untitled page')}</strong>${r.site ? ` · ${esc(r.site)}` : ''}
      ${r.url ? ` · <a href="${esc(r.url)}" target="_blank" rel="noopener noreferrer">open page</a>` : ' · pasted text'}
      ${r.saved_copy ? `<div class="pi-saved muted">Saved copy from ${esc(fmtDateTime(r.saved_copy))}, shown without going online.</div>` : ''}
      ${r.woo?.categories?.length ? `<div class="muted">Shop category: ${esc(r.woo.categories.join(', '))}</div>` : ''}
      ${r.labels?.length > 1 ? `<div style="margin-top:4px"><label class="small">Label: <select data-pi-label-pick aria-label="Choose another label">${r.labels.map(l =>
        `<option value="${esc(l.setid)}" ${l.setid === r.setid ? 'selected' : ''}>${esc(l.title)}</option>`).join('')}</select></label></div>` : ''}
      ${r.warnings.map(w => `<div class="pi-warn">${esc(w)}</div>`).join('')}
      ${r.recipe ? `<div class="pi-recipe"><span>Your recipe for <strong>${esc(r.recipe.name)}</strong>: ${r.recipe.matched.length} of ${r.recipe.expected} remembered section${r.recipe.expected === 1 ? '' : 's'} found${r.recipe.matched.length < r.recipe.expected ? '. The site may have changed, so check the sections below' : ''}.</span>
        ${r.recipe.matched.length ? `<button type="button" class="btn sm primary" data-pi-recipe-apply>Apply remembered (${r.recipe.matched.length})</button>` : ''}</div>` : ''}
      ${r.recipe_host && r.sections.length ? `<div class="pi-remember muted"><button type="button" class="linklike" data-pi-remember>Remember for this site</button>
        <span>· saves which section you put in which field, for the next ${esc(r.recipe_host)} page</span></div>` : ''}
      ${id && r.sections.length ? `<div class="choice" style="margin:6px 0">${r.url ? '<button type="button" class="btn sm" data-pi-attach-link>Attach link</button>' : ''}
        <button type="button" class="btn sm" data-pi-attach-text title="Keeps a copy in case the page changes or goes offline">Save text copy as attachment</button></div>` : ''}
      ${chips.length ? `<div class="pc-section"><div class="eyebrow">Found on the page: click to use</div><div class="chips">${chips.join('')}</div></div>` : ''}
      <div class="pc-section pi-filter"><span class="eyebrow">${sections.length} of ${r.sections.length} sections</span>
        ${r.sections.length ? `<button type="button" class="btn sm" data-pi-toggle>${showAll ? 'Show suggested only' : `Show all${hidden ? ` (${hidden} more)` : ''}`}</button>` : ''}</div>
      ${sections.map(([s, i]) => { const [label, guess, guessField] = PAGE_KINDS[s.kind] || PAGE_KINDS.other, mem = remembered(i);
        const target = mem && mem.field !== 'notes' ? mem.field : guess, field = mem && mem.field !== 'notes' ? FIELD_LABELS[mem.field] : guessField; return `
        <div class="pc-section${mem ? ' pi-remembered' : ''}" data-si="${i}"><div class="pi-head"><strong>${esc(s.heading)}</strong> ${mem ? `<span class="badge ok" title="From your recipe for this site">Remembered: ${esc(FIELD_LABELS[mem.field] || mem.field)}</span>` : `<span class="badge">${esc(label)}</span>`}
          <span class="pi-applied">${appliedHtml(i)}</span></div>
        <div class="pc-entry"><div>${textHtml(s.text)}</div><div class="choice">
          ${s.route && ROUTE_FIELDS.includes(target) && form._routeTabs ? `<button type="button" class="btn sm primary" data-pi-route="${i}" title="Goes to the ${esc(routeShort(s.route))} route's own ${esc(field.toLowerCase())}, adding the route if needed">Use as ${esc(routeShort(s.route))} ${esc(field.toLowerCase())}</button>` : ''}
          ${target ? `<button type="button" class="btn sm${mem ? ' primary' : ''}" data-pi-apply="${i}" data-target="${target}">${el(target).value.trim() ? 'Add to' : 'Use as'} ${esc(field.toLowerCase())}</button>` : ''}
          <button type="button" class="btn sm" data-pi-apply="${i}" data-target="notes">Add to notes</button>
          <select class="pi-target" data-pi-target="${i}" aria-label="Use this section in another field"><option value="">Use in another field…</option>
            ${PAGE_TARGETS.filter(([k]) => k !== target && k !== 'notes').map(([k, l]) => `<option value="${k}">${el(k).value.trim() ? 'Add to' : 'Use as'} ${esc(l.toLowerCase())}</option>`).join('')}</select></div></div></div>`; }).join('')}
      ${!sections.length && r.sections.length ? '<div class="muted" style="margin-top:6px">No sections matched overview, storage, reconstitution, dosing or specifications. Use Show all.</div>' : ''}</div>`;
  }
  const applied = new Map(), pending = new Map();  // section -> fields it went to / an add that was held back
  const chosen = new Map();  // section -> field keys you put it in (what "Remember for this site" saves)
  const appliedHtml = si => `${applied.get(si)?.size ? `<span class="badge ok">✓ Added to ${esc([...applied.get(si)].join(', '))}</span>` : ''}${pending.get(si)
    ? `${pending.get(si).movable ? `<button type="button" class="btn sm primary" data-pi-move="${si}" title="Takes it out of ${esc(pending.get(si).where)} and puts it in ${esc(pending.get(si).label)}">Move here from ${esc(pending.get(si).where)}</button>` : ''}
       <button type="button" class="btn sm" data-pi-force="${si}" title="It is already in ${esc(pending.get(si).where)}">Add anyway to ${esc(pending.get(si).label)}</button>` : ''}`;
  const refreshHead = si => { const h = out.querySelector(`.pc-section[data-si="${si}"] .pi-applied`); if (h) h.innerHTML = appliedHtml(si); };
  /* put section si into field t (or route's own field t), unless its text is already in some field: then hold it
     back, say where it is, and offer "Add anyway". Returns true when added. */
  function place(si, t, route = null, force = false) {
    const sec = r.sections[si];
    const label = route ? `${routeShort(route)} ${(FIELD_LABELS[t] || t).toLowerCase()}` : FIELD_LABELS[t] || t;
    if (!force && t !== 'reference_links') {
      const found = textCopiedIn(sec.text, formTexts(form));
      if (found && found[0] !== label) {
        const movable = !!found[2] && found[1].includes(sec.text.trim());  // the exact text is there, so it can be lifted out
        pending.set(si, { t, route, label, where: found[0], movable }); refreshHead(si);
        toast(`Already in ${found[0]}, so not added. ${movable ? '“Move here” takes it from there; ' : ''}“Add anyway” keeps both.`, true);
        return false;
      }
      if (found) { toast(`Already in ${label}`); return false; }
    }
    pending.delete(si);
    if (route) { form._routeTabs.applyTo(route, t, sec.text); cite(); } else applySection(si, t);
    if (!chosen.has(si)) chosen.set(si, new Set());
    chosen.get(si).add(t);
    if (!applied.has(si)) applied.set(si, new Set());
    applied.get(si).add(label); refreshHead(si);
    return true;
  }
  // put section si's text into field t (appending to what's there) and note the source in References
  function applySection(si, t) {
    const s = r.sections[si];
    if (t === 'reference_links') s.text.split('\n').map(l => l.replace(/^•\s*/, '').trim()).filter(Boolean).forEach(l => appendLine(t, l));
    else appendBlock(t, t === 'notes' ? `${s.heading} (${sourceName()}): ${s.text}` : s.text);
    cite();
    if (t !== 'notes') out.querySelectorAll(`[data-target=${t}]:not(:disabled)`).forEach(x => { x.textContent = x.textContent.replace(/^Use as/, 'Add to'); });
  }
  out.addEventListener('change', e => {
    const sel = e.target.closest('[data-pi-target]');
    if (!sel || !sel.value || !r) return;
    const t = sel.value, label = (PAGE_TARGETS.find(x => x[0] === t) || [0, t])[1];
    sel.value = '';
    if (form._routeTabs?.current() && !ROUTE_FIELDS.includes(t)) {
      return toast(`${label} is shared by all routes. Switch to the ${form._routeTabs.mainName()} (main) tab first.`, true);
    }
    if (place(+sel.dataset.piTarget, t)) toast(`Added to ${label}`);
  });
  function onClick(e) {
    const b = e.target.closest('button');
    if (!b || !r) return;
    const done = (txt = 'Added') => { b.disabled = true; b.classList.add('ok'); if (b.classList.contains('btn')) b.textContent = txt; };
    if (b.dataset.piToggle !== undefined) { showAll = !showAll; return render(); }
    if (b.dataset.piRecipeApply !== undefined) {
      const onRouteTab = form._routeTabs?.current();
      const todo = r.recipe.matched.filter(m => !(onRouteTab && !ROUTE_FIELDS.includes(m.field)));
      const n = todo.filter(m => place(m.section, m.field)).length;
      if (onRouteTab && todo.length < r.recipe.matched.length) toast(`Switch to the ${form._routeTabs.mainName()} (main) tab to apply the shared fields too.`, true);
      else toast(n ? `Applied ${n} remembered section${n === 1 ? '' : 's'}. Check them, then save.` : 'Nothing new to apply');
      return done(n ? 'Applied' : 'Already applied');
    }
    if (b.dataset.piRemember !== undefined) {
      const mapping = [...chosen].flatMap(([si, fields]) => [...fields].map(field => ({ heading: r.sections[si].heading, field })));
      if (!mapping.length) return toast('Use at least one section first, then Remember for this site', true);
      b.disabled = true;
      api('POST', 'source-recipes', { host: r.recipe_host, name: r.recipe?.name || r.site || r.recipe_host, mapping, url: r.url, names: [el('name').value, ...el('aliases').value.split('\n')] })
        .then(rec => {
          r.recipe = { id: rec.id, name: rec.name, host: rec.host, expected: rec.mapping.length,
            matched: [...chosen].flatMap(([si, fields]) => [...fields].map(f => ({ section: si, field: f }))) };
          toast(`Remembered ${mapping.length} section${mapping.length === 1 ? '' : 's'} for ${rec.name}${rec.lookup ? '' : ' (no address learned: the page address doesn\'t contain the name)'}`); render(); loadRecipeButtons();
        })
        .catch(err => { b.disabled = false; toast(err.message, true); });
      return;
    }
    if (b.dataset.piRoute !== undefined) {
      const sec = r.sections[+b.dataset.piRoute], field = (PAGE_KINDS[sec.kind] || PAGE_KINDS.other)[1];
      return place(+b.dataset.piRoute, field, sec.route) ? done(`Added to ${routeShort(sec.route)}`) : undefined;
    }
    if (b.dataset.piMove !== undefined) {
      const si = +b.dataset.piMove, p = pending.get(si), text = r.sections[si].text.trim();
      if (!p) return;
      if (!p.route && form._routeTabs?.current() && !ROUTE_FIELDS.includes(p.t)) {
        return toast(`${p.label} is shared by all routes. Switch to the ${form._routeTabs.mainName()} (main) tab first.`, true);
      }
      const from = formTexts(form).find(c => c[0] === p.where);
      if (!from || !from[1].includes(text)) return toast(`It is no longer in ${p.where} as imported; use Add anyway instead.`, true);
      from[2](from[1].replace(text, '').replace(/\n{3,}/g, '\n\n').trim());
      place(si, p.t, p.route, true);
      return toast(`Moved from ${p.where} to ${p.label}`);
    }
    if (b.dataset.piForce !== undefined) {
      const si = +b.dataset.piForce, p = pending.get(si);
      if (!p) return;
      if (!p.route && form._routeTabs?.current() && !ROUTE_FIELDS.includes(p.t)) {
        return toast(`${p.label} is shared by all routes. Switch to the ${form._routeTabs.mainName()} (main) tab first.`, true);
      }
      place(si, p.t, p.route, true);
      return toast(`Added to ${p.label}`);
    }
    const onRoute = form._routeTabs?.current();
    if (onRoute && !(b.dataset.piApply !== undefined && ROUTE_FIELDS.includes(b.dataset.target)) && b.dataset.piChart === undefined) {
      return toast(`That changes information shared by all routes. Switch to the ${form._routeTabs.mainName()} (main) tab first.`, true);
    }
    if (b.dataset.piApply !== undefined) {
      return place(+b.dataset.piApply, b.dataset.target) ? done() : undefined;
    }
    if (b.dataset.piAlias !== undefined) { appendLine('aliases', b.dataset.piAlias); return done(); }
    if (b.dataset.piHl !== undefined) {
      el('half_life_hours').value = b.dataset.piHl; cite();
      out.querySelectorAll('[data-pi-hl]').forEach(x => x.classList.toggle('ok', x === b)); return toast(`Half-life set to ${b.dataset.piHl} h`);
    }
    if (b.dataset.piVials !== undefined) { el('vial_sizes').value = b.dataset.piVials; cite(); return done(); }
    if (b.dataset.piFact !== undefined) {
      const f = r.facts[+b.dataset.piFact];
      if (f.key === 'vialwater') {
        el('std_vial_amount').value = f.number; el('std_vial_unit').value = f.unit;
        if (el('std_form')) { el('std_form').value = 'powder'; el('std_form').dispatchEvent(new Event('change', { bubbles: true })); }
        if (f.water) el('std_water_ml').value = f.water;
        el('std_water_ml').dispatchEvent(new Event('input', { bubbles: true }));
      }
      else if (f.key === 'categories') {
        f.codes.forEach(code => { const cb = form.querySelector(`[data-categories="categories"] input[value="${code}"]`); if (cb) cb.checked = true; });
      }
      else if (f.key === 'components') el('components').value = f.value;  // one ingredient (and amount) per line
      else if (f.key === 'typical_dose') el('typical_dose').value = f.value;
      else if (f.key === 'typical_frequency') el('typical_frequency').value = f.value;
      else if (f.key === 'routes') {
        if (!el('route').value) { el('route').value = f.routes[0]; el('route').dispatchEvent(new Event('change', { bubbles: true })); }
        const others = form.querySelector('[data-routes="other_routes"]');
        f.routes.filter(code => code !== el('route').value).forEach(code => {
          const box = others?.querySelector(`input[value="${code}"]`);
          if (box) box.checked = true;
        });
        others?.dispatchEvent(new Event('change', { bubbles: true }));
      }
      else if (f.key === 'formula') el('molecular_formula').value = f.value;
      else if (f.key === 'weight' && f.number) el('molecular_weight').value = f.number;
      else if (f.key === 'pubchem' && /^\d+$/.test(f.value)) el('pubchem_cid').value = f.value;
      else if (f.key === 'vial' && f.number) { el('std_vial_amount').value = f.number; el('std_vial_unit').value = f.unit === 'iu' ? 'iu' : 'mg'; }
      else if (f.key === 'water' && f.number) el('std_water_ml').value = f.number;
      else if (f.key === 'cycle') el('cycle_length').value = f.value;
      else appendLine('notes', `${f.label}: ${f.value} (${sourceName()})`);
      if (/^(vial|water)$/.test(f.key)) el('std_water_ml').dispatchEvent(new Event('input', { bubbles: true }));  // refresh To draw
      cite(); return done();
    }
    if (b.dataset.piChart !== undefined) {
      if (r.chart_mode === 'append') {  // baseline rows go next to what's there; each lands on its route's tab
        const m = mergeChartRows(readChart(form), r.chart);
        if (!m.added) { toast('These rows are already in the dosage chart'); return done('Already added'); }
        if (m.rows.length > 40) return toast(`A dosage chart holds up to 40 rows; this would make ${m.rows.length}.`, true);
        setChart(m.rows);
        toast(`Added ${m.added} row${m.added === 1 ? '' : 's'}${mergeNote(m)}. Save to keep them.`);
      } else setChart(dedupeChart(r.chart).rows);
      cite(); return done('Added');
    }
    if (b.dataset.piAttachLink !== undefined) {
      b.disabled = true;
      api('POST', `compounds/${id}/attachments`, { kind: 'link', url: r.url, title: r.title || sourceName() })
        .then(() => { done('Link attached'); toast('Link attached'); onAttach(); })
        .catch(err => { b.disabled = false; toast(err.message, true); });
      return;
    }
    if (b.dataset.piAttachText !== undefined) {
      const body = [r.title || 'Untitled page', r.url || 'Pasted text', `Read ${r.read_on} by Peptide Tracker. Copied from the page as text, not verified.`, '',
        ...r.sections.flatMap(s => [`## ${s.heading}`, s.text, ''])].join('\n');
      const name = `${(r.title || sourceName()).replace(/[^\w .()-]+/g, '_').slice(0, 80).trim() || 'page'} (${r.read_on}).txt`;
      b.disabled = true;
      api('POST', `compounds/${id}/attachments`, { kind: 'file', name, title: name.replace(/\.txt$/, ''), data: b64(body) })
        .then(() => { done('Copy saved'); toast('Text copy attached'); onAttach(); })
        .catch(err => { b.disabled = false; toast(err.message, true); });
    }
  }
  out.addEventListener('click', onClick);
  async function run(body, btn, busy, endpoint = 'page-import') {
    btn.disabled = true; out.innerHTML = `<span class="muted small">${busy}</span>`;
    try {
      const labels = r?.labels;
      if (endpoint === 'page-import') body = { ...body, name: el('name').value, aliases: el('aliases').value };
      r = await api('POST', endpoint, body); showAll = false; applied.clear(); pending.clear(); chosen.clear();
      if (endpoint === 'label-import' && body.setid && labels && !r.labels.length) r.labels = labels;  // keep the list when switching
      render();
      const { name, aliases, text, ...again } = body;  // pasted text can't be read again live
      keepRead(endpoint === 'page-import' ? (body.url ? 'page' : 'pasted') : endpoint === 'label-import' ? 'label' : 'site',
        text != null && !body.url ? null : { endpoint, body: again });
    }
    catch (err) {
      out.innerHTML = `<div class="pi-warn small">${esc(err.message)}</div>`;
      if (body.url && /Paste text/.test(err.message)) { paste.hidden = false; textIn.focus(); }
    } finally { btn.disabled = false; }
  }
  const readUrl = () => {
    const url = urlIn.value.trim();
    if (!url) { urlIn.focus(); return toast('Enter the page address first', true); }
    run({ url }, box.querySelector('[data-pi-read]'), 'Reading the page…');
  };
  box.querySelector('[data-pi-read]').addEventListener('click', readUrl);
  const readLabel = setid => {
    if (!el('name').value.trim()) return toast('Enter the compound name first', true);
    run({ name: el('name').value, aliases: el('aliases').value, setid }, box.querySelector('[data-pi-label]'), 'Reading the FDA label on DailyMed…', 'label-import');
  };
  box.querySelector('[data-pi-label]').addEventListener('click', () => readLabel(''));
  out.addEventListener('change', e => { if (e.target.matches('[data-pi-label-pick]')) readLabel(e.target.value); });

  /* Recent reads: each read is kept (page_reads) with its result. Open shows the saved copy, Read again goes online. */
  const historyBox = box.querySelector('[data-pi-history]');
  const READ_KINDS = { page: 'page', pasted: 'pasted text', label: 'FDA label', recipe: 'source button', site: 'site button' };  // site: the old built-in site buttons
  let historyOpen = false, reads = [];
  async function keepRead(kind, again) {
    if (!r?.sections) return;
    try { await api('POST', 'page-reads', { result: r, compound_id: id || null, compound: el('name').value.trim(), kind, again }); }
    catch { return; }  // keeping a copy is a convenience; the read itself worked
    loadHistory();
  }
  async function loadHistory() {
    try { reads = await api('GET', `page-reads?${new URLSearchParams({ compound_id: id || '', name: el('name').value.trim() })}`); }
    catch { reads = []; }
    const mine = reads.filter(x => x.mine), others = reads.filter(x => !x.mine);
    const row = x => `<div class="pi-read" data-read-id="${x.id}"><div><strong>${esc(x.title || x.site || 'Untitled page')}</strong>
        <div class="muted">${esc([x.site, READ_KINDS[x.kind] || x.kind, fmtDateTime(x.read_at), `${x.sections} section${x.sections === 1 ? '' : 's'}`,
          x.recipe ? `recipe ${x.recipe}` : '', x.mine ? '' : x.compound].filter(Boolean).join(' · '))}</div></div>
      <div class="choice"><button type="button" class="btn sm" data-pi-read-open title="Show it again from the saved copy (no internet needed)">Open</button>
        ${x.again ? '<button type="button" class="btn sm" data-pi-read-again title="Read the page live again">Read again</button>' : ''}
        <button type="button" class="btn sm danger" data-pi-read-del aria-label="Delete this read">×</button></div></div>`;
    historyBox.innerHTML = reads.length ? `<details ${historyOpen ? 'open' : ''}><summary class="small">Recent reads (${mine.length}${others.length ? ` here · ${reads.length} in all` : ''})</summary>
      ${mine.length ? moreList(mine, row) : '<div class="muted small">None for this compound yet.</div>'}
      ${others.length ? `<details class="pi-others"><summary class="small muted">Other compounds (${others.length})</summary>${moreList(others, row)}</details>` : ''}</details>` : '';
    historyBox.querySelector(':scope > details')?.addEventListener('toggle', e => { historyOpen = e.target.open; });
  }
  loadHistory();
  historyBox.addEventListener('click', async e => {
    const b = e.target.closest('button'), item = e.target.closest('[data-read-id]');
    if (!b || !item) return;
    const x = reads.find(v => String(v.id) === item.dataset.readId);
    if (!x) return;
    if (b.matches('[data-pi-read-open]')) {
      try { r = await api('GET', `page-reads/${x.id}`); } catch (err) { return toast(err.message, true); }
      showAll = false; applied.clear(); pending.clear(); chosen.clear(); render();
      out.scrollIntoView({ block: 'nearest' });
    } else if (b.matches('[data-pi-read-again]')) {
      if (x.again.recipe) return runRecipe(x.again.recipe, b);
      if (x.again.body?.url) urlIn.value = x.again.body.url;
      run({ ...x.again.body, name: el('name').value, aliases: el('aliases').value }, b, 'Reading the page again…', x.again.endpoint);
    } else if (b.matches('[data-pi-read-del]')) {
      try { await api('DELETE', `page-reads/${x.id}`); } catch (err) { return toast(err.message, true); }
      toast('Read deleted'); loadHistory();
    }
  });

  /* Your source recipes as buttons: click to find this compound on that site; ⋯ to rename, forget a heading, undo, delete. */
  const recipesBox = box.querySelector('[data-pi-recipes]');
  async function loadRecipeButtons() {
    let list = [];
    try { list = await api('GET', 'source-recipes'); } catch { /* the buttons are optional */ }
    const newBtn = `<button type="button" class="btn sm" data-pi-new-source title="Make a button for a site: pick which of its headings go to which field">+ New source</button>`;
    recipesBox.innerHTML = list.length ? `<span class="muted small">Your sources:</span>${list.map(rc => `<span class="recipe-chip" data-recipe-id="${rc.id}">
        <button type="button" class="btn" data-pi-recipe-run title="${rc.paste_only ? `Paste only: opens the paste box for this compound's ${esc(rc.host)} page` : `Find this compound on ${esc(rc.host)}`}">${esc(rc.name)}</button>
        <details class="recipe-menu"><summary title="Options for ${esc(rc.name)}" aria-label="Options for ${esc(rc.name)}">⋯</summary><div class="recipe-menu-body small">
          <label>Button name <input type="text" value="${esc(rc.name)}" data-pi-recipe-rename></label>
          <div class="muted">Address: ${rc.lookup ? `<code>${esc(rc.lookup)}</code>` : `not learned yet (read a ${esc(rc.host)} page and click Remember)`}</div>
          <label class="check"><input type="checkbox" data-pi-recipe-paste ${rc.paste_only ? 'checked' : ''}> <span><span class="nowrap">Paste only</span> <span class="muted">(the app never fetches this site; you copy the page from your browser)</span></span></label>
          <div>Remembered headings:${rc.mapping.length ? `<ul class="recipe-map">${rc.mapping.map(m => `<li><code>${esc(m.heading)}</code> → ${esc(FIELD_LABELS[m.field] || m.field)}
            <button type="button" class="linklike" data-pi-recipe-forget="${esc(m.heading)}">forget</button></li>`).join('')}</ul>` : ' <span class="muted">none</span>'}</div>
          <div class="choice">${rc.has_previous ? '<button type="button" class="linklike" data-pi-recipe-undo>Undo last change</button>' : ''}
            <span class="spacer"></span><button type="button" class="btn sm danger" data-pi-recipe-delete>Delete</button>
            <button type="button" class="btn sm" data-pi-recipe-close title="Close this menu (changes here are already saved)">Close</button></div></div></details></span>`).join('')}${newBtn}`
      : `<span class="muted small">Your sources:</span>${newBtn}`;
  }
  loadRecipeButtons();
  async function runRecipe(rid, btn) {
    if (!el('name').value.trim()) return toast('Enter the compound name first', true);
    btn.disabled = true; out.innerHTML = '<span class="muted small">Looking for this compound on the site…</span>';
    try {
      const res = await api('POST', `source-recipes/${rid}/find`, { name: el('name').value, aliases: el('aliases').value });
      if (res.page) { r = res.page; showAll = false; applied.clear(); pending.clear(); chosen.clear(); render(); return keepRead('recipe', { recipe: rid }); }
      if (res.paste) {  // a paste-only source: guide the copy and paste instead of fetching
        paste.hidden = false;
        box.querySelector('[data-pi-source]').value = res.paste;
        out.innerHTML = `<div class="small pi-paste-guide"><strong>${esc(res.recipe.name)}</strong> is paste only:
          <a href="${esc(res.paste)}" target="_blank" rel="noopener noreferrer">open the page</a> in your browser, select all (Ctrl+A) and copy (Ctrl+C),
          then paste it in the box above and click <em>Read text</em>. The remembered sections are marked as usual.</div>`;
        textIn.focus();
        return;
      }
      out.innerHTML = `<div class="small"><strong>${esc(res.recipe.name)}</strong>: ${res.tried.length ? 'not found at the remembered address' : 'no address learned yet'}.
        ${res.candidates.length ? `Pages on ${esc(res.recipe.host)} that look like a match:<ul class="pi-cands">${res.candidates.map(c =>
          `<li><button type="button" class="linklike" data-pi-cand="${esc(c.url)}">${esc(c.title || c.url)}</button> <span class="muted">${esc(shortUrl(c.url))}</span></li>`).join('')}</ul>`
          : `No matching pages found on ${esc(res.recipe.host)}.`}
        <div class="muted">Or enter the right page's address above and Read page; Remember then teaches the button that address.</div></div>`;
    } catch (err) { out.innerHTML = `<div class="pi-warn small">${esc(err.message)}</div>`; }
    finally { btn.disabled = false; }
  }
  recipesBox.addEventListener('click', async e => {
    if (e.target.closest('[data-pi-new-source]')) {
      return openNewSource({ compound: el('name').value.trim(), aliases: el('aliases').value, onDone: () => loadRecipeButtons() });
    }
    const chip = e.target.closest('[data-recipe-id]'), rid = chip?.dataset.recipeId;
    if (!chip) return;
    const b = e.target.closest('button');
    if (!b) return;
    if (b.matches('[data-pi-recipe-run]')) return runRecipe(rid, b);
    if (b.matches('[data-pi-recipe-close]')) { chip.querySelector('details').open = false; return chip.querySelector('summary').focus(); }
    try {
      if (b.dataset.piRecipeForget !== undefined) { await api('POST', `source-recipes/${rid}/forget`, { heading: b.dataset.piRecipeForget }); toast('Heading forgotten'); }
      else if (b.matches('[data-pi-recipe-undo]')) { await api('POST', `source-recipes/${rid}/undo`); toast('Undone'); }
      else if (b.matches('[data-pi-recipe-delete]')) {
        if (!confirm(`Delete the source "${chip.querySelector('[data-pi-recipe-run]').textContent}"? Its button and remembered headings go away.`)) return;
        await api('DELETE', `source-recipes/${rid}`); toast('Source deleted');
      } else return;
    } catch (err) { return toast(err.message, true); }
    const wasOpen = !b.matches('[data-pi-recipe-delete]');
    await loadRecipeButtons();
    if (wasOpen) recipesBox.querySelector(`[data-recipe-id="${rid}"] details`)?.setAttribute('open', '');
  });
  const dlgScroll = (el, by) => {  // scroll the dialog (or whatever scrolls around the form) down by `by` pixels
    for (let n = el; n; n = n.parentElement) if (n.scrollHeight > n.clientHeight + 1 && getComputedStyle(n).overflowY !== 'visible') { n.scrollTop += by; return; }
  };
  // an open ⋯ menu closes on a click elsewhere, or on Esc (which then doesn't close the compound form)
  const closeMenus = except => recipesBox.querySelectorAll('details.recipe-menu[open]').forEach(d => { if (d !== except) d.open = false; });
  form.addEventListener('click', e => closeMenus(e.target.closest('details.recipe-menu')));
  recipesBox.addEventListener('toggle', e => {  // an opened menu scrolls fully into view, above the form's Save bar
    if (e.target.matches('details.recipe-menu') && e.target.open) {
      const body = e.target.querySelector('.recipe-menu-body'), bar = form.querySelector(':scope > .form-actions');
      // keep it inside the form sideways: a button near the right edge opens its menu further left
      body.style.left = '0px';
      body.style.maxWidth = `${Math.min(420, form.clientWidth - 24)}px`;
      const room = form.getBoundingClientRect(), rect = body.getBoundingClientRect();
      const past = rect.right - (room.right - 12);
      if (past > 0) body.style.left = `${-Math.min(past, rect.left - (room.left + 12))}px`;
      const over = body.getBoundingClientRect().bottom - (bar ? bar.getBoundingClientRect().top : innerHeight) + 8;
      if (over > 0) dlgScroll(form, over);
    }
  }, true);
  recipesBox.addEventListener('keydown', e => {
    const open = e.target.closest('details.recipe-menu[open]');
    if (e.key === 'Escape' && open) { e.preventDefault(); e.stopPropagation(); open.open = false; open.querySelector('summary').focus(); }
  });
  // Enter in the name box confirms the name; it must not submit (and close) the compound form around it
  recipesBox.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches('[data-pi-recipe-rename]')) { e.preventDefault(); e.target.blur(); } });
  recipesBox.addEventListener('change', async e => {
    const inp = e.target.closest('[data-pi-recipe-rename], [data-pi-recipe-paste]');
    if (!inp) return;
    const rid = inp.closest('[data-recipe-id]').dataset.recipeId;
    try {
      if (inp.matches('[data-pi-recipe-paste]')) { await api('PUT', `source-recipes/${rid}`, { paste_only: inp.checked }); toast(inp.checked ? 'Paste only: this site is never fetched' : 'The button reads the page again'); }
      else { await api('PUT', `source-recipes/${rid}`, { name: inp.value }); toast('Renamed'); }
    } catch (err) { toast(err.message, true); }
    await loadRecipeButtons();
    recipesBox.querySelector(`[data-recipe-id="${rid}"] details`)?.setAttribute('open', '');
  });
  out.addEventListener('click', e => {
    const c = e.target.closest('[data-pi-cand]');
    if (c) { urlIn.value = c.dataset.piCand; readUrl(); }
  });
  urlIn.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); readUrl(); } });
  box.querySelector('[data-pi-paste-open]').addEventListener('click', () => { paste.hidden = false; textIn.focus(); });
  box.querySelector('[data-pi-paste-close]').addEventListener('click', () => { paste.hidden = true; });
  box.querySelector('[data-pi-read-text]').addEventListener('click', e => {
    if (!textIn.value.trim()) { textIn.focus(); return toast('Paste the page text first', true); }
    run({ text: textIn.value, source: box.querySelector('[data-pi-source]').value.trim() }, e.currentTarget, 'Reading the text…');
  });
}
VIEWS.log = view => tablePage(view, [
  { table: 'doses', heading: 'Dose log' },
  { table: 'metrics', heading: 'Body metrics', sub: 'Weight and body composition, heart and blood pressure, sleep and activity. Withings readings sync in automatically (Settings › Withings).' },
]);

/* ======================================================================= forms */
function datalists() {
  const names = new Set([...(state.cache.compounds || []).map(c => c.name), ...(state.cache.inventory || []).map(i => i.item),
    ...(state.cache.protocols || []).map(p => p.compound)].filter(Boolean));
  const sources = new Set([...(state.cache.sources || []).map(s => s.name),
    ...(state.cache.inventory || []).flatMap(i => [i.source, i.manufacturer])].filter(Boolean));
  const dl = (id, vals) => `<datalist id="dl-${id}">${[...vals].sort().map(v => `<option value="${esc(v)}">`).join('')}</datalist>`;
  return dl('compounds', names) + dl('sources', sources) + dl('units', ['mg', 'mcg', 'iu', 'ml']);
}
function fieldHtml(f, v) {
  const wide = f.type === 'textarea' || f.type === 'weekdays' ? ' wide' : '';
  const name = `name="${f.k}"`;
  const hint = f.hint ? `<span class="small">${esc(f.hint)}</span>` : '';
  if (f.type === 'heading') return `<div class="form-section wide">${esc(f.label)}</div>`;
  if (f.type === 'chart') return `<div class="field wide chart-editor" data-chart="${f.k}">
    <div class="chart-scroll"><table class="chart-table"><thead><tr><th>Weeks / phase</th><th>Dose</th><th>Unit</th><th>Route</th><th>Frequency</th><th>Evidence</th><th>Notes</th><th>To draw</th><th></th></tr></thead>
    <tbody data-chart-rows>${parseChart(v).map(chartRowHtml).join('')}</tbody></table></div>
    <div class="choice"><button type="button" class="btn sm" data-chart-add>Add row</button>
      <button type="button" class="btn sm" data-chart-dedupe title="Removes repeated rows (same dose, unit, route, frequency and label), keeping the first">Remove duplicate rows</button>
      <span class="small muted">To draw is for a U-100 syringe (or nasal sprays of about ${SPRAY_ML} mL), from the standard vial and water above. A row without a route uses the main route.</span></div></div>`;
  if (f.type === 'images') return `<div class="field wide img-editor" data-images${f.plain ? ' data-plain' : ''}>${f.plain ? `<span class="small muted">${esc(f.label)}</span>` : ''}
    <input type="hidden" name="${f.k}" value="${esc(typeof v === 'string' ? v : v ? JSON.stringify(v) : '')}">
    <div class="img-list" data-img-list></div>
    <div class="choice"><label class="btn sm">${f.plain ? 'Upload picture' : 'Upload images'}<input type="file" accept="image/png,image/jpeg,image/gif,image/webp" multiple data-img-file hidden></label>
      <input type="url" data-img-url placeholder="https://… image link" aria-label="Image link"><button type="button" class="btn sm" data-img-add-url>Add link</button></div>
    <span class="small muted">${esc(f.hint || 'Shown after the default picture on the compound page, which cycles through them. Uploads are shrunk to 1200 px and kept in the app\'s images folder. Up to 12.')}</span></div>`;
  if (f.type === 'buyitems') {
    const list = Array.isArray(v) && v.length ? v : [{}];
    return `<div class="field wide buy-items" data-buy-items><span class="small muted">${esc(f.label)}</span>
    <div class="chart-scroll"><table class="chart-table"><thead><tr><th>Item</th><th>Dose</th><th>Pack</th><th>Qty</th><th>Price each</th><th>Interest</th><th></th></tr></thead>
    <tbody data-bi-rows>${list.map(buyItemRowHtml).join('')}</tbody></table></div>
    <div class="choice"><button type="button" class="btn sm" data-bi-add>Add item</button>
      <span class="small muted">Price is for one pack; Qty multiplies it. Pack is vials per box (10), or strips × pills (10x10).</span></div></div>`;
  }
  if (f.type === 'where') return `<div class="field wide where-field" data-where><span class="small muted">${esc(f.label)}</span>
    <input type="hidden" name="${f.k}" value="${esc(v ?? '')}"><div data-where-body></div></div>`;
  if (f.type === 'routetabs') return `<div class="route-tabs wide" data-route-tabs hidden></div>`;
  if (f.type === 'overrides') return `<input type="hidden" name="${f.k}" value="${esc(typeof v === 'string' ? v : v ? JSON.stringify(v) : '')}">`;
  if (f.type === 'categories') {
    const set = new Set(String(v || '').split(',').filter(Boolean));
    return `<div class="field wide"><span class="small muted">${esc(f.label)}</span><div class="choice cat-choice" data-categories="${f.k}">${RESEARCH_CATEGORIES.map(([code, label, icon]) =>
      `<label class="check"><input type="checkbox" value="${code}" ${set.has(code) ? 'checked' : ''}>${icon} ${esc(label)}</label>`).join('')}</div>${f.hint ? `<span class="small">${esc(f.hint)}</span>` : ''}</div>`;
  }
  if (f.type === 'routes') {
    const set = new Set(String(v || '').split(',').filter(Boolean));
    return `<div class="field wide"><span class="small muted">${esc(f.label)}</span><div class="choice" data-routes="${f.k}">${ROUTES.map(([code, label]) =>
      `<label class="check"><input type="checkbox" value="${code}" ${set.has(code) ? 'checked' : ''}>${esc(routeShort(code) || label)}</label>`).join('')}</div>${f.hint ? `<span class="small">${esc(f.hint)}</span>` : ''}</div>`;
  }
  if (f.type === 'bool' && f.indicator) return `<label class="check indicator" title="${esc(f.hint || '')}"><input type="checkbox" ${name} ${v ? 'checked' : ''} disabled> ${esc(f.label)}</label>`;
  if (f.type === 'bool') return `<label class="check"><input type="checkbox" ${name} ${v ? 'checked' : ''}> ${esc(f.label)}</label>`;
  if (f.type === 'weekdays') {
    const set = new Set(String(v || '').split(',').filter(Boolean));
    return `<div class="field wide"><span class="small muted">${esc(f.label)}</span><div class="choice" data-weekdays="${f.k}">${WEEKDAYS.map((d, i) =>
      `<label class="check"><input type="checkbox" value="${i}" ${set.has(String(i)) ? 'checked' : ''}>${d}</label>`).join('')}</div></div>`;
  }
  if (f.type === 'icon') {
    const shownText = String(v ?? '').startsWith('data:') ? '' : (v ?? '');
    return `<div class="field wide"><span class="small muted">${esc(f.label)}</span><div class="icon-field">
      <span class="src-icon lg" data-icon-preview>${iconHtml(v)}</span>
      <input type="hidden" name="${f.k}" value="${esc(v ?? '')}">
      <input type="text" data-icon-text placeholder="Emoji, or https:// image link" value="${esc(shownText)}" aria-label="Icon emoji or image link">
      <label class="btn sm">Upload image<input type="file" accept="image/png,image/jpeg,image/gif,image/webp" data-icon-file hidden></label>
      <button type="button" class="btn sm" data-icon-clear>Clear</button></div></div>`;
  }
  let input;
  if (f.type === 'textarea') input = `<textarea ${name}>${esc(v)}</textarea>`;
  else if (f.type === 'select') {
    const opts = typeof f.options === 'function' ? f.options() : f.options;
    const cur = String(v ?? ''), known = opts.some(([val]) => String(val) === cur);
    const orphan = cur && !known ? `<option value="${esc(cur)}" selected>${esc(cur)}${f.allowNew ? ' (not in Sources)' : ''}</option>` : '';
    input = `<select ${name} ${f.allowNew ? 'data-new-source' : ''}>${f.blank === false ? '' : '<option value=""></option>'}${orphan}${opts.map(([val, lab, off]) =>
      `<option value="${esc(val)}" ${String(val) === cur ? 'selected' : off ? 'disabled' : ''}>${esc(lab)}</option>`).join('')}${
      f.allowNew ? '<option value="__new__">+ New source…</option>' : ''}</select>`;
  } else if (f.type === 'datetime') input = `<input type="datetime-local" ${name} value="${esc(v || '')}">`;
  else if (f.type === 'number') input = `<input type="number" step="any" ${name} value="${esc(v ?? '')}">`;
  else if (f.type === 'date') input = `<input type="date" ${name} value="${esc(v || '')}">`;
  else input = `<input type="text" ${name} value="${esc(v ?? '')}" ${f.list ? `list="dl-${f.list}"` : ''} ${f.req ? 'required' : ''}>`;
  return `<label class="field${wide}">${esc(f.label)}${f.req ? ' *' : ''}${input}${hint}</label>`;
}
function chartRowHtml(r = {}) {
  const inp = (c, v, extra = '') => `<input type="text" data-c="${c}" value="${esc(v ?? '')}" ${extra}>`;
  return `<tr data-chart-row><td>${inp('weeks', r.weeks, 'placeholder="Weeks 1–4" aria-label="Weeks or phase"')}</td>
    <td><input type="number" step="any" data-c="dose" value="${esc(r.dose ?? '')}" aria-label="Dose"></td>
    <td><select data-c="unit" aria-label="Unit">${CHART_UNITS.map(([v, l]) => `<option value="${v}" ${(r.unit || 'mcg') === v ? 'selected' : ''}>${l}</option>`).join('')}</select></td>
    <td><select data-c="route" aria-label="Route"><option value="">Main</option>${ROUTES.map(([v]) => `<option value="${v}" ${r.route === v ? 'selected' : ''}>${esc(routeShort(v))}</option>`).join('')}</select></td>
    <td>${inp('frequency', r.frequency, 'placeholder="daily" aria-label="Frequency"')}</td>
    <td><select data-c="evidence" aria-label="Evidence"><option value=""></option>${EVIDENCE.map(([v, l]) => `<option value="${v}" ${r.evidence === v ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></td>
    <td>${inp('notes', r.notes, 'aria-label="Notes"')}</td>
    <td class="num small" data-chart-draw></td>
    <td><button type="button" class="btn sm danger" data-chart-del aria-label="Remove row">×</button></td></tr>`;
}
function readChart(form) {
  return [...form.querySelectorAll('[data-chart-row]')].map(tr => Object.fromEntries(
    [...tr.querySelectorAll('[data-c]')].map(i => [i.dataset.c, i.value.trim()])));
}
/* Chart editor in the compound form: add / remove rows and keep "To draw" in step with the vial and water fields.
   Returns a function that replaces all rows (used by Import from page). */
function bindChartEditor(form) {
  const box = form.querySelector('.chart-editor');
  if (!box) return null;
  const body = box.querySelector('[data-chart-rows]');
  const el = n => form.elements[n];
  const update = () => body.querySelectorAll('[data-chart-row]').forEach(tr => {
    const get = c => tr.querySelector(`[data-c=${c}]`).value;
    tr.querySelector('[data-chart-draw]').textContent = doseAmountText(get('dose'), get('unit'), get('route') || el('route').value,
      { std_form: el('std_form').value, std_concentration: el('std_concentration').value, components: el('components').value,
        std_vial_amount: el('std_vial_amount').value, std_vial_unit: el('std_vial_unit').value, std_water_ml: el('std_water_ml').value });
  });
  /* Route tabs: each row belongs to its route's tab (a row without a route, or one for a route that isn't a tab,
     stays on the main tab). Rows of other tabs are hidden, not removed, so all of them are saved. */
  let tab = { cur: '', main: '', others: [] };
  const rowRoute = tr => tr.querySelector('[data-c=route]').value;
  const onTab = tr => {
    const r = rowRoute(tr);
    return tab.cur ? r === tab.cur : !r || r === tab.main || !tab.others.includes(r);
  };
  const filter = () => body.querySelectorAll('[data-chart-row]').forEach(tr => {
    tr.hidden = !onTab(tr);
    tr.querySelector('[data-c=route]').disabled = !!tab.cur;  // on a route's tab its rows keep that route
  });
  form._chartTab = (cur, main, others) => { tab = { cur, main, others }; filter(); };
  box.querySelector('[data-chart-add]').addEventListener('click', () => {
    body.insertAdjacentHTML('beforeend', chartRowHtml({ route: tab.cur })); update(); filter();
    body.lastElementChild.querySelector('input').focus();
  });
  body.addEventListener('change', e => {
    if (e.target.dataset.c !== 'route' || tab.cur) return;
    const tr = e.target.closest('tr');
    if (!onTab(tr)) { filter(); toast(`Row moved to the ${routeShort(rowRoute(tr))} tab`); }
  });
  body.addEventListener('click', e => { if (e.target.closest('[data-chart-del]')) { e.target.closest('tr').remove(); } });
  const grid = box.closest('.form-grid');  // rebuilt with each dialog, unlike the form itself
  grid.addEventListener('input', e => { if (e.target.closest('.chart-editor') || /^std_|^components$/.test(e.target.name || '')) update(); });
  grid.addEventListener('change', e => { if (['std_vial_unit', 'std_form', 'route'].includes(e.target.name) || ['unit', 'route'].includes(e.target.dataset.c)) update(); });
  update();
  box.querySelector('[data-chart-dedupe]').addEventListener('click', () => {
    const d = dedupeChart(readChart(form));
    if (!d.skipped) return toast('No duplicate rows');
    body.innerHTML = d.rows.map(chartRowHtml).join(''); update(); filter();
    toast(`Removed ${d.skipped} duplicate row${d.skipped === 1 ? '' : 's'}. Save to keep the change.`);
  });
  return rows => { body.innerHTML = rows.map(chartRowHtml).join(''); update(); filter(); };
}
/* Route tabs in the compound form. The main route's values live in the named fields; while another route's tab is
   open those fields show that route's own values (blank = same as main, shown as the placeholder). */
function bindRouteTabs(form) {
  const main = form.elements.route, box = form.querySelector('[data-routes="other_routes"]'), hidden = form.elements.route_overrides;
  if (!main || !box || !hidden) return;
  const ov = parseOverrides(hidden.value);
  const mainVals = Object.fromEntries(ROUTE_FIELDS.map(k => [k, form.elements[k].value]));
  let cur = '';  // '' = the main route
  const others = () => [...box.querySelectorAll('input:checked')].map(i => i.value).filter(v => v !== main.value);
  const mainName = () => routeShort(main.value) || 'Main route';
  const keep = () => ROUTE_FIELDS.forEach(k => {
    const v = form.elements[k].value;
    if (cur) (ov[cur] ||= {})[k] = v; else mainVals[k] = v;
  });
  const render = () => {
    const list = others();
    const html = list.length ? `<span class="small muted">Values for</span><div class="seg" role="group" aria-label="Route">${['', ...list].map(r =>
      `<button type="button" data-rt="${r}" aria-pressed="${r === cur}">${esc(r ? routeShort(r) : `${mainName()} (main)`)}</button>`).join('')}</div>
      <span class="small muted">${cur ? `Highlighted fields and the dosage chart are for ${esc(routeShort(cur))}; leave a field blank to use the ${esc(mainName())} value. Greyed fields are shared by all routes: edit them on the ${esc(mainName())} (main) tab.` : 'Highlighted fields and the dosage chart can differ by route.'}</span>` : '';
    form.querySelectorAll('[data-route-tabs]').forEach(b => { b.innerHTML = html; b.hidden = !list.length; });
    [...ROUTE_FIELDS.map(k => form.elements[k].closest('.field')), form.querySelector('.chart-editor')].forEach(f => {
      f?.classList.toggle('rv-field', list.length > 0);
      f?.classList.toggle('rv-override', !!cur);
    });
    lockShared(!!cur);
    form._chartTab?.(cur, main.value, list);
    form._trialsRefresh?.();
  };
  // On another route's tab only that route's fields can be edited; everything shared is greyed out and disabled.
  const grid = form.querySelector('.form-grid');
  const lockShared = lock => {
    grid.classList.toggle('rv-locked', lock);
    form.querySelectorAll('.pubchem:not(.trials-box), .att-editor').forEach(x => { x.classList.toggle('rv-locked', lock); x.inert = lock; });
    grid.querySelectorAll('input, select, textarea, button').forEach(x => {
      if (x.closest('[data-route-tabs]') || x.closest('.chart-editor') || ROUTE_FIELDS.includes(x.name)) return;
      if (lock && !x.disabled) { x.disabled = true; x.dataset.rvLocked = '1'; }
      else if (!lock && x.dataset.rvLocked) { x.disabled = false; delete x.dataset.rvLocked; }
    });
  };
  const show = r => {
    keep();
    cur = r;
    ROUTE_FIELDS.forEach(k => {
      const el = form.elements[k];
      el.value = r ? (ov[r]?.[k] || '') : mainVals[k];
      el.placeholder = r && mainVals[k] ? `Same as ${mainName()}: ${mainVals[k].replace(/\s+/g, ' ').slice(0, 140)}` : '';
    });
    render();
  };
  const syncMain = () => box.querySelectorAll('label').forEach(l => {
    const i = l.querySelector('input'), isMain = i.value === main.value;
    l.hidden = isMain;
    if (isMain) i.checked = false;
  });
  main.addEventListener('change', () => { if (cur) show(''); syncMain(); render(); });
  box.addEventListener('change', () => { if (cur && !others().includes(cur)) show(''); else render(); });
  form.querySelectorAll('[data-route-tabs]').forEach(b => b.addEventListener('click', e => {
    const t = e.target.closest('[data-rt]');
    if (t) show(t.dataset.rt);
  }));
  syncMain(); render();
  form._routeTabs = {
    current: () => cur,
    mainName,
    // [label, value, field] for every route-specific field of every route (the main route first)
    texts() {
      const list = others(), name = k => (FIELD_LABELS[k] || k).toLowerCase();
      const out = ROUTE_FIELDS.map(k => [list.length ? `${mainName()} ${name(k)}` : FIELD_LABELS[k] || k, cur ? mainVals[k] : form.elements[k].value, k, '']);
      for (const r of list) for (const k of ROUTE_FIELDS) out.push([`${routeShort(r)} ${name(k)}`, cur === r ? form.elements[k].value : ov[r]?.[k] || '', k, r]);
      return out;
    },
    setText(route, k, v) {  // replace a route-specific field's value for any route ('' = the main route)
      if (!route || route === main.value) { if (cur) mainVals[k] = v; else form.elements[k].value = v; }
      else if (cur === route) form.elements[k].value = v;
      else (ov[route] ||= {})[k] = v;
    },
    /* add text to a route-specific field for any route without switching tabs: the main route's own field, or
       another route's values (ticking that route under Other routes first). Returns the route's short name. */
    applyTo(route, field, text) {
      const join = (a, b) => !String(a || '').trim() ? b : String(a).includes(b) ? a : `${String(a).trim()}\n\n${b}`;
      if (!main.value && route) { main.value = route; main.dispatchEvent(new Event('change', { bubbles: true })); }
      if (!route || route === main.value) {
        if (cur) mainVals[field] = join(mainVals[field], text);
        else form.elements[field].value = join(form.elements[field].value, text);
        return mainName();
      }
      const tick = box.querySelector(`input[value="${route}"]`);
      if (tick && !tick.checked) tick.checked = true;
      if (cur === route) form.elements[field].value = join(form.elements[field].value, text);
      else (ov[route] ||= {})[field] = join(ov[route]?.[field] || '', text);
      render();
      return routeShort(route);
    },
    flush() {
      show('');
      const out = {};
      for (const r of others()) {
        const o = Object.fromEntries(ROUTE_FIELDS.map(k => [k, (ov[r]?.[k] || '').trim()]).filter(([, v]) => v));
        if (Object.keys(o).length) out[r] = o;
      }
      hidden.value = Object.keys(out).length ? JSON.stringify(out) : '';
    },
  };
}
function readForm(form, fields) {
  form._routeTabs?.flush();  // puts the main route's values back in the fields and the others in route_overrides
  const out = {};
  for (const f of fields) {
    if (f.type === 'heading' || f.type === 'routetabs' || f.indicator) continue;
    if (f.type === 'chart') out[f.k] = readChart(form);
    else if (f.type === 'buyitems') out[f.k] = [...form.querySelectorAll('[data-bi-row]')].map(tr => Object.fromEntries(
      [...tr.querySelectorAll('[data-c]')].map(i => [i.dataset.c, i.value.trim()]))).filter(r => r.item);
    else if (f.type === 'bool') out[f.k] = form.elements.namedItem(f.k).checked;
    else if (f.type === 'categories') out[f.k] = [...form.querySelectorAll(`[data-categories="${f.k}"] input:checked`)].map(i => i.value).join(',');
    else if (f.type === 'routes') out[f.k] = [...form.querySelectorAll(`[data-routes="${f.k}"] input:checked`)].map(i => i.value).join(',');
    else if (f.type === 'weekdays') out[f.k] = [...form.querySelectorAll(`[data-weekdays="${f.k}"] input:checked`)].map(i => i.value).join(',');
    // namedItem, not elements[k]: elements.item is the collection's own item() method, so an 'item' field read as undefined
    else out[f.k] = form.elements.namedItem(f.k).value;
  }
  return out;
}
function extraHtml(extra) {
  try {
    const obj = JSON.parse(extra);
    delete obj.source_line;
    const entries = Object.entries(obj);
    if (!entries.length) return '';
    return `<div class="extra"><strong>Kept from the spreadsheet import:</strong>\n${entries.map(([k, v]) => `${esc(k)}: ${esc(v)}`).join('\n')}</div>`;
  } catch { return ''; }
}

function bindIconField(box) {
  const hidden = box.querySelector('input[type=hidden]'), text = box.querySelector('[data-icon-text]');
  const preview = box.querySelector('[data-icon-preview]');
  const set = v => { hidden.value = v; preview.innerHTML = iconHtml(v); };
  text.addEventListener('input', () => set(text.value.trim()));
  box.querySelector('[data-icon-clear]').addEventListener('click', () => { text.value = ''; set(''); });
  box.querySelector('[data-icon-file]').addEventListener('change', async e => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    try {
      const bmp = await createImageBitmap(file), size = 96;
      const c = document.createElement('canvas'); c.width = c.height = size;
      const k = Math.min(size / bmp.width, size / bmp.height), w = bmp.width * k, h = bmp.height * k;
      c.getContext('2d').drawImage(bmp, (size - w) / 2, (size - h) / 2, w, h);
      text.value = ''; set(c.toDataURL('image/png'));
    } catch { toast('Could not read that image', true); }
  });
}
function bindNewSource(form, sel) {
  let prev = sel.value;
  sel.addEventListener('change', async () => {
    if (sel.value !== '__new__') { prev = sel.value; return; }
    const name = (prompt('Name of the new source') || '').trim();
    if (!name) { sel.value = prev; return; }
    try {
      let src = findSource(name);
      if (!src) {
        await api('POST', 'sources', { name });
        state.cache.sources = null; await loadRows('sources');
        src = findSource(name);
      }
      form.querySelectorAll('select[data-new-source]').forEach(s => {
        if (![...s.options].some(o => o.value === src.name)) s.insertBefore(new Option(src.name, src.name), s.querySelector('option[value="__new__"]'));
      });
      sel.value = prev = src.name;
      toast(`Added ${src.name} to Sources`);
    } catch (err) { sel.value = prev; toast(err.message, true); }
  });
}

/* Order form: entry starts in Test. Second test opens once Test has an entry, Third once Second does (a box that
   already holds text stays open so nothing is hidden; saving moves entries up to fill an empty box). COA recorded
   follows Test as you type. */
function bindOrderTests(form) {
  const [t1, t2, t3] = ['test1', 'test2', 'test3'].map(k => form.elements[k]);
  const coa = form.elements.coa_recorded;
  const has = el => el.value.trim() !== '';
  const update = () => {
    t2.disabled = !has(t1) && !has(t2);
    t3.disabled = !has(t2) && !has(t3);
    t2.placeholder = t2.disabled ? 'Enter Test first' : '';
    t3.placeholder = t3.disabled ? 'Enter Second test first' : '';
    if (coa) coa.checked = has(t1);
  };
  [t1, t2, t3].forEach(el => el.addEventListener('input', update));
  update();
}

async function openForm(table, id, preset = {}) {
  const sch = SCHEMAS[table];
  await ensureLookups();
  const row = id ? await api('GET', `${sch.endpoint}/${id}`) : { ...DEFAULTS[table](), ...preset };
  const form = $('#modal-form'), dlg = $('#modal');
  form.innerHTML = `<h2>${id ? 'Edit' : 'Add'} ${esc(sch.title)}</h2>
    ${table === 'compounds' ? `<details class="form-tools" ${store.get('compoundTools', false) ? 'open' : ''}>
      <summary><span class="btn sm">Tools</span><span class="muted small">PubChem lookup · Pill identifier · Clinical trials · Import from page</span></summary>
      <div class="pubchem"><strong class="small">PubChem</strong><button type="button" class="btn" data-form="pubchem">Look up by name</button>
      <button type="button" class="btn" data-form="pubchem-cid">Fill from CID</button>
      <span class="muted small">Reads the PubChem (NIH) record. Approved drugs have pharmacology and half-life; most research peptides only have identity data. No dosing information.</span>
      <div id="pubchem-result"></div></div>${pillToolHtml()}${trialsHtml()}${pageImportHtml()}</details>` : ''}
    ${table === 'experiences' ? `<div class="form-tools exp-fill"><strong class="small">Fill from link</strong>
      <input type="text" data-exp-url placeholder="https://… (forum post, article, video)" aria-label="Link to read">
      <button type="button" class="btn" data-exp-read>Read link</button>
      <details class="small"><summary>Or paste text</summary><textarea data-exp-text rows="4" placeholder="Paste the post or transcript"></textarea>
        <button type="button" class="btn sm" data-exp-paste>Use pasted text</button></details>
      <span class="muted small">Fills empty fields with the source, date, an excerpt and the first dose, schedule and route it mentions. Check them before saving.</span></div>` : ''}
    <div class="form-grid">${sch.fields.map(f => fieldHtml(f, row[f.k])).join('')}</div>
    ${table === 'compounds' ? attachmentEditorHtml(id) : ''}
    ${row.extra ? extraHtml(row.extra) : ''}
    <div class="form-actions">${id ? '<button type="button" class="btn danger left" data-form="delete">Delete</button>' : ''}
      <button type="button" class="btn" data-form="cancel">Cancel</button><button class="btn primary">Save</button></div>${datalists()}`;
  form._routeTabs = form._chartTab = form._trialsRefresh = form._pillRefresh = form._imageItems = form._removeImages = form._addImage = null;  // the dialog is shared; only the compound form sets these
  form.onsubmit = async e => {
    e.preventDefault();
    try {
      const data = readForm(form, sch.fields);
      if (table === 'compounds') data.needs_review = false;  // saving the form counts as reviewed
      const r = id ? await api('PUT', `${sch.endpoint}/${id}`, data) : await api('POST', sch.endpoint, data);
      if (table === 'recons' && data.open_vial && data.inventory_id) await api('POST', `inventory/${data.inventory_id}/open-vial`);
      const added = r?.new_compounds || [];
      dlg.close(); toast(added.length ? `Saved · added ${added.join(', ')} to Compounds` : 'Saved'); afterChange();
    } catch (err) { toast(err.message, true); }
  };
  let attChanged = false;  // attachments save immediately, so refresh the page behind the dialog even on Cancel
  if (table === 'compounds') {
    bindPubchem(form);
    const markAtt = () => { attChanged = true; };
    const refreshAtt = id ? bindAttachmentEditor(form, id, markAtt) : null;
    const setChart = bindChartEditor(form);
    bindRouteTabs(form);
    bindTrials(form, setChart);
    bindPillTool(form);
    bindImageEditor(form);
    bindNotesTidy(form);
    bindVialForm(form);
    bindPageImport(form, id, () => { markAtt(); refreshAtt?.(); }, setChart);
  }
  if (table === 'orders') bindOrderTests(form);
  if (table === 'orders' || table === 'inventory') bindTestCopyFields(form);
  if (table === 'experiences') bindExperienceFill(form);
  if (table === 'recons') bindReconForm(form);
  if (table === 'future_buys') { bindImageEditor(form); bindBuyItems(form); }
  if (table === 'doses') await bindDoseForm(form, id);
  dlg.onclose = () => { dlg.onclose = null; if (attChanged) afterChange(); };
  form.querySelectorAll('.icon-field').forEach(bindIconField);
  form.querySelectorAll('select[data-new-source]').forEach(sel => bindNewSource(form, sel));
  form.querySelector('[data-form=cancel]').onclick = () => dlg.close();
  const del = form.querySelector('[data-form=delete]');
  if (del) del.onclick = async () => {
    if (!confirm(`Delete this ${sch.title}?`)) return;
    try {
      await api('DELETE', `${sch.endpoint}/${id}`); dlg.close(); toast('Deleted');
      if (table === 'compounds' && state.sub) { state.cache = {}; location.hash = 'compounds'; } else afterChange();
    } catch (err) { toast(err.message, true); }
  };
  showModal(dlg, form);
  form.querySelector('.form-grid').querySelector('input:not([type=checkbox]):not([type=hidden]),select,textarea')?.focus();
  form.querySelector('.form-tools')?.addEventListener('toggle', e => store.set('compoundTools', e.target.open));
}

/* ======================================================================= QR code
   A small QR encoder (ISO/IEC 18004): byte mode, error correction level M, the smallest version 1–40 that fits,
   rendered as SVG. No library: the app loads no outside scripts. qrSvg(text) returns '' if the text is too long. */
const QR_ECC_PER_BLOCK_M = [0, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24, 28, 28, 26, 26, 26, 26, 28, 28, 28, 28, 28,
  28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28];
const QR_BLOCKS_M = [0, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14, 16, 17, 17, 18, 20, 21, 23, 25, 26, 28, 29, 31, 33,
  35, 37, 38, 40, 43, 45, 47, 49];
function qrRawModules(ver) {  // modules left for data and error correction once the function patterns are placed
  let n = (16 * ver + 128) * ver + 64;
  if (ver >= 2) { const a = Math.floor(ver / 7) + 2; n -= (25 * a - 10) * a - 55; if (ver >= 7) n -= 36; }
  return n;
}
const qrDataCodewords = ver => Math.floor(qrRawModules(ver) / 8) - QR_ECC_PER_BLOCK_M[ver] * QR_BLOCKS_M[ver];
function qrGfMul(x, y) {  // multiply in GF(2^8) with the QR polynomial 0x11D
  let z = 0;
  for (let i = 7; i >= 0; i--) { z = (z << 1) ^ ((z >>> 7) * 0x11D); z ^= ((y >>> i) & 1) * x; }
  return z;
}
function qrRsDivisor(degree) {
  const r = new Array(degree).fill(0); r[degree - 1] = 1;
  let root = 1;
  for (let i = 0; i < degree; i++) {
    for (let j = 0; j < r.length; j++) { r[j] = qrGfMul(r[j], root); if (j + 1 < r.length) r[j] ^= r[j + 1]; }
    root = qrGfMul(root, 0x02);
  }
  return r;
}
function qrRsRemainder(data, divisor) {
  const r = divisor.map(() => 0);
  for (const b of data) {
    const f = b ^ r.shift(); r.push(0);
    divisor.forEach((d, i) => { r[i] ^= qrGfMul(d, f); });
  }
  return r;
}
function qrAlignPositions(ver) {
  if (ver === 1) return [];
  const n = Math.floor(ver / 7) + 2, size = ver * 4 + 17;
  const step = ver === 32 ? 26 : Math.ceil((ver * 4 + 4) / (n * 2 - 2)) * 2;
  const out = [6];
  for (let pos = size - 7; out.length < n; pos -= step) out.splice(1, 0, pos);
  return out;
}
function qrEncode(text) {
  const bytes = [...new TextEncoder().encode(text)];
  let ver = 1;
  for (; ver <= 40; ver++) if (4 + (ver <= 9 ? 8 : 16) + bytes.length * 8 <= qrDataCodewords(ver) * 8) break;
  if (ver > 40) return null;
  // data bits: mode 0100 (byte), character count, the bytes, terminator, padding
  const bits = [];
  const put = (v, n) => { for (let i = n - 1; i >= 0; i--) bits.push((v >>> i) & 1); };
  put(4, 4); put(bytes.length, ver <= 9 ? 8 : 16); bytes.forEach(b => put(b, 8));
  const cap = qrDataCodewords(ver) * 8;
  put(0, Math.min(4, cap - bits.length));
  put(0, (8 - bits.length % 8) % 8);
  for (let pad = 0xEC; bits.length < cap; pad ^= 0xEC ^ 0x11) put(pad, 8);
  const data = [];
  for (let i = 0; i < bits.length; i += 8) data.push(parseInt(bits.slice(i, i + 8).join(''), 2));
  // split into blocks, add Reed–Solomon error correction, interleave
  const nBlocks = QR_BLOCKS_M[ver], eccLen = QR_ECC_PER_BLOCK_M[ver], raw = Math.floor(qrRawModules(ver) / 8);
  const nShort = nBlocks - raw % nBlocks, shortLen = Math.floor(raw / nBlocks), div = qrRsDivisor(eccLen);
  const blocks = [];
  for (let i = 0, k = 0; i < nBlocks; i++) {
    const dat = data.slice(k, k + shortLen - eccLen + (i < nShort ? 0 : 1));
    k += dat.length;
    const ecc = qrRsRemainder(dat, div);
    if (i < nShort) dat.push(0);
    blocks.push(dat.concat(ecc));
  }
  const words = [];
  for (let i = 0; i < blocks[0].length; i++) {
    blocks.forEach((b, j) => { if (i !== shortLen - eccLen || j >= nShort) words.push(b[i]); });
  }
  // function patterns
  const size = ver * 4 + 17;
  const mod = Array.from({ length: size }, () => new Array(size).fill(false));
  const fn = Array.from({ length: size }, () => new Array(size).fill(false));
  const set = (x, y, dark) => { mod[y][x] = dark; fn[y][x] = true; };
  for (let i = 0; i < size; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
  for (const [cx, cy] of [[3, 3], [size - 4, 3], [3, size - 4]]) {
    for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
      const x = cx + dx, y = cy + dy, d = Math.max(Math.abs(dx), Math.abs(dy));
      if (x >= 0 && x < size && y >= 0 && y < size) set(x, y, d !== 2 && d !== 4);
    }
  }
  const al = qrAlignPositions(ver), last = al.length - 1;
  al.forEach((ax, i) => al.forEach((ay, j) => {
    if ((i === 0 && j === 0) || (i === 0 && j === last) || (i === last && j === 0)) return;
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) set(ax + dx, ay + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
  }));
  const drawFormat = mask => {
    const d = (0 << 3) | mask;  // level M = 00
    let r = d;
    for (let i = 0; i < 10; i++) r = (r << 1) ^ ((r >>> 9) * 0x537);
    const b = ((d << 10) | r) ^ 0x5412, bit = i => ((b >>> i) & 1) === 1;
    for (let i = 0; i <= 5; i++) set(8, i, bit(i));
    set(8, 7, bit(6)); set(8, 8, bit(7)); set(7, 8, bit(8));
    for (let i = 9; i < 15; i++) set(14 - i, 8, bit(i));
    for (let i = 0; i < 8; i++) set(size - 1 - i, 8, bit(i));
    for (let i = 8; i < 15; i++) set(8, size - 15 + i, bit(i));
    set(8, size - 8, true);  // the dark module
  };
  drawFormat(0);
  if (ver >= 7) {
    let r = ver;
    for (let i = 0; i < 12; i++) r = (r << 1) ^ ((r >>> 11) * 0x1F25);
    const b = (ver << 12) | r;
    for (let i = 0; i < 18; i++) {
      const dark = ((b >>> i) & 1) === 1, a = size - 11 + i % 3, c = Math.floor(i / 3);
      set(a, c, dark); set(c, a, dark);
    }
  }
  // codewords in the zigzag order
  let bi = 0;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let v = 0; v < size; v++) for (let j = 0; j < 2; j++) {
      const x = right - j, up = ((right + 1) & 2) === 0, y = up ? size - 1 - v : v;
      if (!fn[y][x] && bi < words.length * 8) { mod[y][x] = ((words[bi >>> 3] >>> (7 - (bi & 7))) & 1) === 1; bi++; }
    }
  }
  // try the eight masks and keep the one with the lowest penalty
  const MASKS = [(x, y) => (x + y) % 2 === 0, (x, y) => y % 2 === 0, x => x % 3 === 0, (x, y) => (x + y) % 3 === 0,
    (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0, (x, y) => x * y % 2 + x * y % 3 === 0,
    (x, y) => (x * y % 2 + x * y % 3) % 2 === 0, (x, y) => ((x + y) % 2 + x * y % 3) % 2 === 0];
  const applyMask = m => { for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if (!fn[y][x] && MASKS[m](x, y)) mod[y][x] = !mod[y][x]; };
  const penalty = () => {
    let p = 0, dark = 0;
    const line = get => {  // runs of five or more, and finder-like 1:1:3:1:1 patterns with light space beside them
      let run = 1;
      for (let i = 1; i <= size; i++) {
        if (i < size && get(i) === get(i - 1)) run++;
        else { if (run >= 5) p += run - 2; run = 1; }
      }
      for (let i = 0; i + 7 <= size; i++) {
        const s = [0, 1, 2, 3, 4, 5, 6].map(k => get(i + k));
        if (!(s[0] && !s[1] && s[2] && s[3] && s[4] && !s[5] && s[6])) continue;
        const lightBefore = [1, 2, 3, 4].every(k => i - k < 0 || !get(i - k));
        const lightAfter = [0, 1, 2, 3].every(k => i + 7 + k >= size || !get(i + 7 + k));
        if (lightBefore || lightAfter) p += 40;
      }
    };
    for (let y = 0; y < size; y++) line(x => mod[y][x]);
    for (let x = 0; x < size; x++) line(y => mod[y][x]);
    for (let y = 0; y + 1 < size; y++) for (let x = 0; x + 1 < size; x++) {
      const c = mod[y][x];
      if (c === mod[y][x + 1] && c === mod[y + 1][x] && c === mod[y + 1][x + 1]) p += 3;
    }
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if (mod[y][x]) dark++;
    p += Math.floor(Math.abs(dark * 20 - size * size * 10) / (size * size)) * 10;
    return p;
  };
  let best = 0, bestP = Infinity;
  for (let m = 0; m < 8; m++) {
    applyMask(m); drawFormat(m);
    const pen = penalty();
    if (pen < bestP) { best = m; bestP = pen; }
    applyMask(m);  // undo
  }
  applyMask(best); drawFormat(best);
  return mod;
}
function qrSvg(text, label = 'QR code') {
  const mod = qrEncode(text);
  if (!mod) return '';
  const n = mod.length, q = 4;  // four modules of quiet zone
  let path = '';
  mod.forEach((row, y) => {
    for (let x = 0; x < n; x++) {
      if (!row[x]) continue;
      let w = 1;
      while (x + w < n && row[x + w]) w++;
      path += `M${x + q} ${y + q}h${w}v1h-${w}z`;
      x += w - 1;
    }
  });
  return `<svg class="qrcode" viewBox="0 0 ${n + q * 2} ${n + q * 2}" role="img" aria-label="${esc(label)}" shape-rendering="crispEdges">
    <rect width="100%" height="100%" fill="#fff"/><path d="${path}" fill="#000"/></svg>`;
}

/* ======================================================================= inventory card
   Clicking an inventory row opens this card instead of the edit form: the item, its compound's quick reference, and
   the first test: a QR code for its link (to scan the COA on a phone), or its text when it is not a link. */
/* Links in free text. A link ends at whitespace or where another http(s):// starts, since some fields hold several
   links run together ("https://discord.gg/…https://t.me/…"). */
const LINK_RE = /https?:\/\/(?:(?!https?:\/\/)[^\s<>"'])+|\bwww\.(?:(?!https?:\/\/)[^\s<>"'])+/gi;
function allLinks(text) {
  return [...String(text || '').matchAll(LINK_RE)].map(m => {
    const raw = m[0].replace(/[).,;:!?]+$/, '');  // trailing punctuation from a sentence
    return { url: /^https?:/i.test(raw) ? raw : `https://${raw}`, shown: raw, match: m[0] };
  });
}
function testLink(text) {
  const links = allLinks(text);
  if (!links.length) return null;
  const rest = links.reduce((t, l) => t.replace(l.match, ' '), String(text)).replace(/[ \t]+/g, ' ').trim();
  return { ...links[0], rest, others: links.slice(1) };
}
function invQuickRows(c) {
  const route = c.route || '';
  const vm = vialMath(c), unit = (c.std_vial_unit || 'mg') === 'iu' ? 'IU' : 'mg';
  const conc = concentrationText(c).split(' · ')[0];
  const perUnit = vm.amount && vm.ml && (!route || INJECTED.has(route)) ? (() => {
    const x = vm.amount / vm.ml / 100;
    return unit === 'IU' ? `${fmtNum(Math.round(x * 1000) / 1000)} IU` : x >= 1 ? `${fmtNum(Math.round(x * 100) / 100)} mg` : `${fmtNum(Math.round(x * 10000) / 10)} mcg`;
  })() : '';
  return [
    ['Route', routesText(c), '', 'route'],
    ['Standard vial', vm.premixed ? (c.std_volume_ml ? `${fmtNum(c.std_volume_ml)} mL premixed` : 'Premixed') : c.std_vial_amount ? `${fmtNum(c.std_vial_amount)} ${unit}` : '', '', 'vial'],
    ['Water to add', !vm.premixed && c.std_water_ml ? `${fmtNum(c.std_water_ml)} mL` : '', 'bacteriostatic water', 'drop'],
    ['Concentration', conc, '', 'conc'],
    ['One U-100 unit', perUnit, '0.01 mL', 'syringe'],
    ['Typical dose', c.typical_dose, '', 'dose'],
    ['Frequency', c.typical_frequency, '', 'repeat'],
    ['Cycle length', c.cycle_length, '', 'calendar'],
    ['Half-life', c.half_life_hours != null ? `${fmtNum(c.half_life_hours)} h` : '', c.half_life_hours >= 48 ? `about ${fmtNum(Math.round(c.half_life_hours / 2.4) / 10)} days` : '', 'clock'],
  ].filter(([, v]) => v);
}
/* The card shared by inventory items and orders: a hero header, the compound's quick reference and picture, the
   first test as a QR code (or its text), details, and buttons. spec: { eyebrow, title, strength, sub, chips: [[label,
   value, cls]], c, testText, details: [[label, value, linkify?]], notes, actions: html, detailsTitle } — with
   detailsTitle (orders), the details and notes take the quick reference's place beside the test, under that heading. */
function cardHtml(s) {
  const c = s.c, rows = c ? invQuickRows(c) : [];
  const t = String(s.testText || '').trim(), link = testLink(t);
  const qr = link ? qrSvg(link.url, `QR code for ${link.shown}`) : '';
  const chip = ([label, v, cls = '']) => v || v === 0 ? `<span class="inv-chip ${cls}"><span>${esc(label)}</span>${esc(v)}</span>` : '';
  const details = (s.details || []).filter(([, v]) => v);
  const detailsDl = cls => `<dl class="inv-details ${cls}">${details.map(([k, v, links]) => `<dt>${esc(k)}</dt><dd>${links ? linkify(v) : esc(v)}</dd>`).join('')}
      ${s.notes ? `<dt>Notes</dt><dd class="pre">${linkify(s.notes)}</dd>` : ''}</dl>`;
  // s.archived (an archived order or inventory item): muted header and an ARCHIVED stamp
  return `<div class="inv-card${s.archived ? ' archived' : ''}">
    <div class="inv-hero">
      <div class="inv-hero-text">
        <div class="eyebrow">${esc(s.eyebrow)}${c?.category ? ` · ${esc(c.category)}` : ''}</div>
        <h2>${esc(s.title || '(no name)')}${s.strength ? ` <span>${esc(s.strength)}</span>` : ''}</h2>
        <div class="inv-sub">${esc(s.sub || 'No source recorded')}</div>
        <div class="inv-chips">${(s.chips || []).map(chip).join('')}</div>
      </div>
      ${s.artHtml ?? (c ? `<div class="inv-art">${productArt(c, c.route || '')}</div>` : '')}
    </div>
    ${s.archived ? `<div class="stamp-anchor"><div class="archived-stamp" title="${esc(s.archived)}">Archived</div></div>` : ''}
    ${s.bodyHtml ?? `<div class="inv-body">
      ${s.detailsTitle ? `<section class="inv-quick"><h3>${esc(s.detailsTitle)}</h3>${details.length || s.notes ? detailsDl('in-panel') : '<p class="muted small">No details recorded.</p>'}</section>` : `<section class="inv-quick">
        <h3>Quick reference</h3>
        ${c ? (rows.length ? `<div class="inv-rows">${rows.map(([k, v, sub, icon]) => `<div class="qr-row">${qrIcon(icon)}<div>
            <div class="qr-label">${esc(k)}</div><div class="qr-value">${esc(v)}</div>${sub ? `<div class="qr-sub">${esc(sub)}</div>` : ''}</div></div>`).join('')}</div>`
          : `<p class="muted small">No quick reference for ${esc(c.name)} yet. Add the standard vial, water and typical dose on its compound page.</p>`)
          : `<p class="muted small">This ${esc(s.kindWord || 'item')} doesn't match a compound (by name or alias), so there is no quick reference. Rename it, or add the name as an alias on the compound.</p>`}
      </section>`}
      <section class="inv-test">
        <h3>Test / COA</h3>${s.testNote ? `<p class="muted small inv-test-note">${esc(s.testNote)}</p>` : ''}
        ${!t ? `<p class="muted small">${esc(s.noTestText || 'No test recorded. Add the COA link or result with Edit.')}</p>`
          : link ? `${qr ? `<a class="inv-qr" href="${esc(link.url)}" target="_blank" rel="noopener noreferrer" title="Open the test">${qr}</a>
              <p class="muted small" style="text-align:center;margin:6px 0 0">Scan with your phone to open the test</p>` : ''}
            <a class="inv-link small" href="${esc(link.url)}" target="_blank" rel="noopener noreferrer">${esc(link.shown)}</a>
            ${link.others.map(l => `<a class="inv-link small" href="${esc(l.url)}" target="_blank" rel="noopener noreferrer">${esc(l.shown)}</a>`).join('')}
            ${link.rest ? `<div class="inv-test-text">${esc(link.rest)}</div>` : ''}
            ${[link, ...link.others].map(l => testCopyHtml(l.url, 'card')).join('')}`
          : `<div class="inv-test-text">${esc(t)}</div>`}
      </section>
    </div>`}
    ${s.extraHtml || ''}
    ${!s.detailsTitle && (details.length || s.notes) ? detailsDl('') : ''}
    <div class="form-actions">${s.actions}</div></div>`;
}
/* The saved copy of one test link: on a card (mode 'card', with a preview) or under a test field in the edit form
   (mode 'form'). Keeping a copy is optional, so without one this is only a quiet, folded "Keep a local copy". */
function testCopyHtml(url, mode = 'card') {
  const it = testCopyItem(url), c = it.copy, short = url.replace(/^https?:\/\/(www\.)?/, '').slice(0, 48);
  const where = mode === 'form' ? ` of ${esc(short)}` : '';
  if (c) {
    const href = `/test-copies/${c.stored_name}`;
    const kind = c.content_type === 'application/pdf' ? 'PDF' : c.content_type.startsWith('image/') ? 'image' : 'web page';
    const preview = mode !== 'card' ? '' : c.content_type.startsWith('image/')
      ? `<a href="${esc(href)}" target="_blank" rel="noopener"><img class="tc-preview" src="${esc(href)}" alt="Saved copy of the test"></a>`
      : `<iframe class="tc-preview" src="${esc(href)}" title="Saved copy of the test" ${c.content_type.startsWith('text/html') ? 'sandbox=""' : ''} loading="lazy"></iframe>`;
    return `<div class="tc-block saved" data-tc-block="${esc(url)}" data-tc-mode="${mode}">
      <div class="tc-head small"><span><a href="${esc(href)}" target="_blank" rel="noopener">Saved copy</a><span class="muted">${where} · ${kind}, ${esc(fmtDate(c.saved_at.slice(0, 10)))}</span></span>
        <span class="tc-actions muted"><label class="linklike">Replace<input type="file" accept="application/pdf,image/*" data-tc-file hidden></label> ·
          <button type="button" class="linklike" data-tc-remove="${c.id}">Remove</button></span></div>${preview}</div>`;
  }
  return `<details class="tc-block tc-offer" data-tc-block="${esc(url)}" data-tc-mode="${mode}">
    <summary class="muted small">Keep a local copy${where} (optional)</summary>
    <div class="tc-options small"><button type="button" class="linklike" data-tc-save>Save from link</button> ·
      <label class="linklike">Upload a file<input type="file" accept="application/pdf,image/*" data-tc-file hidden></label>
      <span class="muted">· or drop a PDF or image here, or paste a screenshot</span>
      ${it.last_error ? `<div class="muted tc-why">${esc(it.last_error)}</div>` : ''}</div></details>`;
}
/* Under each test field in the order / inventory form: the optional "Keep a local copy" for the links typed there. */
function bindTestCopyFields(form) {
  ['test1', 'test2', 'test3'].map(k => form.elements[k]).filter(Boolean).forEach(el => {
    const box = document.createElement('div');
    box.className = 'tc-form wide';
    (el.closest('.field') || el).after(box);
    const draw = () => { box.innerHTML = allLinks(el.value).map(l => testCopyHtml(l.url, 'form')).join(''); };
    el.addEventListener('change', draw);
    draw();
  });
}
const readFileB64 = file => new Promise((res, rej) => {
  const r = new FileReader();
  r.onload = () => res(String(r.result).split(',')[1] || '');
  r.onerror = () => rej(new Error(`Could not read ${file.name || 'the file'}`));
  r.readAsDataURL(file);
});
/* After a saved copy changes: refresh the copies, redraw that block, and redraw the list behind the dialog. */
async function testCopyChanged(block) {
  delete state.cache.testCopies;
  await loadTestCopies();
  const url = block.dataset.tcBlock, wasOpen = block.open, tmp = document.createElement('div');
  tmp.innerHTML = testCopyHtml(url, block.dataset.tcMode);
  const next = tmp.firstElementChild;
  if (wasOpen && next.tagName === 'DETAILS') next.open = true;
  block.replaceWith(next);
  if (['orders', 'inventory'].includes(state.tab) && block.dataset.tcMode === 'card') render();
}
async function uploadTestCopy(block, file) {
  if (!file) return;
  block.classList.add('busy');
  try {
    await api('POST', 'test-copies/upload', { url: block.dataset.tcBlock, name: file.name || 'screenshot.png', data: await readFileB64(file) });
    toast('Saved copy added'); await testCopyChanged(block);
  } catch (err) { toast(err.message, true); block.classList.remove('busy'); }
}
document.addEventListener('click', async e => {
  const save = e.target.closest('[data-tc-save]'), remove = e.target.closest('[data-tc-remove]');
  if (!save && !remove) return;
  const block = e.target.closest('[data-tc-block]');
  e.preventDefault();
  (save || remove).disabled = true;
  try {
    if (save) { await api('POST', 'test-copies/save', { url: block.dataset.tcBlock }); toast('Copy saved'); }
    else { await api('DELETE', `test-copies/${remove.dataset.tcRemove}`); toast('Saved copy removed'); }
  } catch (err) { toast(err.message, true); }
  await testCopyChanged(block);
});
document.addEventListener('change', e => {
  if (!e.target.matches('[data-tc-file]')) return;
  const block = e.target.closest('[data-tc-block]'), file = e.target.files[0];
  e.target.value = '';
  uploadTestCopy(block, file);
});
document.addEventListener('dragover', e => { if (e.target.closest('[data-tc-block]')) { e.preventDefault(); e.target.closest('[data-tc-block]').classList.add('drop'); } });
document.addEventListener('dragleave', e => e.target.closest?.('[data-tc-block]')?.classList.remove('drop'));
document.addEventListener('drop', e => {
  const block = e.target.closest('[data-tc-block]');
  if (!block) return;
  e.preventDefault(); block.classList.remove('drop');
  uploadTestCopy(block, e.dataTransfer.files[0]);
});
/* A pasted screenshot goes to the "Keep a local copy" that is unfolded on the open card or form. */
document.addEventListener('paste', e => {
  const block = document.querySelector('#modal[open] details.tc-offer[open]');
  if (!block || e.target.closest('input, textarea')) return;
  const img = [...(e.clipboardData?.items || [])].find(i => i.type.startsWith('image/'));
  if (!img) return;
  e.preventDefault();
  uploadTestCopy(block, img.getAsFile());
});

async function cardCompound(cid) {
  if (!cid) return null;
  try { return (await api('GET', `compounds/${cid}/detail`)).compound; } catch { return null; }
}
/* Shows the card in the shared dialog (wider than forms); binds Close, Compound page and Edit. */
function presentCard(html, { c, editTable, id }) {
  const form = $('#modal-form'), dlg = $('#modal');
  form.innerHTML = html;
  form.onsubmit = e => e.preventDefault();
  form.querySelector('[data-form=cancel]').onclick = () => dlg.close();
  form.querySelector('[data-card-edit]').onclick = () => { dlg.classList.remove('wide'); openForm(editTable, id); };
  form.querySelector('[data-card-compound]')?.addEventListener('click', () => { dlg.close(); location.hash = `compounds/${c.id}`; });
  dlg.onclose = null;
  if (!dlg.classList.contains('wide')) {
    dlg.classList.add('wide');
    dlg.addEventListener('close', () => dlg.classList.remove('wide'), { once: true });
  }
  if (!dlg.open) showModal(dlg, form); else form._snapshot = formSnapshot(form);
  return form;
}
const cardButtons = (c, middle = '') => `${c ? `<button type="button" class="btn left" data-card-compound>Compound page</button>` : ''}
  ${middle}<button type="button" class="btn" data-form="cancel">Close</button>
  <button type="button" class="btn primary" data-card-edit>Edit</button>`;

async function openInventoryCard(id, { fromOrder = false } = {}) {
  await ensureLookups();
  const r = (state.cache.inventory || []).find(x => String(x.id) === String(id)) || await api('GET', `inventory/${id}`);
  const c = await cardCompound(r.compound_id);
  const unit = r.unit || '', onHand = r.on_hand_count || 0;
  const form = presentCard(cardHtml({
    eyebrow: 'Inventory', kindWord: 'item', c, title: r.item, strength: r.strength != null ? `${fmtNum(r.strength)} ${unit}`.trim() : '',
    sub: [r.source, r.manufacturer && r.manufacturer !== r.source ? `made by ${r.manufacturer}` : ''].filter(Boolean).join(' · '),
    chips: [['On hand', `${fmtNum(onHand)}${r.per_unit ? ` strip${onHand === 1 ? '' : 's'}` : ''}`, onHand > 0 ? 'ok' : 'out'], ['Used', r.used != null ? fmtNum(r.used) : ''], ['DOP/EXP', r.dop_exp ? fmtDate(r.dop_exp) : '']],
    testText: r.test1,
    archived: r.archived_at ? `Archived ${fmtDate(r.archived_at.slice(0, 10))}: in Settings › Inventory archive` : '',
    details: [['Order #', r.order_number], ['DOP / EXP', r.dop_exp ? fmtDate(r.dop_exp) : ''],
      ['Kits bought', r.packs != null ? `${fmtNum(r.packs)}${r.per_pack ? ` × ${fmtNum(r.per_pack)}` : ''}` : ''],
      ['Pills per strip', r.per_unit ? `${fmtNum(r.per_unit)} (${fmtNum(onHand * r.per_unit)} pills on hand)` : ''],
      ['Dose on hand', r.on_hand_amount != null ? `${fmtNum(r.on_hand_amount)} ${unit}`.trim() : ''], ['Second test', r.test2, true]],
    notes: r.notes,
    actions: cardButtons(c, `${r.order_id ? `<button type="button" class="btn" data-card-order>${fromOrder ? '← Back to order' : 'Order'}</button>` : ''}
      ${onHand > 0 ? `<button type="button" class="btn" data-inv-open title="${esc(pullTitle(r))}">Pull one</button>` : ''}
      ${r.archived_at ? '<button type="button" class="btn" data-card-archive="0" title="Put this inventory item back on the Inventory tab">Restore item</button>'
        : '<button type="button" class="btn" data-card-archive="1" title="Move this inventory item (not its order) off the Inventory tab to Settings › Inventory archive">Archive item</button>'}`),
  }), { c, editTable: 'inventory', id: r.id });
  form.querySelector('[data-card-archive]')?.addEventListener('click', async e => {
    const archived = e.target.dataset.cardArchive === '1';
    try {
      await api('POST', `inventory/${r.id}/archive`, { archived });
      $('#modal').close(); toast(archived ? 'Archived: find it in Settings › Inventory archive' : 'Restored to Inventory'); afterChange();
    } catch (err) { toast(err.message, true); }
  });
  form.querySelector('[data-card-order]')?.addEventListener('click', () => openOrderCard(r.order_id, { fromInventory: !fromOrder }));
  form.querySelector('[data-inv-open]')?.addEventListener('click', async () => {
    try { await api('POST', `inventory/${r.id}/open-vial`); toast('Pulled one'); state.cache = {}; await openInventoryCard(r.id, { fromOrder }); render(); }
    catch (err) { toast(err.message, true); }
  });
}

async function openOrderCard(id, { fromInventory = false } = {}) {
  await ensureLookups();
  const o = (state.cache.orders || []).find(x => String(x.id) === String(id)) || await api('GET', `orders/${id}`);
  const c = await cardCompound(o.compound_id);
  const inv = (state.cache.inventory || []).find(i => i.order_id === o.id);
  const total = o.price == null ? '' : fmtMoney(o.price);  // as entered (per line, or per unit if Settings says so)
  const form = presentCard(cardHtml({
    eyebrow: o.order_number ? `Order ${o.order_number}` : 'Order', kindWord: 'order', c, title: o.product, strength: o.dose_text,
    sub: [o.source, o.group_buy_source && o.group_buy_source !== o.source ? `made by ${o.group_buy_source}` : '', o.gb_name].filter(Boolean).join(' · '),
    chips: [['Ordered', o.order_date ? fmtDate(o.order_date) : ''], ['Qty', o.quantity != null ? `${fmtNum(o.quantity)}${o.pack_size ? ` × ${o.pack_size}` : ''}` : ''],
      ['Price', total], ['Status', o.received ? 'Received' : 'In transit', o.received ? 'ok' : ''], ['Inventory', o.inventoried ? 'Yes' : '', 'ok']],
    testText: o.test1,
    archived: o.archived_at ? `Archived ${fmtDate(o.archived_at.slice(0, 10))}: in Settings › Order archive` : '',
    detailsTitle: 'Order details',
    details: [['Order #', o.order_number], ['Ordered', o.order_date ? fmtDate(o.order_date) : ''], ['Source', o.source],
      ['Maker', o.group_buy_source], ['Group buy', o.gb_name],
      ['Pack × qty', o.quantity != null ? `${o.pack_size ? `${o.pack_size} × ` : ''}${fmtNum(o.quantity)}` : o.pack_size],
      ['Price', total], ['Received', o.received ? 'Yes' : 'No'], ['Inventoried', o.inventoried ? 'Yes' : 'No'],
      ['Transaction ID', o.transaction_id], ['Tracking', o.tracking, true], ['Order link', o.order_link, true],
      ['Group buy link', o.gb_link, true], ['Second test', o.test2, true], ['Third test', o.test3, true],
      ['Archived', o.archived_at ? fmtDate(o.archived_at.slice(0, 10)) : '']],
    notes: o.notes,
    // already inventoried: no Inventory item button (only Back, when this card was opened from that item)
    actions: cardButtons(c, (inv ? (fromInventory ? '<button type="button" class="btn" data-card-inv>← Back to inventory item</button>' : '')
      : '<button type="button" class="btn" data-card-toinv title="Create an inventory row from this order">→ Inventory</button>')
      + (o.archived_at
        ? '<button type="button" class="btn" data-card-archive="0" title="Put this order back on the Orders tab">Restore order</button>'
        : '<button type="button" class="btn" data-card-archive="1" title="Move this order (not its inventory item) off the Orders tab to Settings › Order archive">Archive order</button>')),
  }), { c, editTable: 'orders', id: o.id });
  form.querySelector('[data-card-archive]')?.addEventListener('click', async e => {
    const archived = e.target.dataset.cardArchive === '1';
    try {
      await api('POST', `orders/${o.id}/archive`, { archived });
      $('#modal').close(); toast(archived ? 'Archived: find it in Settings › Order archive' : 'Restored to Orders'); afterChange();
    } catch (err) { toast(err.message, true); }
  });
  form.querySelector('[data-card-inv]')?.addEventListener('click', () => openInventoryCard(inv.id, { fromOrder: !fromInventory }));
  form.querySelector('[data-card-toinv]')?.addEventListener('click', async () => {
    try {
      // stay on the Orders tab: close the card; Undo deletes the new inventory row (the order is untouched)
      const r = await api('POST', `orders/${o.id}/to-inventory`);
      $('#modal').close(); afterChange();
      toast(`Added ${o.product || 'it'} to inventory`, false, { label: 'Undo', run: async () => {
        try { await api('DELETE', `inventory/${r.inventory_id}`); toast('Undone: removed from inventory'); afterChange(); }
        catch (err) { toast(err.message, true); }
      } });
    } catch (err) { toast(err.message, true); }
  });
}
/* The compound a free-text name refers to, by name or alias (the server's norm_key: letters and digits only). */
const normKey = v => String(v || '').toLowerCase().replace(/[^a-z0-9]+/g, '');
function compoundFor(name) {
  const k = normKey(name);
  if (!k) return null;
  return (state.cache.compounds || []).find(c => normKey(c.name) === k || String(c.aliases || '').split('\n').some(a => normKey(a) === k)) || null;
}
/* A protocol's card: dose, schedule and dates, the compound's quick reference with what to draw, the test of the
   inventory item it uses (QR code), and the doses logged against it. */
async function openProtocolCard(id) {
  await Promise.all([ensureLookups(), loadRows('doses')]);
  const p = (state.cache.protocols || []).find(x => String(x.id) === String(id)) || await api('GET', `protocols/${id}`);
  const match = compoundFor(p.compound);
  const c = await cardCompound(match?.id);
  const inv = p.inventory_id ? (state.cache.inventory || []).find(i => i.id === p.inventory_id) : null;
  const unitLabel = u => u === 'iu' ? 'IU' : u === 'ml' ? 'mL' : u || '';
  const dose = p.dose_amount != null ? `${fmtNum(p.dose_amount)} ${unitLabel(p.dose_unit)}`.trim() : '';
  const route = p.route || c?.route || '';
  const draw = c && p.dose_amount != null ? doseAmountText(p.dose_amount, p.dose_unit, route, c) : '';
  const today = todayISO();
  const ended = p.end_date && p.end_date < today, upcoming = p.start_date && p.start_date > today;
  const status = !p.active ? 'Paused' : ended ? 'Ended' : upcoming ? 'Starts later' : 'Active';
  const doses = (state.cache.doses || []).filter(d => d.protocol_id === p.id);
  const recent = doses.slice(0, 6);
  const dosesHtml = `<section class="inv-doses"><h3>Doses logged${doses.length ? ` <span class="muted">(${doses.length})</span>` : ''}</h3>
    ${recent.length ? `<ul class="src-list">${recent.map(d => `<li><button type="button" data-proto-dose="${d.id}">
        <span class="src-main">${esc(fmtDateTime(d.taken_at))}</span>
        <span class="src-meta">${esc([d.amount != null ? `${fmtNum(d.amount)} ${unitLabel(d.unit)}` : '', d.site].filter(Boolean).join(' · '))}</span></button></li>`).join('')}</ul>`
      : '<p class="muted small">No doses logged against this protocol yet.</p>'}</section>`;
  const form = presentCard(cardHtml({
    eyebrow: 'Protocol', kindWord: 'protocol', c, title: p.compound, strength: dose,
    sub: [describeSchedule(p), p.time_of_day, route ? routeShort(route) : ''].filter(Boolean).join(' · '),
    chips: [['Status', status, status === 'Active' ? 'ok' : status === 'Paused' || status === 'Ended' ? 'out' : ''],
      ['Draw', draw.replace(/^≈ /, '')], ['Start', p.start_date ? fmtDate(p.start_date) : ''], ['End', p.end_date ? fmtDate(p.end_date) : ''],
      ['Logged', doses.length ? fmtNum(doses.length) : '']],
    testText: inv?.test1,
    testNote: inv ? `From ${inv.item} ${fmtNum(inv.strength)}${inv.unit || ''}${inv.source ? ` · ${inv.source}` : ''}` : '',
    noTestText: inv ? 'That inventory item has no test recorded yet.' : 'Choose the inventory item this protocol uses (Edit) to show its test here.',
    extraHtml: dosesHtml,
    details: [['To draw', draw], ['Times per day', (p.times_per_day || 1) > 1 ? fmtNum(p.times_per_day) : ''],
      ['Inventory item', inv ? `${inv.item} ${fmtNum(inv.strength)}${inv.unit || ''} · ${fmtNum(inv.on_hand_count || 0)} on hand` : '']],
    notes: p.notes,
    actions: cardButtons(c, `${inv ? '<button type="button" class="btn" data-proto-inv>Inventory item</button>' : ''}
      <button type="button" class="btn" data-proto-log>Log dose</button>`),
  }), { c, editTable: 'protocols', id: p.id });
  form.querySelector('[data-proto-inv]')?.addEventListener('click', () => openInventoryCard(inv.id));
  form.querySelector('[data-proto-log]').addEventListener('click', () => { $('#modal').classList.remove('wide'); ACTIONS['log-protocol']({ id: String(p.id) }); });
  form.querySelectorAll('[data-proto-dose]').forEach(b => b.addEventListener('click', () => { $('#modal').classList.remove('wide'); openForm('doses', +b.dataset.protoDose); }));
}
/* A source's card: what you bought from it (or it made), what of it is in inventory, and a QR code for its link. */
async function openSourceCard(id) {
  await ensureLookups();
  const s = (state.cache.sources || []).find(x => String(x.id) === String(id)) || await api('GET', `sources/${id}`);
  const settings = await api('GET', 'settings').catch(() => ({}));
  const key = String(s.name || '').toLowerCase();
  const is = v => v && v.toLowerCase() === key;
  const orders = (state.cache.orders || []).filter(o => is(o.source) || is(o.group_buy_source))
    .sort((a, b) => String(b.order_date || '').localeCompare(String(a.order_date || '')) || b.id - a.id);
  const sold = orders.filter(o => is(o.source)).length, made = orders.filter(o => is(o.group_buy_source)).length;
  const spend = orders.filter(o => is(o.source) && o.price != null)
    .reduce((t, o) => t + o.price * (settings.price_is_per_unit ? (o.quantity || 1) : 1), 0);
  const items = (state.cache.inventory || []).filter(i => is(i.source) || is(i.manufacturer))
    .sort((a, b) => (b.on_hand_count || 0) - (a.on_hand_count || 0) || String(a.item).localeCompare(String(b.item)));
  const inStock = items.filter(i => (i.on_hand_count || 0) > 0).length;
  const links = allLinks(s.link);
  const link = links[0];
  const qr = link ? qrSvg(link.url, `QR code for ${link.shown}`) : '';
  const linkLabel = l => { try { return new URL(l.url).hostname.replace(/^www\./, ''); } catch { return l.shown; } };
  const shown = orders.slice(0, 8);
  const body = `<div class="inv-body">
    <section>
      <h3>Orders</h3>
      ${shown.length ? `<ul class="src-list">${shown.map(o => `<li><button type="button" data-src-order="${o.id}">
          <span class="src-main">${esc(o.product || '(no product)')} <span class="muted">${esc(o.dose_text || '')}</span></span>
          <span class="src-meta">${esc([o.order_date ? fmtDate(o.order_date) : '', o.price != null ? fmtMoney(o.price) : '', is(o.group_buy_source) && !is(o.source) ? 'as maker' : ''].filter(Boolean).join(' · '))}</span>
        </button></li>`).join('')}</ul>
        ${orders.length > shown.length ? `<button type="button" class="btn sm" data-src-all>All ${orders.length} on the Orders tab</button>` : ''}`
        : '<p class="muted small">No orders name this source.</p>'}
      <h3 style="margin-top:14px">In inventory</h3>
      ${items.length ? `<div class="src-items">${items.map(i => `<button type="button" class="inv-pill ${(i.on_hand_count || 0) > 0 ? '' : 'out'}" data-src-inv="${i.id}"
          title="${esc(`${i.item} ${fmtNum(i.strength)}${i.unit || ''}: ${fmtNum(i.on_hand_count || 0)} on hand`)}">${esc(i.item)} ${esc(`${fmtNum(i.strength)}${i.unit || ''}`)}
          <b>${esc(fmtNum(i.on_hand_count || 0))}</b></button>`).join('')}</div>` : '<p class="muted small">Nothing from this source in inventory.</p>'}
    </section>
    <section class="inv-test">
      <h3>${links.length > 1 ? 'Links' : 'Link'}</h3>
      ${!link ? `<p class="muted small">${s.link ? esc(s.link) : 'No link recorded. Add the website, Telegram or Discord with Edit.'}</p>`
        : `${links.length > 1 ? `<div class="seg src-links" role="group" aria-label="QR code for">${links.map((l, i) =>
              `<button type="button" data-src-link="${i}" aria-pressed="${String(i === 0)}">${esc(linkLabel(l))}</button>`).join('')}</div>` : ''}
          ${qr ? `<a class="inv-qr" data-src-qr href="${esc(link.url)}" target="_blank" rel="noopener noreferrer" title="Open the link">${qr}</a>
            <p class="muted small" style="text-align:center;margin:6px 0 0">Scan with your phone to open it</p>` : ''}
          <a class="inv-link small" data-src-href href="${esc(link.url)}" target="_blank" rel="noopener noreferrer">${esc(link.shown)}</a>`}
    </section></div>`;
  const form = presentCard(cardHtml({
    eyebrow: 'Source', title: s.name, sub: s.description || 'No description',
    chips: [['Orders', sold ? fmtNum(sold) : ''], ['Made', made ? fmtNum(made) : ''], ['Spent', spend ? fmtMoney(spend) : ''],
      ['Last order', orders[0]?.order_date ? fmtDate(orders[0].order_date) : ''], ['In stock', items.length ? `${inStock} of ${items.length}` : '', inStock ? 'ok' : '']],
    artHtml: s.icon ? `<div class="inv-art src-icon-art">${iconHtml(s.icon)}</div>` : '',
    bodyHtml: body, notes: s.notes,
    actions: cardButtons(null),
  }), { c: null, editTable: 'sources', id: s.id });
  form.querySelectorAll('[data-src-link]').forEach(b => b.addEventListener('click', () => {  // QR code for another of its links
    const l = links[+b.dataset.srcLink];
    form.querySelector('[data-src-qr]').innerHTML = qrSvg(l.url, `QR code for ${l.shown}`);
    form.querySelector('[data-src-qr]').href = l.url;
    const a = form.querySelector('[data-src-href]'); a.href = l.url; a.textContent = l.shown;
    form.querySelectorAll('[data-src-link]').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
  }));
  form.querySelectorAll('[data-src-order]').forEach(b => b.addEventListener('click', () => openOrderCard(b.dataset.srcOrder)));
  form.querySelectorAll('[data-src-inv]').forEach(b => b.addEventListener('click', () => openInventoryCard(b.dataset.srcInv)));
  form.querySelector('[data-src-all]')?.addEventListener('click', () => {
    tstate('orders').q = s.name; $('#modal').close(); location.hash = 'orders';
  });
}
/* links in free text (a second test, say) become clickable; everything else stays escaped */
const linkify = v => esc(v).replace(/https?:\/\/(?:(?!https?:\/\/)[^\s<>"'])+/gi, u => `<a href="${u}" target="_blank" rel="noopener noreferrer">${u}</a>` + ' ');

/* ======================================================================= actions */
const ACTIONS = {
  add: d => openForm(d.table, null),
  edit: d => openForm(d.table, d.id),
  site: d => openForm('doses', null, { site: d.site, route: 'subq' }),
  'log-protocol': async d => {
    const p = (await loadRows('protocols')).find(r => String(r.id) === d.id);
    if (!p) return;
    openForm('doses', null, { compound: p.compound, amount: p.dose_amount, unit: p.dose_unit || 'mg', protocol_id: p.id, inventory_id: p.inventory_id, route: p.route || '' });
  },
  'view-compound': d => { location.hash = `compounds/${d.id}`; },
  'merge-compound': d => openMerge(d.id),
  'inv-card': d => openInventoryCard(d.id),
  'order-card': d => openOrderCard(d.id),
  'source-card': d => openSourceCard(d.id),
  'buy-orders': d => openBuyOrders(d.id),
  'buy-image': d => {
    const r = (state.cache.future_buys || []).find(x => String(x.id) === d.id);
    const pics = parseImages(r?.images).filter(im => im.kind !== 'pill');
    if (pics.length) openImageViewer(pics, 0, r.item);
  },
  'protocol-card': d => openProtocolCard(d.id),
  'recon-save': d => saveRecon(d.which),
  'recon-load': d => openReconPicker(d.which),
  'preview-att': (d, el) => togglePreview(d.id, el),
  'add-protocol': d => openForm('protocols', null, { compound: d.name }),
  'add-experience': d => openForm('experiences', null, { compound_id: d.id }),
  'my-experience': d => openForm('experiences', null, myExperiencePreset(d.id)),
  'exp-protocol': async d => {
    if (!confirm('Make an active protocol from this experience, starting today? You can edit it next.')) return;
    try { const r = await api('POST', `experiences/${d.id}/protocol`); state.cache = {}; toast('Protocol created'); await openForm('protocols', r.protocol_id); }
    catch (err) { toast(err.message, true); }
  },
  toc: d => document.getElementById(`sec-${d.sec}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }),
  cite: d => {
    const ref = document.getElementById(`ref-${d.n}`);
    if (!ref) return toast(`There is no reference ${d.n} in References`, true);
    ref.scrollIntoView({ behavior: 'smooth', block: 'center' });
    ref.classList.remove('flash'); void ref.offsetWidth; ref.classList.add('flash');
  },
  'chart-protocol': d => {
    const c = state.detailCompound, r = c?.chart?.[+d.i];
    if (!r) return;
    openForm('protocols', null, { compound: c.name, dose_amount: r.dose, dose_unit: r.unit || 'mcg', route: r.route || c.shownRoute || c.route || '',
      notes: `From the dosage chart: ${[r.weeks, r.frequency, evidenceLabel(r.evidence), r.notes].filter(Boolean).join(' · ')}` });
  },
  'cat-filter': d => {  // the Compounds list, showing one research category
    Object.assign(tstate('compounds'), { cat: d.cat, filter: 'all', q: '' });
    location.hash = 'compounds';
  },
  'rotate-route': () => {
    if (!state.detailData) return;
    state.detailRoute = (state.detailRoute || 0) + 1;
    state.detailRotated = true;
    const y = scrollY;
    renderCompoundDetail($('#view'), state.detailData);
    scrollTo(0, y);
    $('#view .route-rotate')?.focus();
  },
  'chart-route': (d, btn) => {
    const sec = btn.closest('section');
    sec.querySelectorAll('[data-action="chart-route"]').forEach(b => b.setAttribute('aria-pressed', String(b === btn)));
    sec.querySelectorAll('.chart-view tbody tr').forEach(tr => { tr.hidden = d.route !== '' && tr.dataset.route !== d.route; });
  },
  'to-inventory': async d => { await api('POST', `orders/${d.id}/to-inventory`); toast('Added to inventory'); afterChange(); },
  'open-vial': async d => { await api('POST', `inventory/${d.id}/open-vial`); toast('Pulled one'); afterChange(); },
  'more-toggle': (d, btn) => {
    const open = btn.getAttribute('aria-expanded') !== 'true';
    btn.previousElementSibling.querySelectorAll('[data-more-item]').forEach(li => { li.hidden = !open; });
    btn.setAttribute('aria-expanded', String(open));
    btn.textContent = open ? 'Show fewer' : `Show ${d.more} more`;
  },
  'toggle-group': d => {
    const ts = tstate(d.table);
    ts.open ||= {};
    ts.open[d.group] = !ts.open[d.group];
    refreshTable(d.table, true);
  },
};

function onSeg(name, value, btn) {
  btn.parentElement.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b === btn)));
  if (name === 'site-window') {
    state.siteWindow = value; store.set('siteWindow', value);
    $('#bodymap').innerHTML = bodyMapHtml(siteCounts(state.cache.doses || [], value));
  } else if (name === 'levels-hours') {
    state.levelsHours = +value; store.set('levelsHours', +value); loadLevels();
  } else if (name.startsWith('filter:')) {
    const table = name.slice(7); tstate(table).filter = value; refreshTable(table);
  } else if (name.startsWith('cat:')) {
    const table = name.slice(4); tstate(table).cat = value; refreshTable(table);
  } else if (name.startsWith('calc:')) {
    calcSet(name.slice(5), value);
  } else if (name.startsWith('calc3:')) {
    calcUpdate('calc3', name.slice(6), value);
  } else if (name.startsWith('calc2:')) {
    calc2Set(name.slice(6), value);
  } else if (name.startsWith('conv:')) {
    convSet(name.slice(5), value);
  }
}

document.addEventListener('click', async e => {
  const segBtn = e.target.closest('[data-seg]');
  if (segBtn) return onSeg(segBtn.dataset.seg, segBtn.dataset.value, segBtn);
  const th = e.target.closest('th[data-sort]');
  if (th) {
    const ts = tstate(th.dataset.table), k = th.dataset.sort;
    ts.sort = ts.sort?.k === k ? (ts.sort.dir > 0 ? { k, dir: -1 } : null) : { k, dir: 1 };
    return refreshTable(th.dataset.table);
  }
  const link = e.target.closest('a[href]');
  if (link && !link.dataset.action) return; // let ordinary links work, even inside clickable rows
  const el = e.target.closest('[data-action]');
  if (!el) return;
  e.preventDefault();
  try { await ACTIONS[el.dataset.action]?.(el.dataset, el); } catch (err) { toast(err.message, true); }
});
document.addEventListener('keydown', e => {
  if ((e.key === 'Enter' || e.key === ' ') && e.target.matches?.('circle.site, .buy-card')) { e.preventDefault(); e.target.dispatchEvent(new MouseEvent('click', { bubbles: true })); }
});
const IMPORTABLE = ['orders', 'inventory', 'sources'];
document.addEventListener('change', async e => {
  const kind = e.target.dataset?.import;
  if (!kind) return;
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  try {
    const r = await api('POST', 'import', { kind, text: await file.text() });
    const parts = [`${r.imported} added`];
    if (r.updated) parts.push(`${r.updated} filled in`);
    if (r.new_compounds?.length) parts.push(`${r.new_compounds.length} new compound${r.new_compounds.length === 1 ? '' : 's'}`);
    if (r.skipped_duplicates) parts.push(`${r.skipped_duplicates} already present`);
    if (r.skipped_no_name_lines?.length) parts.push(`skipped lines ${r.skipped_no_name_lines.join(', ')}`);
    if (r.warnings?.length) parts.push(r.warnings.join('; '));
    toast(parts.join(' · '), Boolean(r.warnings?.length));
    afterChange();
  } catch (err) { toast(err.message, true); }
});
document.addEventListener('input', e => {
  const t = e.target.dataset?.search;
  if (t) { tstate(t).q = e.target.value; refreshTable(t); }
});

/* ======================================================================= calculator */
/* Two calculators share the inputs and the results panel:
   Draw Calculator (calc):         vial + water + dose          -> units to draw
   Recon Liquid Calculator (calc2): vial + dose + units to draw  -> water to add
   U-100 insulin syringe throughout: 100 units = 1 mL. Base amounts are mcg (or IU for IU vials). */
const FREQS = [['daily', 'Daily', 1], ['twice', 'Twice daily', 2], ['eod', 'Every other day', 0.5], ['5x', '5× a week', 5 / 7], ['weekly', 'Weekly', 1 / 7]];
const perDayOf = f => (FREQS.find(x => x[0] === f) || FREQS[0])[2];
const VIAL_PRESETS = { mg: [2, 5, 10, 15, 20, 30], iu: [10, 15, 36, 5000, 10000] };
const DOSE_PRESETS = { mg: [[100, 'mcg'], [250, 'mcg'], [500, 'mcg'], [1, 'mg'], [2, 'mg'], [2.5, 'mg'], [5, 'mg'], [10, 'mg']],
  iu: [[1, 'iu'], [2, 'iu'], [3, 'iu'], [4, 'iu'], [5, 'iu'], [250, 'iu'], [500, 'iu'], [1000, 'iu']] };
const calc = Object.assign({ vial: 10, vialUnit: 'mg', water: 2, dose: 250, doseUnit: 'mcg', freq: 'daily', syringe: 100 }, store.get('calc', {}));
const calc2 = Object.assign({ vial: 10, vialUnit: 'mg', dose: 250, doseUnit: 'mcg', draw: 10, freq: 'daily', syringe: 100 }, store.get('calc2', {}));
/* Nasal Spray Calculator (calc3): amount in the bottle, liquid volume, spray volume and dose -> sprays per dose. */
const calc3 = Object.assign({ vial: 5, vialUnit: 'mg', volume: 5, spray: SPRAY_ML, dose: 250, doseUnit: 'mcg', perDay: 2, prime: 5 }, store.get('calc3', {}));
const CALCS = { calc: { st: calc, render: () => renderCalc() }, calc2: { st: calc2, render: () => renderCalc2() },
  calc3: { st: calc3, render: () => renderCalc3() } };
function calcUpdate(which, k, v) {
  const { st, render } = CALCS[which];
  if (k === 'dosePreset') { const [n, u] = v.split('|'); st.dose = parseFloat(n); st.doseUnit = u; }
  else if (k === 'nasalPreset') {  // one of your nasal compounds: its standard vial and water
    const c = (state.cache.compounds || []).find(x => String(x.id) === String(v));
    if (c) { st.vial = c.std_vial_amount; st.vialUnit = c.std_vial_unit === 'iu' ? 'iu' : 'mg'; if (c.std_water_ml) st.volume = c.std_water_ml; st.preset = c.id; }
    if (c && st.vialUnit === 'iu') st.doseUnit = 'iu'; else if (st.doseUnit === 'iu') st.doseUnit = 'mcg';
  }
  else st[k] = ['vialUnit', 'doseUnit', 'freq'].includes(k) ? v : parseFloat(v);
  if (k === 'vialUnit') st.doseUnit = v === 'iu' ? 'iu' : (st.doseUnit === 'iu' ? 'mcg' : st.doseUnit);
  if (which === 'calc3' && ['vial', 'vialUnit', 'volume'].includes(k)) delete st.preset;
  store.set(which, st);
  render();
}
const calcSet = (k, v) => calcUpdate('calc', k, v);
const calc2Set = (k, v) => calcUpdate('calc2', k, v);
/* − / + buttons: the step suits the unit (50 mcg, 0.25 mg, 0.5 IU or 50 IU, 1 syringe unit). */
function stepSize(st, k) {
  if (k === 'draw' || k === 'perDay' || k === 'prime') return 1;
  if (k === 'water' || k === 'volume') return 0.5;
  if (k === 'spray') return 0.01;
  if (k === 'vial') return st.vialUnit === 'iu' && st.vial >= 100 ? 1000 : 1;
  return st.doseUnit === 'mcg' ? 50 : st.doseUnit === 'mg' ? 0.25 : (st.dose >= 100 ? 50 : 0.5);
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-calc-step]');
  if (!b) return;
  const [which, k] = b.dataset.calcStep.split(':'), st = CALCS[which].st;
  const next = Math.max(0, Math.round(((st[k] || 0) + Number(b.dataset.dir) * stepSize(st, k)) * 1000) / 1000);
  calcUpdate(which, k, next);
});

function calcBase(st) {  // vial and dose in mcg (or IU)
  const isIU = st.vialUnit === 'iu';
  return { isIU, base: isIU ? 'IU' : 'mcg', vial: isIU ? st.vial : st.vial * 1000,
    dose: isIU ? st.dose : (st.doseUnit === 'mg' ? st.dose * 1000 : st.dose) };
}
const amt = (v, base) => base === 'IU' ? `${fmtNum(v)} IU` : v >= 1000 ? `${fmtNum(v / 1000)} mg` : `${fmtNum(v)} mcg`;
function lastsText(days) {
  if (!isFinite(days) || days <= 0) return '';
  return days < 14 ? `about ${fmtNum(Math.round(days))} day${Math.round(days) === 1 ? '' : 's'}` : `about ${fmtNum(Math.round(days / 7))} weeks`;
}

/* --- shared pieces */
function calcChoice(which, st, key, opts, cls = '') {
  return `<div class="choice ${cls}">${opts.map(([v, l]) =>
    `<button type="button" data-seg="${which}:${key}" data-value="${esc(v)}" aria-pressed="${String(String(st[key]) === String(v))}">${esc(l)}</button>`).join('')}</div>`;
}
const stepHead = (n, title, help) => `<div class="step-head"><span class="num">${n}</span><div><h3>${esc(title)}</h3>${help ? `<p>${esc(help)}</p>` : ''}</div></div>`;
const stepper = (which, key, value, label, unitHtml = '') => `<div class="stepper">
  <button type="button" class="round" data-calc-step="${which}:${key}" data-dir="-1" aria-label="Less">−</button>
  <input type="number" step="any" min="0" data-${which}="${key}" value="${esc(value)}" aria-label="${esc(label)}">
  ${unitHtml}
  <button type="button" class="round" data-calc-step="${which}:${key}" data-dir="1" aria-label="More">+</button></div>`;
function vialStep(which, st, n) {
  const presets = VIAL_PRESETS[st.vialUnit === 'iu' ? 'iu' : 'mg'];
  return `<div class="step">${stepHead(n, 'Your vial', 'The amount printed on the vial label.')}
    <div class="inline">${stepper(which, 'vial', st.vial, 'Vial amount')}${calcChoice(which, st, 'vialUnit', [['mg', 'mg'], ['iu', 'IU']])}</div>
    ${calcChoice(which, st, 'vial', presets.map(v => [v, `${fmtNum(v)} ${st.vialUnit === 'iu' ? 'IU' : 'mg'}`]), 'presets')}</div>`;
}
function doseStep(which, st, n) {
  const isIU = st.vialUnit === 'iu';
  const b = calcBase(st);
  const cur = `${st.dose}|${st.doseUnit}`;
  return `<div class="step">${stepHead(n, 'Amount per draw', 'Tap a common amount, or type any amount.')}
    <div class="inline">${stepper(which, 'dose', st.dose, 'Dose')}
      ${isIU ? calcChoice(which, st, 'doseUnit', [['iu', 'IU']]) : calcChoice(which, st, 'doseUnit', [['mcg', 'mcg'], ['mg', 'mg']])}</div>
    <div class="choice presets grid4">${DOSE_PRESETS[isIU ? 'iu' : 'mg'].map(([v, u]) =>
      `<button type="button" data-seg="${which}:dosePreset" data-value="${v}|${u}" aria-pressed="${String(cur === `${v}|${u}`)}">${esc(fmtNum(v))} ${u === 'iu' ? 'IU' : u}</button>`).join('')}</div>
    ${!isIU && b.dose > 0 ? `<p class="equiv">= ${esc(st.doseUnit === 'mg' ? `${fmtNum(b.dose)} mcg` : `${fmtNum(b.dose / 1000)} mg`)}</p>` : ''}</div>`;
}
const freqStep = (which, st, n) => `<div class="step">${stepHead(n, 'How often?', 'Used for how long the vial lasts.')}
  ${calcChoice(which, st, 'freq', FREQS.map(([v, l]) => [v, l]))}</div>`;

/* Syringe drawn white-on-dark for the results panel: needle, barrel with U-100 ticks, liquid, stopper, plunger. */
function syringeSvg(units, cap) {
  const x0 = 70, W = 270, fill = Math.min(1, Math.max(0, units / cap)) * W, xs = x0 + fill;
  let ticks = '';
  for (let i = 0; i <= 10; i++) {
    const x = x0 + i * W / 10, major = i % 5 === 0;
    ticks += `<line x1="${x}" x2="${x}" y1="${major ? 54 : 60}" y2="68" stroke="rgba(255,255,255,.6)" stroke-width="1"/>`;
    if (major) ticks += `<text x="${x}" y="86" font-size="11" fill="rgba(255,255,255,.75)" text-anchor="${i === 10 ? 'end' : i === 0 ? 'start' : 'middle'}">${i === 10 ? `${cap} units` : Math.round(cap * i / 10)}</text>`;
  }
  const lx = Math.min(330, Math.max(84, xs));
  const label = units > 0 ? `<text x="${lx}" y="16" font-size="13" font-weight="600" fill="var(--calc-fill)" text-anchor="middle">${esc(units > cap ? `over ${cap}` : fmtNum(units))} unit${units === 1 ? '' : 's'}</text>
    <line x1="${xs}" x2="${xs}" y1="21" y2="31" stroke="var(--calc-fill)" stroke-dasharray="2 2"/>` : '';
  return `<svg class="syringe" viewBox="0 0 400 92" role="img" aria-label="Syringe filled to ${esc(fmtNum(units))} units of ${cap}">
    ${label}
    <line x1="10" y1="50" x2="56" y2="50" stroke="rgba(255,255,255,.75)" stroke-width="2"/>
    <rect x="56" y="43" width="14" height="14" rx="2" fill="rgba(255,255,255,.35)"/>
    <rect x="70" y="32" width="270" height="36" rx="5" fill="rgba(255,255,255,.07)"/>
    ${fill > 0 ? `<rect x="71" y="33" width="${(fill - 1).toFixed(1)}" height="34" rx="4" fill="var(--calc-fill)" fill-opacity=".9"/>` : ''}
    <rect x="${Math.min(xs, 333).toFixed(1)}" y="33" width="7" height="34" fill="#e2e8f0"/>
    <rect x="${(Math.min(xs, 333) + 7).toFixed(1)}" y="47" width="${(368 - Math.min(xs, 333) - 7).toFixed(1)}" height="6" fill="rgba(255,255,255,.8)"/>
    <rect x="70" y="32" width="270" height="36" rx="5" fill="none" stroke="rgba(255,255,255,.6)" stroke-width="1.5"/>
    <rect x="340" y="24" width="4" height="52" rx="1" fill="rgba(255,255,255,.6)"/>
    <rect x="368" y="30" width="7" height="40" rx="2" fill="#f1f5f9"/>
    ${ticks}</svg>`;
}
const tile = (label, big, unit, sub) => `<div class="tile"><div class="t-label">${esc(label)}</div>
  <div class="t-big">${esc(big)}${unit ? ` <span>${esc(unit)}</span>` : ''}</div>${sub ? `<div class="t-sub">${esc(sub)}</div>` : ''}</div>`;
const syringeChoice = (which, st) => `<div class="syr-choice"><span>Syringe</span>${calcChoice(which, st, 'syringe', [[30, '0.3 mL'], [50, '0.5 mL'], [100, '1 mL']])}</div>`;
const panelFoot = '<p class="foot">Arithmetic only. Double-check against your own sources before use.</p>';

/* --- Draw Calculator */
function renderCalc() {
  const box = $('#calc');
  if (!box) return;
  const b = calcBase(calc);
  const ok = b.vial > 0 && calc.water > 0 && b.dose > 0;
  const conc = ok ? b.vial / calc.water : 0;           // per mL
  const ml = ok ? b.dose / conc : 0;
  const units = ml * 100;
  const perVial = ok ? b.vial / b.dose : 0;
  const cap = calc.syringe;
  box.innerHTML = `<div class="calc-grid">
    <div class="card calc-inputs">
      ${vialStep('calc', calc, 1)}
      <div class="step">${stepHead(2, 'Bacteriostatic water', 'How much you added, or will add, to the vial.')}
        <div class="inline">${stepper('calc', 'water', calc.water, 'Water in mL', '<span class="unit">mL</span>')}</div>
        ${calcChoice('calc', calc, 'water', [[1, '1 mL'], [2, '2 mL'], [3, '3 mL'], [5, '5 mL'], [10, '10 mL']], 'presets')}</div>
      ${doseStep('calc', calc, 3)}
      ${freqStep('calc', calc, 4)}
    </div>
    <div class="rpanel">
      ${ok ? `<div class="r-eyebrow">Draw syringe to</div>
        <div class="r-big">${esc(fmtNum(units))}<span>unit${units === 1 ? '' : 's'}</span></div>
        <div class="r-sub">${esc(fmtNum(ml))} mL on a ${cap === 100 ? '1' : fmtNum(cap / 100)} mL (${cap}-unit) syringe</div>
        ${units > cap ? `<p class="r-warn">More than one ${cap}-unit syringe: split the dose, use a bigger syringe or add more water.</p>` : ''}
        ${syringeSvg(units, cap)}
        ${syringeChoice('calc', calc)}
        <div class="tiles">
          ${tile('Per draw', amt(b.dose, b.base).split(' ')[0], amt(b.dose, b.base).split(' ')[1], b.isIU ? '' : `= ${b.dose >= 1000 ? `${fmtNum(b.dose)} mcg` : `${fmtNum(b.dose / 1000)} mg`}`)}
          ${tile('Vial holds', fmtNum(Math.floor(perVial * 100) / 100), 'draws', lastsText(perVial / perDayOf(calc.freq)))}
          ${tile('Concentration', fmtNum(b.isIU ? conc : conc / 1000), b.isIU ? 'IU/mL' : 'mg/mL', `${fmtNum(conc / 100)} ${b.base} per unit`)}
        </div>
        <p class="r-note">Add ${esc(fmtNum(calc.water))} mL water to the vial.</p>`
      : '<div class="r-empty">Enter the vial amount, water and dose.</div>'}
      ${panelFoot}
    </div></div>`;
}
document.addEventListener('change', e => { const k = e.target.dataset?.calc; if (k) calcSet(k, e.target.value); });

/* --- Recon Liquid Calculator (water for a set draw)
   draw units / 100 = mL per dose, so concentration = dose / (draw / 100) and water = vial / concentration
   = vial × draw / (100 × dose). */
function renderCalc2() {
  const box = $('#calc2');
  if (!box) return;
  const b = calcBase(calc2);
  const draw = calc2.draw;
  const ok = b.vial > 0 && b.dose > 0 && draw > 0;
  const water = ok ? b.vial * draw / (100 * b.dose) : 0;
  const conc = ok ? b.vial / water : 0;
  const perVial = ok ? b.vial / b.dose : 0;
  // Water is easiest to measure to 0.1 mL; show what that rounding does to the draw.
  const rounded = Math.round(water * 10) / 10;
  const roundedDraw = rounded > 0 ? b.dose / (b.vial / rounded) * 100 : 0;
  const showRounded = ok && rounded > 0 && Math.abs(rounded - water) > 0.005;
  const cap = calc2.syringe;
  const warn = !ok ? '' : draw > cap ? `More than one ${cap}-unit syringe per dose: choose a smaller draw or a bigger syringe.`
    : water < 0.5 ? 'Under 0.5 mL of water is hard to measure and to dissolve the powder evenly: choose a smaller draw.'
    : water > 10 ? 'More water than most vials hold: choose a larger draw.' : '';
  const note = ok && !warn && water > 3 ? 'Check your vial holds this much: many hold about 3 mL, some 5–10 mL.' : '';
  box.innerHTML = `<div class="calc-grid">
    <div class="card calc-inputs">
      ${vialStep('calc2', calc2, 1)}
      ${doseStep('calc2', calc2, 2)}
      <div class="step">${stepHead(3, 'Units to draw', 'How far you want to pull the plunger for each dose.')}
        <div class="inline">${stepper('calc2', 'draw', draw, 'Units to draw', '<span class="unit">units</span>')}</div>
        ${calcChoice('calc2', calc2, 'draw', [[5, '5'], [10, '10'], [20, '20'], [25, '25'], [50, '50'], [100, '100']], 'presets')}</div>
      ${freqStep('calc2', calc2, 4)}
    </div>
    <div class="rpanel">
      ${ok ? `<div class="r-eyebrow">Add bacteriostatic water</div>
        <div class="r-big">${esc(fmtNum(water))}<span>mL</span></div>
        <div class="r-sub">then draw ${esc(fmtNum(draw))} unit${draw === 1 ? '' : 's'} (${esc(fmtNum(draw / 100))} mL) for each ${esc(amt(b.dose, b.base))} dose</div>
        ${warn ? `<p class="r-warn">${esc(warn)}</p>` : ''}
        ${syringeSvg(draw, cap)}
        ${syringeChoice('calc2', calc2)}
        <div class="tiles">
          ${showRounded ? tile('Easier to measure', fmtNum(rounded), 'mL', `then draw ${fmtNum(roundedDraw)} units`)
            : tile('Per draw', amt(b.dose, b.base).split(' ')[0], amt(b.dose, b.base).split(' ')[1], `${fmtNum(draw)} units`)}
          ${tile('Vial holds', fmtNum(Math.floor(perVial * 100) / 100), 'draws', lastsText(perVial / perDayOf(calc2.freq)))}
          ${tile('Concentration', fmtNum(b.isIU ? conc : conc / 1000), b.isIU ? 'IU/mL' : 'mg/mL', `${fmtNum(conc / 100)} ${b.base} per unit`)}
        </div>
        ${note ? `<p class="r-note">${esc(note)}</p>` : ''}`
      : '<div class="r-empty">Enter the vial amount, dose and units to draw.</div>'}
      ${panelFoot}
    </div></div>`;
}
document.addEventListener('change', e => { const k = e.target.dataset?.calc2; if (k) calc2Set(k, e.target.value); });

/* --- Nasal Spray Calculator
   concentration = amount / volume; per spray = concentration × spray volume; sprays per dose = dose / per spray.
   Priming sprays come off the bottle before the first dose. */
const nasalCompounds = () => (state.cache.compounds || []).filter(c => c.std_vial_amount > 0 &&
  (c.route === 'nasal' || String(c.other_routes || '').split(',').includes('nasal')));
function renderCalc3() {
  const box = $('#calc3');
  if (!box) return;
  const st = calc3, b = calcBase(st);
  const ok = b.vial > 0 && st.volume > 0 && st.spray > 0 && b.dose > 0;
  const conc = ok ? b.vial / st.volume : 0;              // per mL
  const perSpray = conc * st.spray;
  const sprays = ok ? b.dose / perSpray : 0;
  const whole = Math.max(1, Math.round(sprays));
  const isWhole = Math.abs(sprays - Math.round(sprays)) < 0.02;
  const wholeDose = whole * perSpray;
  const exactVolume = ok ? b.vial * st.spray * whole / b.dose : 0;  // liquid that makes `whole` sprays exact
  const bottleSprays = ok ? Math.floor(st.volume / st.spray + 1e-9) : 0;
  const usable = Math.max(0, bottleSprays - (st.prime || 0));
  const perDose = isWhole ? Math.round(sprays) : whole;
  const doses = perDose > 0 ? Math.floor(usable / perDose) : 0;
  const days = st.perDay > 0 ? doses / st.perDay : 0;
  const presets = nasalCompounds();
  const field = (label, html, help = '') => `<div class="n-field"><div class="n-label">${esc(label)}</div>${html}${help ? `<div class="n-help">${esc(help)}</div>` : ''}</div>`;
  const pips = Math.min(12, Math.ceil(sprays));
  const pipHtml = ok ? Array.from({ length: pips }, (_, i) => {
    const fill = Math.min(1, sprays - i);
    return `<span class="pip" style="--fill:${Math.max(0, fill) * 100}%" title="Spray ${i + 1}"></span>`;
  }).join('') + (Math.ceil(sprays) > 12 ? `<span class="pip-more">+${Math.ceil(sprays) - 12}</span>` : '') : '';
  box.innerHTML = `<div class="nasal">
    <div class="n-card">
      <div class="n-eyebrow">Intranasal</div><div class="n-title">Nasal spray dosing</div>
      <div class="n-sub">Sprays per dose, concentration and how long a bottle lasts.</div>
      ${presets.length ? `<div class="n-label" style="margin-top:14px">Your nasal compounds</div>
        <div class="n-presets">${presets.map(c => `<button type="button" data-seg="calc3:nasalPreset" data-value="${c.id}" aria-pressed="${String(st.preset === c.id)}"
          title="${esc(`${fmtNum(c.std_vial_amount)} ${c.std_vial_unit === 'iu' ? 'IU' : 'mg'}${c.std_water_ml ? ` in ${fmtNum(c.std_water_ml)} mL` : ''} (its standard vial)`)}">${esc(c.name)}</button>`).join('')}</div>` : ''}
      <div class="n-grid">
        ${field('Peptide amount', `<div class="n-input">${stepper('calc3', 'vial', st.vial, 'Peptide amount')}${calcChoice('calc3', st, 'vialUnit', [['mg', 'mg'], ['iu', 'IU']], 'n-seg')}</div>`)}
        ${field('Liquid volume', `<div class="n-input">${stepper('calc3', 'volume', st.volume, 'Liquid volume in mL', '<span class="unit">mL</span>')}</div>`, 'Bacteriostatic water or saline in the bottle.')}
        ${field('Spray volume per actuation', `<div class="n-input">${stepper('calc3', 'spray', st.spray, 'Spray volume in mL', '<span class="unit">mL</span>')}</div>
          ${calcChoice('calc3', st, 'spray', [[0.05, '0.05'], [0.1, '0.1'], [0.13, '0.13'], [0.14, '0.14']], 'n-chips')}`, 'Most pumps deliver about 0.1 mL; check the bottle.')}
        ${field('Target dose per administration', `<div class="n-input">${stepper('calc3', 'dose', st.dose, 'Target dose')}${b.isIU ? calcChoice('calc3', st, 'doseUnit', [['iu', 'IU']], 'n-seg') : calcChoice('calc3', st, 'doseUnit', [['mcg', 'mcg'], ['mg', 'mg']], 'n-seg')}</div>`)}
        ${field('Times per day', `<div class="n-input">${stepper('calc3', 'perDay', st.perDay, 'Times per day')}</div>`, 'For how long the bottle lasts.')}
        ${field('Priming sprays', `<div class="n-input">${stepper('calc3', 'prime', st.prime, 'Priming sprays')}</div>`, 'Pumps wasted before a fine mist; usually 3–5.')}
      </div>
    </div>
    <div class="n-card n-results">
      ${ok ? `<div class="n-hero"><div class="n-label">Sprays per dose</div>
          <div class="n-big">${esc(fmtNum(Math.round(sprays * 100) / 100))}</div>
          <div class="n-sub">spray${sprays === 1 ? '' : 's'} to reach ${esc(amt(b.dose, b.base))}</div>
          <div class="pips" aria-hidden="true">${pipHtml}</div></div>
        ${!isWhole ? `<div class="n-tip"><strong>Not a whole number.</strong> ${whole} spray${whole === 1 ? '' : 's'} gives ${esc(amt(wholeDose, b.base))}.
          For exactly ${esc(amt(b.dose, b.base))} in ${whole} spray${whole === 1 ? '' : 's'}, use ${esc(fmtNum(Math.round(exactVolume * 100) / 100))} mL of liquid instead.</div>` : ''}
        <div class="n-tiles">
          <div class="n-tile"><div class="n-label">Concentration</div><div class="n-val">${esc(b.isIU ? `${fmtNum(conc)} IU/mL` : conc >= 1000 ? `${fmtNum(conc / 1000)} mg/mL` : `${fmtNum(conc)} mcg/mL`)}</div></div>
          <div class="n-tile"><div class="n-label">Dose per spray</div><div class="n-val">${esc(amt(perSpray, b.base))}</div></div>
          <div class="n-tile"><div class="n-label">Sprays per bottle</div><div class="n-val">${esc(fmtNum(usable))}</div>
            <div class="n-help">${esc(`${fmtNum(bottleSprays)} less ${fmtNum(st.prime || 0)} priming`)}</div></div>
        </div>
        <div class="n-longevity"><div class="n-label">Estimated bottle longevity</div>
          <div class="n-long">${days > 0 ? `~${esc(fmtNum(Math.floor(days)))} day${Math.floor(days) === 1 ? '' : 's'}` : 'Less than a day'}</div>
          <div class="n-help">${esc(`${fmtNum(doses)} doses of ${perDose} spray${perDose === 1 ? '' : 's'}, ${fmtNum(st.perDay)} time${st.perDay === 1 ? '' : 's'} a day`)}</div></div>
        ${perDose >= 2 ? `<p class="n-note">Split between nostrils: ${perDose % 2 === 0 ? `${perDose / 2} each side` : `${Math.ceil(perDose / 2)} in one, ${Math.floor(perDose / 2)} in the other`}, and wait 30–60 seconds between sprays.</p>` : ''}`
      : '<div class="n-sub" style="padding:30px 0">Enter the amount, liquid volume, spray volume and dose.</div>'}
      <p class="n-foot">Arithmetic only. Pumps vary; check yours by spraying into a measuring syringe.</p>
    </div></div>`;
}
document.addEventListener('change', e => { const k = e.target.dataset?.calc3; if (k) calcUpdate('calc3', k, e.target.value); });

/* ----------------------------------------------------------------------- saved reconstitutions
   Save recon: opens the Reconstitution form filled from that calculator. Load saved: lists the saved ones (this
   list is the only place they are shown) with Use (fills the calculator) and Edit. */
const round2 = v => Math.round(v * 100) / 100;
function calcAsRecon(which) {
  const st = CALCS[which].st, b = calcBase(st);
  if (which === 'calc3') {
    const perSpray = st.volume > 0 ? b.vial / st.volume * st.spray : 0;
    return { kind: 'nasal', vial_amount: st.vial, vial_unit: st.vialUnit, water_ml: st.volume, dose_amount: st.dose, dose_unit: st.doseUnit,
      spray_ml: st.spray, sprays: perSpray > 0 && b.dose > 0 ? round2(b.dose / perSpray) : null, per_day: st.perDay, prime_sprays: st.prime,
      frequency: null, syringe: null };
  }
  const water = which === 'calc' ? st.water : (b.vial > 0 && b.dose > 0 && st.draw > 0 ? b.vial * st.draw / (100 * b.dose) : null);
  const units = which === 'calc2' ? st.draw : (b.vial > 0 && st.water > 0 && b.dose > 0 ? b.dose / (b.vial / st.water) * 100 : null);
  return { kind: 'injection', vial_amount: st.vial, vial_unit: st.vialUnit, water_ml: water == null ? null : round2(water), dose_amount: st.dose,
    dose_unit: st.doseUnit, draw_units: units == null ? null : round2(units), syringe: st.syringe, frequency: st.freq };
}
function saveRecon(which) {
  if (!state.configured) return toast('Set up a database first (Settings) to save reconstitutions.', true);
  return openForm('recons', null, calcAsRecon(which));
}
function applyRecon(which, r) {
  const st = CALCS[which].st;
  const iu = r.vial_unit === 'iu';
  if (r.vial_amount != null) st.vial = r.vial_amount;
  st.vialUnit = iu ? 'iu' : 'mg';
  if (r.dose_amount != null) st.dose = r.dose_amount;
  st.doseUnit = iu ? 'iu' : (r.dose_unit === 'mg' ? 'mg' : 'mcg');
  if (which === 'calc3') {  // a syringe recon loads its vial, liquid and dose; the spray settings stay as they were
    if (r.water_ml != null) st.volume = r.water_ml;
    if (r.spray_ml > 0) st.spray = r.spray_ml;
    if (r.per_day > 0) st.perDay = r.per_day;
    if (r.prime_sprays != null) st.prime = r.prime_sprays;
    delete st.preset;
    store.set(which, st);
    return CALCS[which].render();
  }
  if (FREQS.some(f => f[0] === r.frequency)) st.freq = r.frequency;
  if ([30, 50, 100].includes(r.syringe)) st.syringe = r.syringe;
  if (which === 'calc' && r.water_ml != null) st.water = r.water_ml;
  if (which === 'calc2') {
    const b = calcBase(st);
    // From the water when it was recorded (the saved draw is rounded, and would shift the water shown)
    const draw = r.water_ml > 0 && b.vial > 0 && b.dose > 0 ? b.dose / (b.vial / r.water_ml) * 100 : r.draw_units;
    if (draw != null) st.draw = Math.round(draw * 10000) / 10000;
  }
  store.set(which, st);
  CALCS[which].render();
}
const reconAmt = (v, u) => v == null ? '?' : `${fmtNum(v)} ${u === 'iu' ? 'IU' : u || ''}`.trim();
const reconKind = r => r.kind === 'nasal' ? 'nasal' : 'injection';
function reconSummary(r) {
  if (reconKind(r) === 'nasal') {
    const parts = [`${reconAmt(r.vial_amount, r.vial_unit)}${r.water_ml != null ? ` in ${fmtNum(r.water_ml)} mL` : ''}`];
    if (r.dose_amount != null) parts.push(`${reconAmt(r.dose_amount, r.dose_unit)} per dose`);
    if (r.sprays != null) parts.push(`${fmtNum(r.sprays)} spray${r.sprays === 1 ? '' : 's'}${r.spray_ml ? ` of ${fmtNum(r.spray_ml)} mL` : ''}`);
    if (r.per_day) parts.push(`${fmtNum(r.per_day)}× a day`);
    return parts.join(' · ');
  }
  const parts = [`${reconAmt(r.vial_amount, r.vial_unit)} vial`];
  if (r.water_ml != null) parts.push(`${fmtNum(r.water_ml)} mL water`);
  if (r.dose_amount != null) parts.push(`${reconAmt(r.dose_amount, r.dose_unit)} per draw`);
  if (r.draw_units != null) parts.push(`${fmtNum(r.draw_units)} units`);
  return parts.join(' · ');
}
async function openReconPicker(which) {
  if (!state.configured) return toast('Set up a database first (Settings) to save reconstitutions.', true);
  const rows = await api('GET', 'recons');
  state.cache.recons = rows;
  const form = $('#modal-form'), dlg = $('#modal');
  const title = { calc: 'Draw Calculator', calc2: 'Recon Liquid Calculator', calc3: 'Nasal Spray Calculator' }[which];
  const mine = which === 'calc3' ? 'nasal' : 'injection';
  const counts = { nasal: rows.filter(r => reconKind(r) === 'nasal').length };
  counts.injection = rows.length - counts.nasal;
  let kindView = counts[mine] ? mine : 'all';
  form.innerHTML = `<h2>Saved reconstitutions</h2>
    <p class="muted small" style="margin:-8px 0 12px">Use one to fill the ${esc(title)}, or Edit it to change the notes or delete it.</p>
    ${rows.length ? `<div class="recon-tools">
      <div class="seg" role="group" aria-label="Show">
        <button type="button" data-recon-kind="${mine}">${mine === 'nasal' ? 'Nasal sprays' : 'Injections'} (${counts[mine]})</button>
        <button type="button" data-recon-kind="all">All (${rows.length})</button></div>
      <input type="search" class="recon-filter" data-no-dirty placeholder="Filter by compound or notes" aria-label="Filter saved reconstitutions"></div>
    <div class="recon-list">${rows.map(r => `<div class="recon-item" data-kind="${reconKind(r)}" data-filter="${esc(`${r.compound} ${r.notes || ''}`.toLowerCase())}">
      <div class="recon-main">
        <div class="recon-title"><strong>${esc(r.compound)}</strong>
          <span class="badge ${reconKind(r) === 'nasal' ? 'warn' : ''}">${reconKind(r) === 'nasal' ? 'Nasal' : 'Injection'}</span>
          <span class="muted small">${esc(fmtDate(r.made_on))}</span></div>
        <div class="small">${esc(reconSummary(r))}</div>
        ${r.notes ? `<div class="recon-notes">${esc(r.notes)}</div>` : ''}
      </div>
      <div class="recon-actions"><button type="button" class="btn sm primary" data-recon-use="${r.id}">Use</button>
        <button type="button" class="btn sm" data-recon-edit="${r.id}">Edit</button></div></div>`).join('')}</div>
    <p class="empty" data-recon-none hidden>Nothing matches.</p>`
    : '<div class="empty">No saved reconstitutions yet. Use <strong>Save recon</strong> on a calculator to record one.</div>'}
    <div class="form-actions"><button type="button" class="btn" data-form="cancel">Close</button></div>`;
  form.onsubmit = e => e.preventDefault();  // Enter in the filter must not close the dialog
  form.querySelector('[data-form=cancel]').onclick = () => dlg.close();
  const filter = form.querySelector('.recon-filter');
  const apply = () => {
    const q = (filter?.value || '').trim().toLowerCase();
    let shown = 0;
    form.querySelectorAll('.recon-item').forEach(el => {
      const on = (kindView === 'all' || el.dataset.kind === kindView) && (!q || el.dataset.filter.includes(q));
      el.hidden = !on; shown += on;
    });
    form.querySelectorAll('[data-recon-kind]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.reconKind === kindView)));
    const none = form.querySelector('[data-recon-none]');
    if (none) none.hidden = shown > 0;
  };
  filter?.addEventListener('input', apply);
  form.querySelectorAll('[data-recon-kind]').forEach(b => b.onclick = () => { kindView = b.dataset.reconKind; apply(); });
  apply();
  form.querySelectorAll('[data-recon-use]').forEach(b => b.onclick = () => {
    const r = rows.find(x => String(x.id) === b.dataset.reconUse);
    applyRecon(which, r);
    dlg.close();
    toast(`Loaded ${r.compound} from ${fmtDate(r.made_on)}`);
  });
  form.querySelectorAll('[data-recon-edit]').forEach(b => b.onclick = () => openForm('recons', +b.dataset.reconEdit));
  dlg.onclose = null;
  showModal(dlg, form);
  filter?.focus();
}
/* In the Reconstitution form: choosing a vial fills compound and vial amount; Kind shows the syringe or the spray
   fields; units to draw (or sprays per dose) follow the other numbers as you type. */
function bindReconForm(form) {
  const el = n => form.elements[n];
  const INJ = ['draw_units', 'syringe', 'frequency'], NASAL = ['spray_ml', 'sprays', 'per_day', 'prime_sprays'];
  const showKind = () => {
    const nasal = el('kind').value === 'nasal';
    INJ.forEach(n => { el(n).closest('.field').style.display = nasal ? 'none' : ''; });
    NASAL.forEach(n => { el(n).closest('.field').style.display = nasal ? '' : 'none'; });
    if (nasal && !el('spray_ml').value) el('spray_ml').value = SPRAY_ML;
    form.querySelector('label.field input[name="dose_amount"]').closest('.field').firstChild.textContent = nasal ? 'Dose per administration' : 'Dose per draw';
    recalc();
  };
  const recalc = () => {
    const iu = el('vial_unit').value === 'iu';
    const vial = parseFloat(el('vial_amount').value) * (iu ? 1 : 1000);
    const du = el('dose_unit').value;
    const dose = parseFloat(el('dose_amount').value) * (du === 'mg' ? 1000 : 1);
    const water = parseFloat(el('water_ml').value);
    if (!(vial > 0 && dose > 0 && water > 0)) return;
    if (el('kind').value === 'nasal') {
      const spray = parseFloat(el('spray_ml').value);
      if (spray > 0) el('sprays').value = round2(dose / (vial / water * spray));
    } else el('draw_units').value = round2(dose / (vial / water) * 100);
  };
  ['vial_amount', 'water_ml', 'dose_amount', 'spray_ml'].forEach(n => el(n).addEventListener('input', recalc));
  el('kind').addEventListener('change', showKind);
  ['vial_unit', 'dose_unit'].forEach(n => el(n).addEventListener('change', () => {
    if (n === 'vial_unit') el('dose_unit').value = el('vial_unit').value === 'iu' ? 'iu' : (el('dose_unit').value === 'iu' ? 'mcg' : el('dose_unit').value);
    recalc();
  }));
  el('inventory_id').addEventListener('change', () => {
    const inv = (state.cache.inventory || []).find(r => String(r.id) === el('inventory_id').value);
    if (!inv) return;
    const comp = (state.cache.compounds || []).find(c => c.id === inv.compound_id);
    if (comp) el('compound').value = comp.name;
    const unit = String(inv.unit || '').toLowerCase();
    if (inv.strength && (unit === 'mg' || unit === 'iu')) {
      el('vial_amount').value = inv.strength;
      el('vial_unit').value = unit;
      el('vial_unit').dispatchEvent(new Event('change'));
    }
  });
  if (!el('kind').value) el('kind').value = 'injection';  // saved before kinds existed
  showKind();
}

/* ----------------------------------------------------------------------- unit converter */
/* One conversion pair at a time (from -> to), with a swap button, a table of common values and the formula.
   Linear kinds: each unit's size in the kind's base unit (mass: mg, volume: mL, concentration: mg/mL; IU kind:
   mg, with IU sized from the chosen compound). Syringe units are U-100: 1 unit = 0.01 mL, so 1 mcg per unit =
   100 mcg/mL = 0.1 mg/mL. Units: [symbol, size, full name]. */
const CONV_KINDS = {
  mass: { label: 'Mass', def: ['mg', 'mcg'], units: [['kg', 1e6, 'Kilogram'], ['g', 1e3, 'Gram'], ['mg', 1, 'Milligram'], ['mcg', 1e-3, 'Microgram'],
    ['ng', 1e-6, 'Nanogram'], ['lb', 453592.37, 'Pound'], ['oz', 28349.523125, 'Ounce']] },
  volume: { label: 'Volume', def: ['mL', 'syringe units'], units: [['L', 1000, 'Liter'], ['mL', 1, 'Milliliter'], ['cc', 1, 'Cubic centimeter'],
    ['µL', 1e-3, 'Microliter'], ['syringe units', 0.01, 'U-100 syringe units'], ['tsp', 4.92892159375, 'Teaspoon (US)'], ['fl oz', 29.5735295625, 'Fluid ounce (US)']] },
  conc: { label: 'Concentration', def: ['mg/mL', 'mcg/unit'], units: [['mg/mL', 1, 'Milligrams per mL'], ['mcg/mL', 1e-3, 'Micrograms per mL'],
    ['mg/unit', 100, 'Milligrams per syringe unit'], ['mcg/unit', 0.1, 'Micrograms per syringe unit'], ['% w/v', 10, 'Percent weight/volume']] },
  temp: { label: 'Temperature', def: ['°C', '°F'], units: [['°C', null, 'Celsius'], ['°F', null, 'Fahrenheit'], ['K', null, 'Kelvin']] },
  iu: { label: 'IU ↔ mass', def: ['IU', 'mg'], units: [['IU', null, 'International units'], ['mg', 1, 'Milligram'], ['mcg', 1e-3, 'Microgram']] },
};
const CONV_TABLE = { temp: [-20, 0, 2, 4, 8, 20, 25, 37, 100], other: [1, 2, 5, 10, 25, 50, 100, 250, 500, 1000] };
/* IU measures biological activity and is defined separately for each substance, so IU <-> mass needs a
   per-compound factor. iuPerMg null = no fixed conversion (potency set by bioassay batch by batch). */
const IU_REFS = [
  { id: 'hgh', name: 'HGH (somatropin)', iuPerMg: 3,
    note: 'By pharmacopoeial convention 1 mg of somatropin = 3.0 IU, so a "10 IU" vial holds about 3.33 mg. Older pituitary-derived growth hormone ran about 2.5–2.7 IU per mg.',
    src: [['USP somatropin monograph', 'https://www.drugfuture.com/Pharmacopoeia/USP32/pub/data/v32270/usp32nf27s0_m77500.html']] },
  { id: 'hcg-r', name: 'hCG, recombinant (choriogonadotropin alfa: Ovidrel, Ovitrelle)', iuPerMg: 26000,
    note: 'Label: 250 mcg ≈ 6,500 IU, so 1 mcg ≈ 26 IU.',
    src: [['Ovitrelle EU product information', 'https://www.ema.europa.eu/en/documents/product-information/ovitrelle-epar-product-information_en.pdf']] },
  { id: 'hcg-u', name: 'hCG, urinary (Pregnyl, Novarel, most "hCG 5000 IU" vials)', iuPerMg: null,
    note: 'Potency is measured by bioassay and labelled in IU only. The mass behind each IU differs between makers and batches, so there is no fixed conversion: dose by IU from the vial label (the Calculator above takes IU vials). The recombinant figure does not apply.' },
  { id: 'fsh', name: 'FSH, recombinant (follitropin alfa: Gonal-f)', iuPerMg: 300 / 0.022,
    note: 'Label: 300 IU = 22 mcg, so 1 mcg ≈ 13.6 IU. Follitropin beta, urinary FSH and hMG (menotropins) differ.',
    src: [['Gonal-f UK SmPC', 'https://www.medicines.org.uk/emc/product/69/smpc']] },
  { id: 'insulin', name: 'Insulin, human (regular, NPH)', iuPerMg: 1 / 0.0347,
    note: '1 IU = 0.0347 mg (WHO International Standard), about 28.8 IU per mg. Analogues such as glargine and detemir use their own factors.' },
  { id: 'vitd', name: 'Vitamin D (D3 or D2)', iuPerMg: 40000,
    note: '1 mcg = 40 IU.',
    src: [['NIH Office of Dietary Supplements', 'https://ods.od.nih.gov/factsheets/VitaminD-HealthProfessional/']] },
  { id: 'custom', name: 'Other: enter your own IU per mg', iuPerMg: null, custom: true,
    note: 'Use the figure from the product label or certificate of analysis for this exact product.' },
];
const conv = Object.assign({ kind: 'mass', value: 1, from: {}, to: {}, iuRef: 'hgh', factor: 3 }, store.get('conv', {}));
if (typeof conv.to !== 'object' || conv.to === null) conv.to = {};
const convUnitOk = u => CONV_KINDS[conv.kind].units.some(x => x[0] === u);
const convFrom = () => convUnitOk(conv.from[conv.kind]) ? conv.from[conv.kind] : CONV_KINDS[conv.kind].def[0];
const convTo = () => convUnitOk(conv.to[conv.kind]) ? conv.to[conv.kind] : CONV_KINDS[conv.kind].def[1];
const convName = u => (CONV_KINDS[conv.kind].units.find(x => x[0] === u) || [u, 0, u])[2];
const convRef = () => IU_REFS.find(r => r.id === conv.iuRef) || IU_REFS[0];
function convIuPerMg() { const r = convRef(); return r.custom ? conv.factor : r.iuPerMg; }
/* Unit sizes for the current kind; null for temperature (not linear) or an IU compound with no fixed factor. */
function convSizes() {
  if (conv.kind === 'temp') return null;
  const sizes = Object.fromEntries(CONV_KINDS[conv.kind].units.map(([u, s]) => [u, s]));
  if (conv.kind === 'iu') { const f = convIuPerMg(); if (!(f > 0)) return null; sizes.IU = 1 / f; }
  return sizes;
}
function convert(x, from, to) {
  if (!isFinite(x)) return NaN;
  if (conv.kind === 'temp') {
    const c = from === '°F' ? (x - 32) * 5 / 9 : from === 'K' ? x - 273.15 : x;
    return to === '°F' ? c * 9 / 5 + 32 : to === 'K' ? c + 273.15 : c;
  }
  const s = convSizes();
  return s ? x * s[from] / s[to] : NaN;
}
function convSet(k, v) {
  if (k === 'from' || k === 'to') conv[k] = { ...conv[k], [conv.kind]: v };
  else conv[k] = ['value', 'factor'].includes(k) ? parseFloat(v) : v;
  store.set('conv', conv);
  if (k === 'value') renderConvOut(); else renderConv();  // keep focus while typing
}
/* Significant figures rather than fixed decimals: 0.000333 mg must not show as 0. */
const sig = new Intl.NumberFormat(undefined, { maximumSignificantDigits: 6 });
const sigPlain = v => Number(v.toPrecision(6));
function fmtSig(v) {
  if (!isFinite(v)) return '—';
  const a = Math.abs(v);
  if (a === 0 || (a >= 1e-4 && a < 1e12)) return esc(sig.format(v));
  const [m, e] = v.toExponential(4).split('e');
  return `${esc(sig.format(+m))} × 10<sup>${+e}</sup>`;
}
function renderConvOut() {
  const out = $('#conv-result');
  if (!out) return;
  const r = convert(conv.value, convFrom(), convTo());
  out.innerHTML = fmtSig(r);
  out.dataset.copy = isFinite(r) ? String(sigPlain(r)) : '';
  const other = $('#conv-other');
  if (other) other.innerHTML = convOtherHtml();
}
function convOtherHtml() {
  const from = convFrom(), x = conv.value;
  return CONV_KINDS[conv.kind].units.filter(([u]) => u !== from).map(([u]) =>
    `<dt>${esc(u)}</dt><dd>${fmtSig(convert(x, from, u))}</dd>`).join('');
}
function convFormula(from, to) {
  if (conv.kind === 'temp') {
    const f = { '°C>°F': '°F = °C × 9/5 + 32', '°F>°C': '°C = (°F − 32) × 5/9', '°C>K': 'K = °C + 273.15', 'K>°C': '°C = K − 273.15',
      '°F>K': 'K = (°F − 32) × 5/9 + 273.15', 'K>°F': '°F = (K − 273.15) × 9/5 + 32' };
    return [f[`${from}>${to}`] || `${to} = ${from}`, f[`${to}>${from}`] || `${from} = ${to}`];
  }
  const k = convert(1, from, to);
  return [`${to} = ${from} × ${sig.format(k)}`, `${from} = ${to} × ${sig.format(1 / k)}`];
}
function renderConv() {
  const box = $('#conv');
  if (!box) return;
  const kind = CONV_KINDS[conv.kind], from = convFrom(), to = convTo();
  const ref = convRef(), isIU = conv.kind === 'iu';
  const usable = conv.kind === 'temp' || !!convSizes();
  const opt = (v, l, cur) => `<option value="${esc(v)}"${v === cur ? ' selected' : ''}>${esc(l)}</option>`;
  const unitSelect = (key, cur) => `<select class="unit-select" data-conv="${key}" aria-label="${key === 'from' ? 'From' : 'To'} unit">${kind.units.map(([u, , n]) => opt(u, `${n} (${u})`, cur)).join('')}</select>`;
  const one = convert(1, from, to);
  const [fwd, rev] = usable ? convFormula(from, to) : ['', ''];
  const ex = CONV_TABLE[conv.kind === 'temp' ? 'temp' : 'other'][conv.kind === 'temp' ? 6 : 3];
  box.innerHTML = `<div class="conv">
    <div class="choice conv-kinds">${Object.entries(CONV_KINDS).map(([k, d]) =>
      `<button type="button" data-seg="conv:kind" data-value="${k}" aria-pressed="${String(k === conv.kind)}">${esc(d.label)}</button>`).join('')}</div>
    ${isIU ? `<div class="card conv-compound"><label class="field">Compound
        <select data-conv="iuRef">${IU_REFS.map(r => opt(r.id, r.name, ref.id)).join('')}</select></label>
        ${ref.custom ? `<label class="field">IU per mg<input type="number" step="any" min="0" data-conv="factor" value="${esc(conv.factor)}"></label>` : ''}</div>` : ''}
    <div class="card conv-main">
      <div class="conv-field">
        <div class="conv-label"><span>${esc(convName(from))}</span>${unitSelect('from', from)}</div>
        <input type="number" step="any" class="conv-input" data-conv="value" value="${esc(isFinite(conv.value) ? conv.value : '')}" aria-label="Value in ${esc(convName(from))}">
      </div>
      <div class="conv-swap-row"><button type="button" class="conv-swap" data-conv-swap title="Swap units" aria-label="Swap units">⇅</button></div>
      <div class="conv-field">
        <div class="conv-label"><span>${esc(convName(to))}</span>
          <span class="conv-label-tools">${unitSelect('to', to)}<button type="button" class="btn sm" data-conv-copy>Copy</button></span></div>
        <output id="conv-result" class="conv-input conv-output" aria-live="polite"></output>
      </div>
      <div class="conv-ratio">${usable ? `<span><b>1</b> ${esc(from)} = <b class="acc">${fmtSig(one)}</b> ${esc(to)}</span>` : '<span>No fixed conversion for this compound: see the note below.</span>'}
        <span class="muted">${!usable ? '' : isIU ? (ref.src ? 'From the product label or pharmacopoeia' : 'Reference value') : 'Exact unit definitions'}</span></div>
    </div>
    ${usable ? `<div class="conv-cols">
      <div class="card conv-table-card">
        <div class="card-head"><h2>${esc(convName(from))} to ${esc(convName(to))}</h2><span class="muted small">${CONV_TABLE[conv.kind === 'temp' ? 'temp' : 'other'].length} common values</span></div>
        <table class="conv-table"><thead><tr><th>${esc(convName(from))}</th><th>${esc(convName(to))}</th></tr></thead>
          <tbody>${CONV_TABLE[conv.kind === 'temp' ? 'temp' : 'other'].map(v =>
            `<tr><td>${esc(sig.format(v))} ${esc(from)}</td><td>${fmtSig(convert(v, from, to))} ${esc(to)}</td></tr>`).join('')}</tbody></table>
      </div>
      <div class="conv-side">
        <div class="card"><div class="card-head"><h2>Formula</h2></div>
          <div class="formula"><span class="f-tag">Forward</span><code>${esc(fwd)}</code></div>
          <div class="formula"><span class="f-tag">Reverse</span><code>${esc(rev)}</code></div>
          <p class="small" style="margin:10px 0 0"><b>Example:</b> ${esc(sig.format(ex))} ${esc(from)} = <b class="acc">${fmtSig(convert(ex, from, to))}</b> ${esc(to)}</p></div>
        <div class="card"><div class="card-head"><h2>In other units</h2><span class="muted small">${esc(isFinite(conv.value) ? sig.format(conv.value) : '')} ${esc(from)}</span></div>
          <dl class="conv-list" id="conv-other">${convOtherHtml()}</dl></div>
      </div></div>` : ''}
    ${isIU ? `<div class="card conv-note">
        <p><strong>${esc(ref.name)}.</strong> ${esc(ref.note)}${ref.src ? ` Source: ${ref.src.map(([t, u]) =>
          `<a href="${esc(u)}" target="_blank" rel="noopener">${esc(t)}</a>`).join(', ')}.` : ''}</p>
        <p class="muted small">An IU measures biological activity and is defined separately for each substance, so the
        IU-to-mg figure for one compound never applies to another. Research-grade products may not match the
        pharmaceutical standard: go by the vial label or certificate of analysis when it gives one.</p></div>`
      : conv.kind === 'volume' || conv.kind === 'conc'
        ? '<p class="muted small conv-foot">Syringe units are U-100 insulin syringe units: 100 units = 1 mL.</p>' : ''}
  </div>`;
  renderConvOut();
}
document.addEventListener('input', e => { const k = e.target.dataset?.conv; if (k === 'value') convSet(k, e.target.value); });
document.addEventListener('change', e => { const k = e.target.dataset?.conv; if (k && k !== 'value') convSet(k, e.target.value); });
document.addEventListener('click', async e => {
  if (e.target.closest('[data-conv-swap]')) {
    const from = convFrom(), to = convTo(), r = convert(conv.value, from, to);
    conv.from = { ...conv.from, [conv.kind]: to };
    conv.to = { ...conv.to, [conv.kind]: from };
    if (isFinite(r)) conv.value = Number(r.toPrecision(10));  // 10 digits so swapping back returns the original
    store.set('conv', conv);
    renderConv();
  } else if (e.target.closest('[data-conv-copy]')) {
    const v = $('#conv-result')?.dataset.copy;
    if (!v) return;
    try { await navigator.clipboard.writeText(v); toast(`Copied ${v}`); } catch { toast('Could not copy', true); }
  }
});

VIEWS.calculator = async view => {
  const reconBtns = which => `<div class="sec-actions">
      <button type="button" class="btn" data-action="recon-load" data-which="${which}" title="Fill this calculator from a reconstitution you saved">Load saved</button>
      <button type="button" class="btn primary" data-action="recon-save" data-which="${which}" title="Record this mix, with notes, against your inventory">Save recon</button></div>`;
  const head = (n, sec, eyebrow, title, text) => `<header class="calc-section-head">
      <span class="sec-num">${n}</span>
      <div class="sec-text"><div class="eyebrow">${esc(eyebrow)}</div><h2>${esc(title)}</h2><p>${esc(text)}</p></div>
      ${{ draw: 'calc', recon: 'calc2', nasal: 'calc3' }[sec] ? reconBtns({ draw: 'calc', recon: 'calc2', nasal: 'calc3' }[sec]) : ''}</header>`;
  view.innerHTML = `<div class="calc-page-head">
      <div><div class="eyebrow">Calculators</div><h1>Reconstitution math, done for you</h1></div>
      <nav class="calc-jump" aria-label="Jump to">
        <button type="button" data-action="toc" data-sec="draw">1 · Draw</button>
        <button type="button" data-action="toc" data-sec="recon">2 · Recon Liquid</button>
        <button type="button" data-action="toc" data-sec="nasal">3 · Nasal spray</button>
        <button type="button" data-action="toc" data-sec="conv">4 · Unit converter</button></nav></div>
    <section class="calc-section" id="sec-draw">${head(1, 'draw', 'Units to draw', 'Draw Calculator',
      'Enter the vial, the water you added and the dose; get how far to pull the syringe.')}<div id="calc"></div></section>
    <section class="calc-section" id="sec-recon">${head(2, 'recon', 'Water to add', 'Recon Liquid Calculator',
      'Pick the dose and how many units you want to pull; get how much bacteriostatic water to add.')}<div id="calc2"></div></section>
    <section class="calc-section" id="sec-nasal">${head(3, 'nasal', 'Sprays per dose', 'Nasal Spray Calculator',
      'Enter what is in the spray bottle, the pump volume and your dose; get the sprays per dose and how long the bottle lasts.')}<div id="calc3"></div></section>
    <section class="calc-section" id="sec-conv">${head(4, 'conv', 'Metric, volume and IU', 'Unit converter',
      'Mass, volume, concentration and temperature, plus IU to mass for compounds where that is fixed.')}<div id="conv"></div></section>`;
  renderCalc();
  renderCalc2();
  renderCalc3();
  renderConv();
  if (state.configured) {  // presets for the nasal calculator come from your compounds
    try { await loadRows('compounds'); renderCalc3(); } catch { /* the calculator works without them */ }
  }
};

/* ======================================================================= settings */
/* LAN access: started with --lan (run-lan.bat), other devices on the network can open the app with the access-key
   link. Only the computer running the app sees the link and can issue a new key. */
function lanCardHtml(lan) {
  const head = '<div class="card-head"><h2>LAN access</h2></div>';
  if (!lan.enabled) return `<section class="card">${head}
    <p class="muted small">Off. The app only answers this computer.</p>
    <p class="muted small">To open it from your phone or another computer on the same network, start it with <code>run-lan.bat</code>
      (or <code>python app.py --lan</code>). Other devices then need a private access link, shown here.</p>
    <p class="muted small">The first time, Windows may ask whether Python can use the network: allow it on <strong>private</strong> networks only.</p></section>`;
  if (!lan.local) return `<section class="card">${head}
    <p class="muted small">On. This device has access. The link and a new key are on the computer running Peptide Tracker.</p></section>`;
  const urls = lan.urls || [];
  return `<section class="card">${head}
    <p class="small"><span class="badge ok">On</span> Other devices on your network can open:</p>
    ${urls.length ? `<div class="lan-links">${urls.map(u => `<div class="lan-link"><code>${esc(u)}</code>
      <button type="button" class="btn sm" data-lan-copy="${esc(u)}">Copy</button></div>`).join('')}</div>`
      : '<p class="pi-warn small">No network address found. Is this computer connected to a network?</p>'}
    <p class="muted small">Open the link once on each device; it is remembered there for a year. Keep it private: anyone with it, on
      your network, can see and change everything. Use it on networks you trust, not public or work Wi-Fi.</p>
    <p class="muted small">Switching databases and issuing a new key work only on this computer.</p>
    <div><button type="button" class="btn danger" id="lan-new-key">New key (locks out every device)</button></div></section>`;
}
/* Withings: register a developer app (any HTTPS callback address), enter its details, Connect, approve in the new tab,
   then paste the address that tab lands on. Pasting finishes it straight away (the code lasts 30 seconds). */
const WD_CALLBACK = 'https://peptide-tracker.invalid/withings';  // never resolves: the code stays in your address bar
async function loadWithingsCard(lan) {
  const box = $('#withings-card');
  if (!box) return;
  let w;
  try { w = await api('GET', 'withings'); } catch (err) {
    const old = /Unknown endpoint/.test(err.message);  // a server started before the update that added Withings
    box.innerHTML = `<div class="card-head"><h2>Withings</h2></div><p class="${old ? 'pi-warn' : 'muted'} small">${old
      ? 'Restart Peptide Tracker to finish updating: the copy that\'s running is older than these pages. Close its window, start <code>run.bat</code> again, and reload.'
      : esc(err.message)}</p>`;
    return;
  }
  const remote = lan.enabled && !lan.local;
  const head = `<div class="card-head"><h2>Withings</h2>${w.connected ? '<span class="badge ok">Connected</span>' : w.configured ? '<span class="badge">Not connected</span>' : ''}</div>`;
  const setupForm = `<form class="wd-form" data-wd-config>
      <label class="field">Client ID<input name="client_id" value="${esc(w.client_id)}" autocomplete="off" required></label>
      <label class="field">Client secret<input name="client_secret" type="password" autocomplete="off" placeholder="${w.has_secret ? 'Saved (leave blank to keep it)' : ''}" ${w.has_secret ? '' : 'required'}></label>
      <label class="field">Callback URL<input name="callback_url" type="url" value="${esc(w.callback_url)}" placeholder="https://…" required>
        <span class="small">Exactly as entered in your Withings app.</span></label>
      <div><button class="btn primary">Save</button></div></form>`;
  // Walkthrough: 1 developer account, 2 create the app, 3 enter its keys, 4 connect. Steps 1–3 until the details are
  // saved; step 4 until connected. The suggested callback (.invalid is a reserved name that never resolves) means the
  // tab Withings sends you to never loads, so the code never leaves this computer; you copy it from the address bar.
  const cbDefault = w.callback_url || store.get('wdCallback', WD_CALLBACK);
  const stepNo = w.configured ? 3 : Math.min(2, Math.max(0, store.get('wdStep', 0)));
  const progress = `<ol class="wd-progress">${['Developer account', 'Create the app', 'Enter its keys', 'Connect'].map((l, i) =>
    `<li class="${i < stepNo ? 'done' : i === stepNo ? 'now' : ''}"><span>${i < stepNo ? '✓' : i + 1}</span>${esc(l)}</li>`).join('')}</ol>`;
  const copyRow = (label, value, key) => `<div class="wd-copy"><span class="wd-k">${esc(label)}</span>
    ${key ? `<input data-wd-cb value="${esc(value)}" aria-label="${esc(label)}">` : `<code>${esc(value)}</code>`}
    <button type="button" class="btn sm" data-wd-copy="${key ? '' : esc(value)}">Copy</button></div>`;
  const nav = (back, next) => `<div class="wd-nav">${back ? '<button type="button" class="btn" data-wd-step="-1">Back</button>' : '<span></span>'}${next || ''}</div>`;
  const STEPS = [
    () => `<h3 class="wd-title">Create a free Withings developer account</h3>
      <p class="small">Withings lets each person connect apps like this one through their own free "developer app". It takes about five minutes, once.</p>
      <p><a class="btn primary" href="https://developer.withings.com/dashboard/" target="_blank" rel="noopener noreferrer">Open the Withings developer dashboard ↗</a></p>
      <ul class="small wd-list"><li>Sign up or sign in. Any email works; it doesn't have to match your Withings devices' account.</li>
        <li>If it asks which cloud, choose <strong>Withings public cloud</strong>, not the US medical cloud.</li></ul>
      ${nav(false, '<button type="button" class="btn primary" data-wd-step="1">I have an account →</button>')}`,
    () => `<h3 class="wd-title">Create the application</h3>
      <p class="small">In the dashboard choose <strong>Create an application</strong>, then <strong>Public API integration</strong>, and accept the terms. Fill in:</p>
      <div class="wd-table">
        <div class="wd-copy"><span class="wd-k">Target environment</span><code>Development</code><span></span></div>
        ${copyRow('Application name', 'Peptide Tracker (personal)')}
        ${copyRow('Description', 'Personal dashboard that reads my own Withings measurements on my computer.')}
        ${copyRow('Callback URL', cbDefault, 'cb')}
      </div>
      <p class="muted small">The suggested callback address never loads, on purpose: after you allow access, the code Withings sends stays in your browser's
        address bar and nothing else sees it. If Withings won't accept it, use any HTTPS address you own and type it in the box above.
        Leave anything else (logo, company) blank or at its default, and save.</p>
      ${nav(true, '<button type="button" class="btn primary" data-wd-step="1">Saved it →</button>')}`,
    () => `<h3 class="wd-title">Copy the app's keys here</h3>
      <p class="small">Withings now shows the app's <strong>Client ID</strong> and <strong>Client secret</strong> (they're also on the app's page in the dashboard).
        Copy each one into the boxes below. The callback URL must be exactly what you entered in Withings.</p>
      <form class="wd-form" data-wd-config>
        <label class="field">Client ID<input name="client_id" value="${esc(w.client_id)}" autocomplete="off" spellcheck="false" required></label>
        <label class="field">Client secret<input name="client_secret" type="password" autocomplete="off" placeholder="${w.has_secret ? 'Saved (leave blank to keep it)' : ''}" ${w.has_secret ? '' : 'required'}>
          <span class="small">Kept in this computer's settings file only, never in the database or the code.</span></label>
        <label class="field">Callback URL<input name="callback_url" type="url" value="${esc(cbDefault)}" required></label>
        ${nav(true, '<button class="btn primary">Save and continue →</button>')}</form>`,
    () => `<h3 class="wd-title">Connect your Withings account</h3>
      <ol class="small wd-list">
        <li><button class="btn primary" data-wd-connect>Connect</button> opens Withings in a new tab. Sign in with the account your scale, watch or
          blood-pressure monitor uses, and click <strong>Allow</strong>.</li>
        <li>That tab then goes to your callback address. ${/\.invalid\//.test(w.callback_url) ? 'It will say <em>This site can’t be reached</em>: that’s expected.' : ''}
          Click its <strong>address bar</strong>, copy the whole address (it contains <code>code=</code>), and paste it here within 30 seconds:</li></ol>
      <input class="wd-paste" data-wd-paste data-no-dirty placeholder="Paste the address here" aria-label="Address from the Withings tab">
      <p class="muted small">It connects as soon as you paste and runs the first sync: all your measurements and a year of sleep and activity.
        Took too long? Click Connect again for a fresh code.</p>
      <details class="small"><summary>Change the app's details</summary>${setupForm}</details>`,
  ];
  const wizard = `${progress}<div class="wd-step">${STEPS[stepNo]()}</div>`;
  if (remote) {
    box.innerHTML = `${head}<p class="muted small">${w.connected ? `Last sync ${esc(w.last_sync ? fmtDateTime(w.last_sync) : 'never')} · ${esc(fmtNum(w.readings || 0))} readings.` : 'Not connected.'}
      Setting up and connecting Withings is done on the computer running Peptide Tracker.</p>
      ${w.connected ? '<button class="btn" data-wd-sync>Sync now</button>' : ''}`;
  } else if (!w.connected) {
    box.innerHTML = `${head}${wizard}`;
  } else {
    box.innerHTML = `${head}
      <p class="small">Last sync <strong>${esc(w.last_sync ? fmtDateTime(w.last_sync) : 'never')}</strong> · ${esc(fmtNum(w.readings || 0))} readings in Body metrics.
        It syncs while the app is running: shortly after it starts, then every 6 hours.</p>
      ${w.last_error ? `<p class="pi-warn small">${esc(w.last_error)}</p>` : ''}
      <div class="choice"><button class="btn primary" data-wd-sync>Sync now</button><a class="btn" href="#log">Body metrics</a>
        <button class="btn" data-wd-full title="Re-read a year of sleep and activity and all measurements">Full re-sync</button>
        <button class="btn danger" data-wd-disconnect>Disconnect</button></div>
      <p class="muted small">Weights are converted to pounds and distance to miles. Readings you delete come back on the next full re-sync.</p>
      <details class="small"><summary>Change app details</summary>${setupForm}</details>`;
  }
  const busy = async (btn, fn) => { if (btn) btn.disabled = true; try { await fn(); } catch (err) { toast(err.message, true); } finally { if (btn) btn.disabled = false; } };
  const synced = r => {
    const s = r.sync || {};
    toast(`Withings: ${s.measurements || 0} new measurements, ${s.sleep || 0} sleep and ${s.activity || 0} activity readings`);
    state.cache = {}; loadWithingsCard(lan);
  };
  box.querySelectorAll('[data-wd-step]').forEach(b => b.addEventListener('click', () => {
    const cb = box.querySelector('[data-wd-cb]');
    if (cb && cb.value.trim()) store.set('wdCallback', cb.value.trim());
    store.set('wdStep', stepNo + Number(b.dataset.wdStep));
    loadWithingsCard(lan);
  }));
  box.querySelectorAll('[data-wd-copy]').forEach(b => b.addEventListener('click', async () => {
    const text = b.dataset.wdCopy || box.querySelector('[data-wd-cb]')?.value || '';
    if (box.querySelector('[data-wd-cb]') && !b.dataset.wdCopy) store.set('wdCallback', text.trim());
    try { await navigator.clipboard.writeText(text.trim()); toast('Copied'); } catch { toast('Could not copy: select it and press Ctrl+C', true); }
  }));
  box.querySelector('[data-wd-cb]')?.addEventListener('change', e => store.set('wdCallback', e.target.value.trim()));
  box.querySelector('[data-wd-config]')?.addEventListener('submit', e => {
    e.preventDefault();
    const f = e.target;
    busy(f.querySelector('button'), async () => {
      await api('POST', 'withings/config', { client_id: f.client_id.value, client_secret: f.client_secret.value, callback_url: f.callback_url.value });
      toast('Saved'); loadWithingsCard(lan);
    });
  });
  box.querySelector('[data-wd-connect]')?.addEventListener('click', e => busy(e.target, async () => {
    const tab = window.open('about:blank', '_blank');  // opened in the click, so it isn't blocked as a pop-up
    const r = await api('POST', 'withings/auth-url');
    if (tab) { tab.opener = null; tab.location.href = r.url; } else location.href = r.url;
    box.querySelector('[data-wd-paste]')?.focus();
  }));
  const paste = box.querySelector('[data-wd-paste]');
  const tryConnect = () => {
    const v = paste.value.trim();
    if (!/code=/.test(v)) return;
    busy(paste, async () => {
      toast('Connecting to Withings…');
      const r = await api('POST', 'withings/connect', { pasted: v });
      paste.value = '';
      synced(r);
    });
  };
  paste?.addEventListener('paste', () => setTimeout(tryConnect, 0));
  paste?.addEventListener('input', tryConnect);
  box.querySelector('[data-wd-sync]')?.addEventListener('click', e => busy(e.target, async () => synced(await api('POST', 'withings/sync', {}))));
  box.querySelector('[data-wd-full]')?.addEventListener('click', e => busy(e.target, async () => synced(await api('POST', 'withings/sync', { full: true }))));
  box.querySelector('[data-wd-disconnect]')?.addEventListener('click', e => busy(e.target, async () => {
    if (!confirm('Disconnect Withings? Readings already imported stay in Body metrics.')) return;
    await api('POST', 'withings/disconnect', {}); toast('Disconnected'); loadWithingsCard(lan);
  }));
}
function bindLanCard() {
  document.querySelectorAll('[data-lan-copy]').forEach(b => b.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(b.dataset.lanCopy); toast('Link copied'); } catch { toast('Could not copy', true); }
  }));
  $('#lan-new-key')?.addEventListener('click', async () => {
    if (!confirm('Issue a new access key? Every phone or computer that has the current link will need the new one.')) return;
    try { await api('POST', 'lan-key'); toast('New key issued'); render(); } catch (err) { toast(err.message, true); }
  });
}
/* Settings › Order archive and Inventory archive: archived rows, most recently archived first (5, then Show more).
   Restore puts one back on its tab; Purge deletes it for good (what pointed at it stays, without the link). */
const ARCHIVES = {
  orders: {
    noun: 'order', box: 'order-archive', open: id => openOrderCard(id),
    intro: "Archived orders are off the Orders tab and the dashboard's to-do lists, but still count in spending. Archive an order from its card. Purge deletes it for good; an inventory row that came from it stays.",
    title: o => [o.order_number, o.product, o.dose_text].filter(Boolean).join(' · '),
    sub: o => [o.order_date ? `Ordered ${fmtDate(o.order_date)}` : '', o.source],
  },
  inventory: {
    noun: 'inventory item', box: 'inventory-archive', open: id => openInventoryCard(id),
    intro: "Archived items are off the Inventory tab and the dashboard's stock counts. Archive one from its card, or every item with nothing on hand with Archive used up. Purge deletes it for good; protocols, doses and recons that used it stay.",
    title: r => [r.item, r.strength != null ? `${fmtNum(r.strength)}${r.unit || ''}` : ''].filter(Boolean).join(' '),
    sub: r => [r.source, r.order_number, `${fmtNum(r.on_hand_count || 0)} on hand`],
  },
};
const archiveName = (table, r) => r ? (table === 'orders' ? [r.order_number, r.product] : [r.item]).filter(Boolean).join(' ') : '';
async function loadArchive(table) {
  const a = ARCHIVES[table], box = document.getElementById(a.box);
  if (!box) return;
  const head = box.closest('section').querySelector('[data-archive-head]');
  try {
    state.cache[table] = await api('GET', table);
    const all = state.cache[table];
    const list = all.filter(r => r.archived_at).sort((x, y) => String(y.archived_at).localeCompare(String(x.archived_at)));
    const depleted = table === 'inventory' ? all.filter(r => !r.archived_at && !((r.on_hand_count || 0) > 0)).length : 0;
    head.innerHTML = (depleted ? `<button class="btn sm" data-archive-depleted title="Archive every inventory item with nothing on hand">Archive used up (${depleted})</button> ` : '')
      + (list.length ? `<button class="btn sm danger" data-archive-purge-all="${table}">Purge all (${list.length})</button>` : '');
    box.classList.remove('muted', 'small');
    box.innerHTML = `<p class="muted small">${esc(a.intro)}</p>
      ${list.length ? moreList(list, r => `<div><div class="title small">${esc(a.title(r))}</div>
        <div class="muted small">${esc([...a.sub(r), `archived ${fmtDate(r.archived_at.slice(0, 10))}`].filter(Boolean).join(' · '))}</div></div>
        <div class="choice"><button class="btn sm" data-archive-open="${r.id}" data-archive-table="${table}">Open</button>
          <button class="btn sm" data-archive-restore="${r.id}" data-archive-table="${table}">Restore</button>
          <button class="btn sm danger" data-archive-purge="${r.id}" data-archive-table="${table}">Purge</button></div>`)
        : `<div class="empty">No archived ${table === 'orders' ? 'orders' : 'inventory'}.</div>`}`;
  } catch (err) { box.textContent = err.message; }
}
const loadArchives = () => Promise.all(Object.keys(ARCHIVES).map(loadArchive));
document.addEventListener('click', async e => {
  const t = e.target.closest('[data-archive-open],[data-archive-restore],[data-archive-purge],[data-archive-purge-all],[data-archive-depleted]');
  if (!t) return;
  const table = t.dataset.archiveTable || t.dataset.archivePurgeAll || 'inventory', a = ARCHIVES[table];
  const id = t.dataset.archiveRestore || t.dataset.archivePurge || t.dataset.archiveOpen;
  const name = archiveName(table, (state.cache[table] || []).find(x => String(x.id) === id));
  try {
    if (t.dataset.archiveOpen) return await a.open(id);
    if (t.dataset.archiveRestore) {
      await api('POST', `${table}/${id}/archive`, { archived: false }); toast(`Restored ${name}`);
    } else if (t.dataset.archivePurge) {
      if (!confirm(`Purge ${name}? It is deleted for good and can't be undone (except from a backup).`)) return;
      await api('POST', `${table}/${id}/purge`); toast(`Purged ${name}`);
    } else if (t.dataset.archiveDepleted !== undefined) {
      const r = await api('POST', 'inventory/archive-depleted'); toast(`Archived ${r.archived} used-up item${r.archived === 1 ? '' : 's'}`);
    } else {
      const n = (state.cache[table] || []).filter(x => x.archived_at).length;
      if (!confirm(`Purge all ${n} archived ${n === 1 ? a.noun : a.noun + 's'}? They are deleted for good and can't be undone (except from a backup).`)) return;
      const r = await api('POST', `${table}/purge-archived`); toast(`Purged ${r.purged}`);
    }
    state.cache = {};
    await loadArchives();
  } catch (err) { toast(err.message, true); }
});

VIEWS.settings = async view => {
  const [s, settings] = await Promise.all([api('GET', 'state'), api('GET', 'settings')]);
  view.innerHTML = `<div class="grid-2">
    ${s.demo ? `<section class="card"><div class="card-head"><h2>Demo mode</h2></div>
      <p class="muted small">This session uses a temporary database of random sample data, made fresh at startup and deleted when the app closes.
        Your own database is not opened, and another one can't be opened from here.</p>
      <p class="muted small">To leave demo mode, close this window's app (Ctrl+C) and start it normally with <code>run.bat</code>.</p>` : `<section class="card"><div class="card-head"><h2>Database</h2></div>
      <p class="muted small">Current file:<br><code>${esc(s.db_path)}</code></p>
      <p class="muted small">Enter another path to switch to a different database or create a new one. The current file is not changed.</p>
      ${dbFormHtml(s.db_path)}
      <p class="muted small">The chosen path is remembered in <code>${esc(s.config_file)}</code>.</p>`}
</section>
    <section class="card" id="recipes-card"><div class="card-head"><h2>Sources</h2></div><p class="muted small">Loading…</p></section>
    <section class="card" id="tc-card"><div class="card-head"><h2>Test copies</h2></div><p class="muted small">Loading…</p></section>
    <section class="card" id="seed-card"><div class="card-head"><h2>Starter compounds</h2></div><p class="muted small">Loading…</p></section>
    <section class="card"><div class="card-head"><h2>Compounds file</h2><a class="btn sm" href="/api/compounds-file">Export compounds</a></div>
      <p class="muted small">Your compounds are kept in this database. Export saves every compound profile, with its notes, as a JSON file
        to back up or to bring into another database. Orders, inventory, doses and attachments are not included.</p>
      <form id="compounds-import-form" style="display:grid;gap:10px">
        <label class="field">Compound file (JSON)<input type="file" name="file" accept=".json,application/json" required></label>
        <label class="check"><input type="checkbox" name="overwrite"> Replace fields of compounds I already have</label>
        <p class="muted small">Compounds are matched by name. New ones are added. For ones you already have, only empty fields are filled in, unless you tick the box above.</p>
        <div><button class="btn primary">Import compounds</button></div>
        <div id="compounds-import-result"></div></form></section>
    <section class="card"><div class="card-head"><h2>Import spreadsheet (CSV)</h2></div>
      <form id="import-form" style="display:grid;gap:10px">
        <label class="field">This file contains<select name="kind"><option value="orders">Orders (Date, Product, Source, …)</option><option value="inventory">Inventory (Item, Vial/Box Dose, …)</option><option value="sources">Sources (Name, Icon, Description, Link, Notes)</option></select></label>
        <label class="field">CSV file<input type="file" name="file" accept=".csv,text/csv" required></label>
        <div><button class="btn primary">Import</button></div>
        <p class="muted small">Rows already imported are skipped, so re-importing an updated export only adds new rows.
        Values that don't fit a column (such as a price of "unk") are kept with the row and shown when you edit it.</p>
        <div id="import-result"></div></form></section>
    <section class="card"><div class="card-head"><h2>Future Buys</h2></div>
      <label class="check"><input type="checkbox" id="buy-notify" ${buyNotifyOn() ? 'checked' : ''} ${notifySupported() ? '' : 'disabled'}> Desktop reminder for deals ending soon</label>
      <p class="muted small">${notifySupported()
        ? 'Once a day per deal, from 7 days before it ends until its last day, while the app is open in a browser tab. Your browser asks for permission the first time. Deals ending soon are always listed on the Dashboard.'
        : 'This browser can\'t show notifications at this address (they need http://127.0.0.1 or https). Deals ending soon are still listed on the Dashboard.'}</p></section>
    <section class="card"><div class="card-head"><h2>Spending</h2></div>
      <label class="check"><input type="checkbox" id="per-unit" ${settings.price_is_per_unit ? 'checked' : ''}> Order “Price” is per unit (multiply by Quantity)</label>
      <p class="muted small">Leave unticked if Price is already the total for that order line.</p></section>
    <section class="card"><div class="card-head"><h2>Version &amp; backups</h2><button class="btn sm primary" id="backup-now">Back up now</button></div>
      <div id="backups" class="muted small">Loading…</div></section>
    <section class="card"><div class="card-head"><h2>Order archive</h2><span data-archive-head></span></div>
      <div id="order-archive" class="muted small">Loading…</div></section>
    <section class="card"><div class="card-head"><h2>Inventory archive</h2><span data-archive-head></span></div>
      <div id="inventory-archive" class="muted small">Loading…</div></section>
    <section class="card"><div class="card-head"><h2>Export</h2></div>
      <div class="choice">${Object.keys(SCHEMAS).map(t => `<a class="btn" href="/api/export/${t}.csv">${esc(t)}.csv</a>`).join('')}</div>
      <p class="muted small">You can also open the database directly in any SQLite tool.</p></section>
    ${lanCardHtml(s.lan || {})}
    ${s.demo ? '' : '<section class="card" id="withings-card"><div class="card-head"><h2>Withings</h2></div><p class="muted small">Loading…</p></section>'}
  </div>`;
  bindLanCard();
  if (!s.demo) loadWithingsCard(s.lan || {});
  if (!s.demo) bindDbForm();
  const loadBackups = async () => {
    const box = $('#backups');
    try {
      const b = await api('GET', 'backups');
      box.classList.remove('muted', 'small');
      box.innerHTML = `<p class="small">Version <strong>${esc(b.app_version)}</strong> · database structure ${esc(b.schema_version)}</p>
        <p class="muted small">When a new version opens your database, it is backed up first to:<br><code>${esc(b.folder)}</code><br>
        The latest ${esc(b.kept_automatic)} automatic backups are kept; Back up now copies are never deleted. Attachments are not included, so copy the <code>attachments</code> folder separately.</p>
        ${b.backups.length ? moreList(b.backups, x => `<div><div class="title small">${esc(x.name)}</div>
          <div class="muted small">${esc(fmtDateTime(x.created))} · ${esc(fmtSize(x.size))}</div></div>
          <span class="badge ${x.automatic ? '' : 'ok'}">${x.automatic ? 'automatic' : 'manual'}</span>`)
          : '<div class="empty">No backups yet.</div>'}
        <details class="small" style="margin-top:10px"><summary>What's new in each version</summary>
          ${moreList(b.changelog, c => `<div><strong>${esc(c.version)}</strong>: ${esc(c.text)}</div>`)}</details>`;
    } catch (err) { box.textContent = err.message; }
  };
  loadBackups();
  loadArchives();
  loadSeedCard();
  loadTestCopiesCard();
  loadRecipesCard();
  $('#backup-now').addEventListener('click', async e => {
    e.target.disabled = true;
    try { const r = await api('POST', 'backups'); toast('Backed up to ' + r.path); loadBackups(); }
    catch (err) { toast(err.message, true); } finally { e.target.disabled = false; }
  });
  $('#buy-notify').addEventListener('change', async e => {
    if (!e.target.checked) { store.set('buyNotify', false); return toast('Desktop reminders off'); }
    const perm = Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission();
    if (perm !== 'granted') {
      e.target.checked = false;
      return toast('The browser did not allow notifications. Allow them for this site in the browser settings, then try again.', true);
    }
    store.set('buyNotify', true); toast('Desktop reminders on'); checkBuyReminders();
  });
  $('#per-unit').addEventListener('change', async e => {
    try { await api('PUT', 'settings', { price_is_per_unit: e.target.checked }); toast('Saved'); } catch (err) { toast(err.message, true); }
  });
  $('#compounds-import-form').addEventListener('submit', async e => {
    e.preventDefault();
    const f = new FormData(e.target), out = $('#compounds-import-result');
    try {
      out.textContent = 'Importing…';
      const r = await api('POST', 'compounds-file', { text: await f.get('file').text(), overwrite: !!f.get('overwrite') });
      const names = list => list.length ? `<p class="muted small">${esc(list.join(', '))}</p>` : '';
      out.innerHTML = `<span class="badge ok">${r.added.length} added</span> <span class="badge ok">${r.updated.length} updated</span>`
        + ` <span class="badge">${r.unchanged} unchanged</span>${r.skipped ? ` <span class="badge warn">${r.skipped} skipped (no name)</span>` : ''}`
        + names([...r.added, ...r.updated]);
      state.cache = {};
    } catch (err) { out.textContent = ''; toast(err.message, true); }
  });
  $('#import-form').addEventListener('submit', async e => {
    e.preventDefault();
    const f = new FormData(e.target), file = f.get('file');
    const out = $('#import-result');
    try {
      out.textContent = 'Importing…';
      const r = await api('POST', 'import', { kind: f.get('kind'), text: await file.text() });
      const what = { orders: 'product', inventory: 'item', sources: 'name' }[f.get('kind')];
      const skipped = r.skipped_no_name_lines.length
        ? `<p class="muted small">Skipped ${r.skipped_no_name_lines.length} line(s) with no ${what}: ${esc(r.skipped_no_name_lines.join(', '))}</p>` : '';
      const warn = (r.warnings || []).map(w => `<p class="muted small">${esc(w)}</p>`).join('');
      const upd = (r.updated ? ` <span class="badge ok">${r.updated} filled in</span>` : '')
        + (r.new_compounds?.length ? ` <a class="badge warn" href="#compounds">${r.new_compounds.length} new compound${r.new_compounds.length === 1 ? '' : 's'} to review</a>` : '');
      out.innerHTML = `<span class="badge ok">${r.imported} imported</span>${upd} <span class="badge">${r.skipped_duplicates} already present</span>${skipped}${warn}`;
      state.cache = {};
    } catch (err) { out.textContent = ''; toast(err.message, true); }
  });
};

/* ======================================================================= anecdotal experiences
   Personal and community reports, shown below the established profile and never mixed into it. */
/* Results & timeline and Stacking usually come from user reports and vendor or community sites, so the compound page
   marks them as community-sourced rather than established. */
const communityBadge = '<span class="badge ev-anecdotal" title="Usually gathered from user reports and community or vendor sites">Community-sourced</span>';
const communityNote = '<p class="muted small">Community-sourced: drawn from user reports and community or vendor sites, not from labels or trials. Individual reports go in Anecdotal experiences below.</p>';
function experiencesHtml(c, d) {
  const list = d.experiences, rated = list.filter(e => e.rating);
  const avg = rated.length ? rated.reduce((a, e) => a + e.rating, 0) / rated.length : null;
  const stars = n => '★'.repeat(n) + '☆'.repeat(5 - n);
  const proto = e => [e.dose_amount != null ? `${fmtNum(e.dose_amount)} ${e.dose_unit || ''}`.trim() : '', e.frequency, e.duration,
    e.route ? routeLabel(e.route) : ''].filter(Boolean).join(' · ');
  const tags = e => (e.tags || '').split(',').map(t => t.trim()).filter(Boolean).map(t => `<span class="badge">${esc(t)}</span>`).join('');
  const card = e => `<li class="exp-item">
      <div class="exp-head"><span class="badge ev-anecdotal">${esc(expSourceLabel(e.source_type))}</span>
        ${e.source_url ? `<a href="${esc(e.source_url)}" target="_blank" rel="noopener noreferrer">${esc(e.source_name || e.source_url.replace(/^https?:\/\/(www\.)?/, '').slice(0, 60))}</a>` : esc(e.source_name || '')}
        ${e.reported_on ? `<span class="muted small">${esc(fmtDate(e.reported_on))}</span>` : ''}
        ${e.rating ? `<span class="exp-stars" title="Rating ${e.rating} of 5">${stars(e.rating)}</span>` : ''}</div>
      ${proto(e) ? `<div class="small"><strong>Protocol:</strong> ${esc(proto(e))}</div>` : ''}
      ${e.outcome ? `<div class="small"><strong>Reported:</strong> ${richText(e.outcome)}</div>` : ''}
      ${e.side_effects ? `<div class="small"><strong>Side effects:</strong> ${richText(e.side_effects)}</div>` : ''}
      ${e.notes ? `<details class="small"><summary>Account</summary>${richText(e.notes)}</details>` : ''}
      <div class="exp-foot"><div class="chips">${tags(e)}</div><div class="choice">
        ${e.protocol_id ? `<button class="btn sm" data-action="protocol-card" data-id="${e.protocol_id}">Open protocol</button>`
          : `<button class="btn sm" data-action="exp-protocol" data-id="${e.id}">Use as protocol</button>`}
        <button class="btn sm" data-action="edit" data-table="experiences" data-id="${e.id}">Edit</button></div></div></li>`;
  return `<section class="card prof-sec" id="sec-experiences"><div class="card-head"><h2>Anecdotal experiences</h2>
      <div class="choice"><button class="btn sm" data-action="my-experience" data-id="${c.id}" title="Start from your own protocol and dose log">Add my experience</button>
        <button class="btn sm primary" data-action="add-experience" data-id="${c.id}">Add experience</button></div></div>
    <p class="muted small">Personal and community reports: forums, podcasts, practitioners, your own runs. They are not established evidence and are kept apart from the profile above.
      ${list.length ? `${list.length} report${list.length === 1 ? '' : 's'}${avg ? ` · average rating ${avg.toFixed(1)} of 5` : ''}.` : ''}</p>
    ${list.length ? `<ul class="exp-list">${list.map(card).join('')}</ul>` : '<div class="empty">No experiences yet. Add one from a link, or record your own.</div>'}</section>`;
}
/* Add my experience: start from this compound's latest protocol and the span of logged doses. */
function myExperiencePreset(id) {
  const d = state.detail, preset = { compound_id: id, source_type: 'me', source_name: 'Me' };
  if (!d || String(d.compound.id) !== String(id)) return preset;
  const p = d.protocols.find(x => x.active) || d.protocols[0];
  if (p) Object.assign(preset, { dose_amount: p.dose_amount, dose_unit: p.dose_unit, route: p.route || d.compound.route,
    frequency: describeSchedule(p) });
  const days = d.doses.map(x => (x.taken_at || '').slice(0, 10)).filter(Boolean).sort();
  if (days.length) {
    const first = days[0], last = days[days.length - 1], weeks = Math.max(1, Math.round((new Date(last) - new Date(first)) / 6048e5));
    preset.duration = `${weeks} week${weeks === 1 ? '' : 's'} (${fmtDate(first)} – ${fmtDate(last)}, ${d.dose_count} doses logged)`;
    preset.reported_on = last;
  }
  return preset;
}
function bindExperienceFill(form) {
  const fill = r => {
    let n = 0;
    for (const [k, v] of Object.entries(r)) {
      const el = form.querySelector(`[name="${k}"]`);
      if (!el || v == null || v === '' || (el.value && !(k === 'source_type' && el.value === 'forum'))) continue;
      el.value = String(v); n++;
    }
    toast(n ? `Filled ${n} field${n === 1 ? '' : 's'}. Check them before saving.` : 'Nothing new to fill in');
  };
  const run = async (body, btn) => {
    btn.disabled = true;
    try { fill(await api('POST', 'experience-import', body)); } catch (err) { toast(err.message, true); } finally { btn.disabled = false; }
  };
  form.querySelector('[data-exp-read]').onclick = e => {
    const url = form.querySelector('[data-exp-url]').value.trim();
    if (!url) return toast('Paste a link first', true);
    run({ url }, e.target);
  };
  form.querySelector('[data-exp-paste]').onclick = e => run({ text: form.querySelector('[data-exp-text]').value }, e.target);
}

/* Settings › Test copies: a one-line count, and (folded under Advanced) a scan that tries every link without a copy. */
async function loadTestCopiesCard() {
  const box = $('#tc-card');
  if (!box) return;
  try {
    delete state.cache.testCopies;
    const s = await loadTestCopies(), missing = s.items.filter(i => !i.copy);
    const byHost = {};
    missing.forEach(i => (byHost[i.host] = byHost[i.host] || []).push(i));
    const used = i => i.used_by.map(u => `<button type="button" class="linklike" data-tc-open="${u.table}:${u.id}">${esc(u.label || '(no name)')}${u.archived ? ' (archived)' : ''}</button>`).join(', ');
    box.innerHTML = `<div class="card-head"><h2>Test copies</h2></div>
      <p class="muted small">Optional local copies of the Test / COA links on orders and inventory, in case a lab site goes offline.
        Add one from a test's card or edit form. ${s.total ? `${s.saved} of ${s.total} test links have a copy.` : ''}</p>
      ${s.missing ? `<details class="small tc-advanced"><summary class="muted">Advanced: try all ${s.missing} without a copy</summary>
        <p class="muted">Downloads each test link that has no copy, where the site allows it. Many lab sites block automatic downloads or build the page in the browser; those need a PDF or screenshot from your browser instead.</p>
        <button class="btn sm" data-tc-backup>Try all now</button><div id="tc-result"></div>
        ${Object.entries(byHost).sort((a, b) => b[1].length - a[1].length).map(([host, list]) => `<details class="tc-host"><summary>${esc(host)} · ${list.length}${list[0].last_error ? ` · <span class="muted">${esc(list[0].last_error.split('. ')[0])}</span>` : ''}</summary>
          <ul class="tc-missing">${list.map(i => `<li><a href="${esc(i.url)}" target="_blank" rel="noopener noreferrer">${esc(i.url.replace(/^https?:\/\/(www\.)?/, '').slice(0, 70))}</a>
            <div class="muted">${used(i)}${i.last_error ? ` · ${esc(i.last_error)}` : ''}</div></li>`).join('')}</ul></details>`).join('')}</details>` : ''}`;
  } catch (err) { box.innerHTML = `<p class="muted small">${esc(err.message)}</p>`; }
}
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-tc-backup]'), open = e.target.closest('[data-tc-open]');
  if (open) { const [table, id] = open.dataset.tcOpen.split(':'); return table === 'orders' ? openOrderCard(id) : openInventoryCard(id); }
  if (!b) return;
  b.disabled = true; b.textContent = 'Trying… (offline sites take a little while)';
  try {
    const r = await api('POST', 'test-copies/backup-missing');
    toast(`Saved ${r.saved.length} cop${r.saved.length === 1 ? 'y' : 'ies'}${r.failed.length ? `; ${r.failed.length} need a copy from your browser or a retry later` : ''}`);
  } catch (err) { toast(err.message, true); }
  state.cache = {}; loadTestCopiesCard();
});

/* Settings › Sources: your source recipes (which page section goes to which field, per site). */
async function loadRecipesCard() {
  const box = $('#recipes-card');
  if (!box) return;
  try {
    const list = await api('GET', 'source-recipes');
    box.innerHTML = `<div class="card-head"><h2>Sources</h2><span class="choice"><button type="button" class="btn sm primary" data-new-source-open>New source</button>${list.length ? '<a class="btn sm" href="/api/source-recipes/export">Export</a>' : ''}</span></div>
      <p class="muted small">Recipes remember, per site, which section of a page you put in which compound field. Make one with <em>New source</em>, or in a compound's
        Tools › Import from page: use some sections, then click <em>Remember for this site</em>. Each recipe becomes a button there that finds the compound on that site.
        The address uses {slug} (words-joined-by-dashes), {slug_}, {slugx} (run together) or {query} (a search box) where the name goes. They are saved choices, not code, so a recipe file from someone else is safe to import.</p>
      ${list.length ? `<ul class="recipe-list">${list.map(r => `<li data-recipe="${r.id}">
          <div class="recipe-head"><input type="text" value="${esc(r.name)}" aria-label="Recipe name" data-recipe-name>
            <span class="muted small">${esc(r.host)} · ${r.mapping.length} section${r.mapping.length === 1 ? '' : 's'}${r.uses ? ` · used ${r.uses}×` : ''}${r.last_used_at ? `, last ${esc(fmtDate(r.last_used_at.slice(0, 10)))}` : ''}</span>
            ${r.has_previous ? '<button type="button" class="linklike small" data-recipe-undo>Undo last change</button>' : ''}
            <button type="button" class="linklike small" data-recipe-delete>Delete</button></div>
          <label class="small recipe-lookup">Address <input type="text" value="${esc(r.lookup || '')}" placeholder="https://${esc(r.host)}/…/{slug}" data-recipe-lookup></label>
          <label class="check small"><input type="checkbox" data-recipe-paste ${r.paste_only ? 'checked' : ''}> Paste only (never fetch this site)</label>
          <details class="small"><summary class="muted">Remembered headings</summary><ul class="recipe-map">${r.mapping.map(m =>
            `<li><code>${esc(m.heading)}</code> → ${esc(FIELD_LABELS[m.field] || m.field)}</li>`).join('')}</ul></details></li>`).join('')}</ul>`
        : '<div class="empty">No recipes yet.</div>'}
      <form id="recipes-import" class="choice" style="margin-top:8px"><label class="btn sm">Import recipes…<input type="file" accept=".json,application/json" name="file" hidden></label>
        <span class="muted small">A file exported from Peptide Tracker, or one you wrote: <a href="/api/source-recipes/example">download an example</a> with a note on every part. Recipes for a site you already have are merged.</span></form>`;
    box.querySelector('[data-new-source-open]').addEventListener('click', () => openNewSource({ onDone: () => loadRecipesCard() }));
  } catch (err) { box.innerHTML = `<p class="muted small">${esc(err.message)}</p>`; }
}
document.addEventListener('change', async e => {
  const nameIn = e.target.closest('[data-recipe-name]'), file = e.target.closest('#recipes-import input[type=file]');
  const lookIn = e.target.closest('[data-recipe-lookup]'), pasteIn = e.target.closest('[data-recipe-paste]');
  if (pasteIn) {
    try { await api('PUT', `source-recipes/${pasteIn.closest('[data-recipe]').dataset.recipe}`, { paste_only: pasteIn.checked }); toast('Saved'); }
    catch (err) { toast(err.message, true); }
    return loadRecipesCard();
  }
  if (lookIn) {
    try { await api('PUT', `source-recipes/${lookIn.closest('[data-recipe]').dataset.recipe}`, { lookup: lookIn.value }); toast('Address saved'); }
    catch (err) { toast(err.message, true); }
    loadRecipesCard();
  }
  if (nameIn) {
    try { await api('PUT', `source-recipes/${nameIn.closest('[data-recipe]').dataset.recipe}`, { name: nameIn.value }); toast('Renamed'); }
    catch (err) { toast(err.message, true); loadRecipesCard(); }
  }
  if (file?.files[0]) {
    try {
      const r = await api('POST', 'source-recipes/import', { text: await file.files[0].text() });
      toast(`Imported: ${r.added.length} new, ${r.updated.length} merged${r.skipped ? `, ${r.skipped} skipped` : ''}`);
    } catch (err) { toast(err.message, true); }
    file.value = ''; loadRecipesCard();
  }
});
document.addEventListener('click', async e => {
  const undo = e.target.closest('[data-recipe-undo]');
  if (undo) {
    try { await api('POST', `source-recipes/${undo.closest('[data-recipe]').dataset.recipe}/undo`); toast('Undone'); } catch (err) { toast(err.message, true); }
    return loadRecipesCard();
  }
  const del = e.target.closest('[data-recipe-delete]');
  if (!del) return;
  const li = del.closest('[data-recipe]'), name = li.querySelector('[data-recipe-name]').value;
  if (!confirm(`Delete the recipe "${name}"? Pages from that site will be read without remembered sections.`)) return;
  try { await api('DELETE', `source-recipes/${li.dataset.recipe}`); toast('Recipe deleted'); loadRecipesCard(); }
  catch (err) { toast(err.message, true); }
});

/* Settings › Starter compounds: what the last update of library/seed.json changed, and deleted ones to restore. */
async function loadSeedCard() {
  const box = $('#seed-card');
  if (!box) return;
  try {
    const s = await api('GET', 'seed'), r = s.report;
    const label = f => (SCHEMAS.compounds.fields.find(x => x.k === f)?.label) || f.replace(/_/g, ' ');
    const fields = list => list.map(label).join(', ');
    const line = (cls, text, items, fmt) => items?.length ? `<div class="small" style="margin-top:6px"><span class="badge ${cls}">${text}</span> ${items.map(fmt).join(' · ')}</div>` : '';
    box.innerHTML = `<div class="card-head"><h2>Starter compounds</h2></div>
      <p class="muted small">The app comes with ${s.count} established compound${s.count === 1 ? '' : 's'} (approved labels and clinical trials, with sources).
        Every database gets them, and app updates can improve them: fields you never edited are updated, and fields you changed are always kept.</p>
      ${s.error ? `<p class="pi-warn small">${esc(s.error)}</p>` : ''}
      ${r ? `<p class="small" style="margin-top:8px"><strong>Last update</strong> ${esc(fmtDateTime(r.at))}</p>
        ${line('ok', 'Added', r.added, n => esc(n))}
        ${line('ok', 'Linked to yours', r.linked, x => `${esc(x.name)}${x.fields.length ? ` <span class="muted">(filled in: ${esc(fields(x.fields))})</span>` : ''}`)}
        ${line('ok', 'Updated', r.updated, x => `${esc(x.name)} <span class="muted">(${esc(fields(x.fields))})</span>`)}
        ${line('warn', 'Your edits kept', r.kept, x => `${esc(x.name)} <span class="muted">(${esc(fields(x.fields))})</span>`)}` : ''}
      ${s.hidden.length ? `<p class="small" style="margin-top:10px"><strong>Deleted by you</strong> (not added again)</p>
        <div class="choice">${s.hidden.map(h => `<button class="btn sm" data-seed-restore="${esc(h.seed_id)}">Restore ${esc(h.name)}</button>`).join('')}</div>` : ''}`;
  } catch (err) { box.innerHTML = `<p class="muted small">${esc(err.message)}</p>`; }
}
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-seed-restore]');
  if (!b) return;
  try { await api('POST', 'seed/restore', { seed_id: b.dataset.seedRestore }); toast('Restored'); state.cache = {}; loadSeedCard(); }
  catch (err) { toast(err.message, true); }
});

/* ======================================================================= demo mode */
function showDemoBanner(s) {
  const box = $('#demo-banner');
  box.hidden = !s?.demo;
  box.innerHTML = s?.demo ? '<strong>Demo mode</strong> · Orders, inventory, protocols, doses, metrics and suppliers are random sample data. Nothing you change is saved.' : '';
  document.title = s?.demo ? 'Peptide Tracker (demo)' : 'Peptide Tracker';
}

/* ======================================================================= version notice */
function showUpgradeNotice(s) {
  const box = $('#notice'), n = s?.upgrade_notice;
  $('.brand')?.setAttribute('title', `Peptide Tracker ${s?.app_version || ''}`);
  if (s?.restart_needed) {  // updated on disk (git pull) but the old copy is still running
    box.innerHTML = `<div class="notice-inner"><div><strong>Restart Peptide Tracker to finish updating.</strong>
      Version ${esc(s.installed_version)} is installed, but the copy that's running is still ${esc(s.app_version)}, so new features won't work yet.
      Close the Peptide Tracker window (or press Ctrl+C in it), start <code>run.bat</code> again, then reload this page.
      Your database is backed up when it starts.</div></div>`;
    box.hidden = false; return;
  }
  if (!n) { box.hidden = true; box.innerHTML = ''; return; }
  const head = n.downgrade
    ? `This database was last opened by a newer version (${esc(n.from)}) than this one (${esc(n.to)}).`
    : `Peptide Tracker was updated to version ${esc(n.to)}${n.from ? ` from ${esc(n.from)}` : ''}.`;
  const schema = n.schema_from < n.schema_to ? ` The database structure was upgraded (${esc(n.schema_from)} → ${esc(n.schema_to)}).` : '';
  box.innerHTML = `<div class="notice-inner"><div><strong>New version detected.</strong> ${head}${schema}
      Your database was backed up first:<br><code>${esc(n.backup)}</code>
      ${n.changes?.length ? `<ul>${n.changes.map(c => `<li><strong>${esc(c.version)}</strong>: ${esc(c.text)}</li>`).join('')}</ul>` : ''}
      <span class="small">Backups are listed under <a href="#settings">Settings</a>.</span></div>
    <button type="button" class="btn sm" id="notice-dismiss">Dismiss</button></div>`;
  box.hidden = false;
  $('#notice-dismiss').onclick = async () => {
    try { await api('DELETE', 'upgrade-notice'); box.hidden = true; } catch (err) { toast(err.message, true); }
  };
}

/* ======================================================================= boot */
function applyTheme(t) { if (t) document.documentElement.dataset.theme = t; else delete document.documentElement.dataset.theme; }
async function init() {
  applyTheme(store.get('theme', null));
  $('#theme-toggle').addEventListener('click', () => {
    const cur = document.documentElement.dataset.theme;
    const dark = cur ? cur === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
    applyTheme(dark ? 'light' : 'dark'); store.set('theme', dark ? 'light' : 'dark');
  });
  $('#quick-dose').addEventListener('click', () => {
    if (!state.configured) return toast('Choose a database first', true);
    openForm('doses', null).catch(err => toast(err.message, true));
  });
  document.querySelectorAll('.tabs button').forEach(b => b.addEventListener('click', () => { location.hash = b.dataset.tab; }));
  try {
    const s = await api('GET', 'state');
    state.configured = s.configured;
    state.iconEmoji = s.icon_emoji || {};
    state.demo = !!s.demo;
    showDemoBanner(s);
    showUpgradeNotice(s);
  } catch { /* server down */ }
  window.addEventListener('hashchange', route);
  route();
  checkBuyReminders();
  setInterval(checkBuyReminders, 30 * 60 * 1000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) checkBuyReminders(); });
}
init();
