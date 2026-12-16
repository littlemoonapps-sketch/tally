// Motorul de calcul. Fără acces la ecran sau la stocare, ca să poată fi testat separat.
// Toate sumele sunt numere întregi, în bani. Procentele sunt în sutimi de procent (30% = 3000).

export const SCHEMA = 1;

/* ───────── date calendaristice (text „AAAA-LL-ZZ”, fără fus orar) ───────── */

const pad = (n) => String(n).padStart(2, '0');
export const LUNI = ['ianuarie', 'februarie', 'martie', 'aprilie', 'mai', 'iunie', 'iulie', 'august', 'septembrie', 'octombrie', 'noiembrie', 'decembrie'];
export const LUNI_SCURT = ['ian', 'feb', 'mar', 'apr', 'mai', 'iun', 'iul', 'aug', 'sep', 'oct', 'nov', 'dec'];

export const todayISO = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const monthOf = (iso) => iso.slice(0, 7);
export const daysInMonth = (ym) => { const [y, m] = ym.split('-').map(Number); return new Date(Date.UTC(y, m, 0)).getUTCDate(); };
export const firstDay = (ym) => `${ym}-01`;
export const lastDay = (ym) => `${ym}-${pad(daysInMonth(ym))}`;
export const addMonths = (ym, n) => {
  const [y, m] = ym.split('-').map(Number);
  const t = y * 12 + (m - 1) + n;
  return `${String(Math.floor(t / 12)).padStart(4, '0')}-${pad((t % 12) + 1)}`;
};
export const addDays = (iso, n) => {
  const [y, m, d] = iso.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, d + n));
  return `${String(t.getUTCFullYear()).padStart(4, '0')}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`;
};
export const daysBetween = (a, b) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 864e5);
export const isDate = (s) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && addDays(s, 0) === s;
export const isMonth = (s) => typeof s === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(s);
export const monthsBetween = (from, to) => { const out = []; for (let m = monthOf(from); m <= monthOf(to); m = addMonths(m, 1)) out.push(m); return out; };

/* ───────── afișare ───────── */

export function fmtLei(bani) {
  const neg = bani < 0; const a = Math.abs(bani);
  const int = String(Math.floor(a / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${neg ? '−' : ''}${int},${pad(a % 100)}`;
}
export const fmtBp = (bp) => { const s = (bp / 100).toFixed(2).replace(/\.?0+$/, ''); return `${s.replace('.', ',')}%`; };
export const fmtDate = (iso) => { const [y, m, d] = iso.split('-'); return `${d}.${m}.${y}`; };
export const fmtMonth = (ym) => `${LUNI[+ym.slice(5) - 1]} ${ym.slice(0, 4)}`;
export const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

/* ───────── citirea sumelor: 1250 / 1.250 / 1.250,5 / 1250.50 / 1,250.50 ───────── */

export function parseLei(text) {
  const s = String(text ?? '').replace(/[\s  ]|lei|ron/gi, '');
  if (!/^[\d.,]+$/.test(s) || !/\d/.test(s)) return null;
  const dots = s.split('.').length - 1; const commas = s.split(',').length - 1;
  let dec = -1;
  if (dots && commas) dec = Math.max(s.lastIndexOf('.'), s.lastIndexOf(','));
  else if (dots + commas === 1) {
    const i = Math.max(s.indexOf('.'), s.indexOf(','));
    const groups = s.length - i - 1 === 3 && /^[1-9]\d{0,2}$/.test(s.slice(0, i));
    if (!groups) dec = i; // „1.250” = o mie două sute cincizeci; „1.25” = un leu și 25 de bani
  }
  const whole = dec < 0 ? s : s.slice(0, dec);
  const frac = dec < 0 ? '' : s.slice(dec + 1);
  if (!/^\d{0,2}$/.test(frac)) return null;
  if (!/^\d*$/.test(whole) && !/^\d{1,3}(\.\d{3})+$/.test(whole) && !/^\d{1,3}(,\d{3})+$/.test(whole)) return null;
  const digits = whole.replace(/[.,]/g, '');
  if (digits.length > 9) return null;
  return Number(digits || 0) * 100 + Number((frac + '00').slice(0, 2));
}

export function parsePercent(text) {
  const s = String(text ?? '').replace(/[\s% ]/g, '').replace(',', '.');
  if (!/^\d{1,3}(\.\d{0,2})?$/.test(s)) return null;
  const [i, f = ''] = s.split('.');
  const bp = Number(i) * 100 + Number((f + '00').slice(0, 2));
  return bp > 0 && bp <= 10000 ? bp : null;
}

/* ───────── reguli în timp ───────── */

// rules: [{ from: null | „AAAA-LL-ZZ”, bp, lab }]   prima are mereu from = null
export function ruleAt(account, date) {
  let r = account.rules[0];
  for (const x of account.rules) if (x.from === null || x.from <= date) r = x;
  return r;
}
// billing: [{ from: null | „AAAA-LL”, cabinet, form }]   se schimbă doar pe luni întregi
export function billingAt(account, ym) {
  let r = account.billing[0];
  for (const x of account.billing) if (x.from === null || x.from <= ym) r = x;
  return r;
}

const sameRule = (a, b) => a.bp === b.bp && a.lab === b.lab;
const sameBill = (a, b) => a.cabinet === b.cabinet && a.form === b.form;
function applyFrom(list, next, from, same) {
  const kept = from === null ? [] : list.filter((x) => x.from === null || x.from < from);
  const out = [...kept, { ...next, from: kept.length ? from : null }];
  return out.filter((x, i) => i === 0 || !same(x, out[i - 1]));
}
export const withRule = (account, { bp, lab }, from) => applyFrom(account.rules, { bp, lab }, from, sameRule);
export const withBilling = (account, { cabinet, form }, from) => applyFrom(account.billing, { cabinet, form }, from, sameBill);

/* ───────── totaluri ───────── */

export const roundDiv = (num, den) => (num < 0 ? -1 : 1) * Math.floor((2 * Math.abs(num) + den) / (2 * den));

// Suma cuvenită se adună exact (bani × sutimi de procent) și se rotunjește o singură dată,
// la totalul lunar al contului. Perioadele mai lungi adună totaluri lunare deja rotunjite,
// ca rapoartele să bată la ban cu facturile.
export function accountMonths(state, account, from, to) {
  const map = new Map();
  for (const p of state.payments) {
    if (p.accountId !== account.id || p.date < from || p.date > to) continue;
    const ym = monthOf(p.date);
    let m = map.get(ym);
    if (!m) map.set(ym, (m = { month: ym, gross: 0, lab: 0, num: 0, count: 0, rates: new Set() }));
    const r = ruleAt(account, p.date);
    const lab = r.lab ? p.lab || 0 : 0;
    m.gross += p.amount; m.lab += lab; m.num += (p.amount - lab) * r.bp; m.count += 1; m.rates.add(r.bp);
  }
  for (const m of map.values()) m.due = roundDiv(m.num, 10000);
  return map;
}

export function accountTotal(state, account, from, to) {
  const months = accountMonths(state, account, from, to);
  const t = { account, months, gross: 0, lab: 0, due: 0, count: 0, rates: [] };
  const rates = new Set();
  for (const key of [...months.keys()].sort()) {
    const m = months.get(key);
    t.gross += m.gross; t.lab += m.lab; t.due += m.due; t.count += m.count;
    m.rates.forEach((r) => rates.add(r));
  }
  t.rates = [...rates];
  return t;
}

export function periodTotals(state, from, to, scope = 'all') {
  const accounts = (scope === 'all' ? state.accounts : state.accounts.filter((a) => a.id === scope))
    .map((a) => accountTotal(state, a, from, to));
  const sum = (k) => accounts.reduce((s, t) => s + t[k], 0);
  const byMonth = new Map();
  for (const t of accounts) for (const m of t.months.values()) {
    const b = byMonth.get(m.month) || { month: m.month, gross: 0, lab: 0, due: 0 };
    b.gross += m.gross; b.lab += m.lab; b.due += m.due; byMonth.set(m.month, b);
  }
  return { from, to, accounts, byMonth, gross: sum('gross'), lab: sum('lab'), due: sum('due'), count: sum('count') };
}

// Ponderi care adună exact 100,0%
export function shares(values) {
  const total = values.reduce((a, b) => a + b, 0);
  if (total <= 0) return values.map(() => 0);
  const raw = values.map((v) => (v * 1000) / total);
  const out = raw.map(Math.floor);
  let left = 1000 - out.reduce((a, b) => a + b, 0);
  raw.map((v, i) => [v - out[i], i]).sort((a, b) => b[0] - a[0]).forEach(([, i]) => { if (left > 0) { out[i] += 1; left -= 1; } });
  return out; // zecimi de procent
}

/* ───────── perioade pentru rapoarte ───────── */

export function periodRange(p) {
  if (p.mode === 'luna') return { from: firstDay(p.anchor), to: lastDay(p.anchor), label: cap(fmtMonth(p.anchor)) };
  if (p.mode === 'trim') {
    const y = p.anchor.slice(0, 4); const q = Math.floor((+p.anchor.slice(5) - 1) / 3);
    return { from: firstDay(`${y}-${pad(q * 3 + 1)}`), to: lastDay(`${y}-${pad(q * 3 + 3)}`), label: `Trimestrul ${q + 1}, ${y}` };
  }
  if (p.mode === 'an') { const y = p.anchor.slice(0, 4); return { from: `${y}-01-01`, to: `${y}-12-31`, label: `Anul ${y}` }; }
  return { from: p.from, to: p.to, label: `${fmtDate(p.from)} – ${fmtDate(p.to)}` };
}
export function previousPeriod(p) {
  if (p.mode === 'interval') {
    if (p.from === firstDay(monthOf(p.from)) && p.to === lastDay(monthOf(p.to))) { // luni întregi: se compară cu tot atâtea luni întregi
      const k = monthsBetween(p.from, p.to).length;
      return { ...p, from: firstDay(addMonths(monthOf(p.from), -k)), to: lastDay(addMonths(monthOf(p.to), -k)) };
    }
    const n = daysBetween(p.from, p.to) + 1;
    return { ...p, from: addDays(p.from, -n), to: addDays(p.from, -1) };
  }
  return { ...p, anchor: addMonths(p.anchor, p.mode === 'luna' ? -1 : p.mode === 'trim' ? -3 : -12) };
}

/* ───────── facturi: formă de facturare + cabinet, cash și card împreună ───────── */

const norm = (s) => String(s || '').trim().replace(/\s+/g, ' ').toLocaleLowerCase('ro');
export function groupKey(account, ym) {
  const b = billingAt(account, ym);
  return JSON.stringify(b.cabinet ? [b.form, 'c', norm(b.cabinet)] : [b.form, 'a', account.id]);
}
const FORM_ORDER = { SRL: 0, PFI: 1, '': 2 };

export function invoiceGroups(state, ym) {
  const groups = new Map();
  for (const a of state.accounts) {
    const t = accountTotal(state, a, firstDay(ym), lastDay(ym));
    const key = groupKey(a, ym);
    const invoice = state.invoices.find((i) => i.month === ym && i.key === key);
    if (!t.count && !invoice) continue;
    const b = billingAt(a, ym);
    let g = groups.get(key);
    if (!g) groups.set(key, (g = { key, month: ym, form: b.form, label: b.cabinet || a.name, hasCabinet: !!b.cabinet, items: [], gross: 0, lab: 0, due: 0, invoice: invoice || null }));
    if (t.count) { g.items.push(t); g.gross += t.gross; g.lab += t.lab; g.due += t.due; }
  }
  return [...groups.values()]
    .filter((g) => g.items.length || g.invoice)
    .map((g) => ({ ...g, status: g.invoice ? g.invoice.status : 'de-facturat', changed: !!g.invoice && g.invoice.amount !== g.due }))
    .sort((a, b) => FORM_ORDER[a.form] - FORM_ORDER[b.form] || a.label.localeCompare(b.label, 'ro', { numeric: true }));
}

// Ce a rămas nefacturat sau neîncasat în lunile de dinainte de `before`
export function openMonths(state, before, except) {
  const months = [...new Set(state.payments.map((p) => monthOf(p.date)))].filter((m) => m < before && m !== except).sort().reverse();
  return months.map((month) => {
    const r = { month, toInvoice: 0, toCollect: 0 };
    for (const g of invoiceGroups(state, month)) {
      if (g.status === 'de-facturat') r.toInvoice += g.due;
      else if (g.status === 'facturat') r.toCollect += g.invoice.amount;
    }
    return r;
  }).filter((r) => r.toInvoice || r.toCollect);
}

/* ───────── blocarea lunilor ───────── */

export const isLocked = (state, ym) => !!state.locks[ym];
// Lunile blocate pe care le-ar atinge o schimbare de regulă începând cu `from` (dată, lună sau null)
export function lockedTouched(state, accountId, from) {
  const out = new Set();
  for (const p of state.payments) {
    if (p.accountId !== accountId || !isLocked(state, monthOf(p.date))) continue;
    if (from === null || (from.length === 7 ? monthOf(p.date) : p.date) >= from) out.add(monthOf(p.date));
  }
  return [...out].sort();
}

// După mutarea unui cont la alt cabinet/formă, statusul facturii îl urmează dacă vechiul grup a rămas gol
export function moveInvoices(before, after, accountId) {
  const oldA = before.accounts.find((a) => a.id === accountId); const newA = after.accounts.find((a) => a.id === accountId);
  return after.invoices.map((inv) => {
    if (groupKey(oldA, inv.month) !== inv.key) return inv;
    const target = groupKey(newA, inv.month);
    if (target === inv.key) return inv;
    if (after.accounts.some((a) => groupKey(a, inv.month) === inv.key)) return inv;
    if (after.invoices.some((i) => i.month === inv.month && i.key === target)) return inv;
    return { ...inv, key: target };
  });
}

/* ───────── verificarea datelor (la pornire și la import) ───────── */

export const emptyState = () => ({ schema: SCHEMA, rev: 0, accounts: [], payments: [], invoices: [], locks: {}, settings: { theme: 'auto', lastBackup: null, snooze: null, firstReal: null, lastAccount: null } });

export function validate(s) {
  const bad = (m) => { throw new Error(m); };
  if (!s || typeof s !== 'object') bad('fișierul nu conține date din această aplicație');
  if (!Number.isInteger(s.schema) || !Array.isArray(s.accounts) || !Array.isArray(s.payments)) bad('fișierul nu conține date din această aplicație');
  if (s.schema > SCHEMA) bad('copia a fost făcută cu o versiune mai nouă a aplicației. Actualizează aplicația și încearcă din nou');
  const int = (n, min, max) => Number.isSafeInteger(n) && n >= min && n <= max;
  const str = (x, max) => typeof x === 'string' && x.length <= max;
  const ids = new Set();
  const accounts = s.accounts.map((a) => {
    if (!a || !str(a.id, 60) || !a.id || ids.has(a.id) || !str(a.name, 80) || !a.name.trim()) bad('un cont din fișier este incomplet');
    ids.add(a.id);
    const rules = a.rules; const billing = a.billing;
    if (!Array.isArray(rules) || !rules.length || !rules.every((r, i) => int(r.bp, 1, 10000) && (i === 0 ? r.from === null : isDate(r.from) && (i === 1 || r.from > rules[i - 1].from)))) bad(`procentele contului „${a.name}” nu sunt valide`);
    if (!Array.isArray(billing) || !billing.length || !billing.every((b, i) => str(b.cabinet, 80) && b.form in FORM_ORDER && (i === 0 ? b.from === null : isMonth(b.from) && (i === 1 || b.from > billing[i - 1].from)))) bad(`datele de facturare ale contului „${a.name}” nu sunt valide`);
    return {
      id: a.id, name: a.name.trim(), active: a.active !== false, ...(/^#[0-9a-f]{6}$/i.test(a.color) ? { color: a.color } : {}), ...(a.demo ? { demo: true } : {}),
      rules: rules.map((r) => ({ from: r.from, bp: r.bp, lab: !!r.lab })),
      billing: billing.map((b) => ({ from: b.from, cabinet: b.cabinet.trim(), form: b.form })),
    };
  });
  const pids = new Set();
  const payments = s.payments.map((p) => {
    if (!p || !str(p.id, 60) || !p.id || pids.has(p.id) || !ids.has(p.accountId) || !isDate(p.date) || !int(p.amount, 1, 99999999999) || !int(p.lab ?? 0, 0, p.amount)) bad('o încasare din fișier este incompletă');
    pids.add(p.id);
    return { id: p.id, accountId: p.accountId, date: p.date, amount: p.amount, lab: p.lab ?? 0, patient: str(p.patient, 120) ? p.patient : '', procedure: str(p.procedure, 120) ? p.procedure : '', note: str(p.note, 500) ? p.note : '', at: Number(p.at) || 0, ...(p.demo ? { demo: true } : {}) };
  });
  const invoices = (Array.isArray(s.invoices) ? s.invoices : []).filter((i) => i && isMonth(i.month) && str(i.key, 300) && ['facturat', 'incasat'].includes(i.status) && int(i.amount, 0, 1e13))
    .map((i) => ({ month: i.month, key: i.key, status: i.status, amount: i.amount, invoicedAt: isDate(i.invoicedAt) ? i.invoicedAt : null, paidAt: isDate(i.paidAt) ? i.paidAt : null, ...(i.demo ? { demo: true } : {}) }));
  const locks = {};
  for (const [m, v] of Object.entries(s.locks || {})) if (isMonth(m) && v) locks[m] = v.demo ? { demo: true } : {};
  const set = s.settings || {};
  return {
    schema: SCHEMA, rev: Number.isInteger(s.rev) ? s.rev : 0, accounts, payments, invoices, locks,
    settings: {
      theme: ['auto', 'light', 'dark'].includes(set.theme) ? set.theme : 'auto',
      lastBackup: isDate(set.lastBackup) ? set.lastBackup : null, snooze: isDate(set.snooze) ? set.snooze : null,
      firstReal: isDate(set.firstReal) ? set.firstReal : null, lastAccount: ids.has(set.lastAccount) ? set.lastAccount : null,
    },
  };
}

/* ───────── date demo ───────── */

export function demoState(today) {
  const now = monthOf(today); const s = emptyState();
  const acc = (id, name, bp, lab, cabinet, form) => ({ id, name, active: true, demo: true, rules: [{ from: null, bp, lab }], billing: [{ from: null, cabinet, form }] });
  s.accounts = [
    acc('demo-1', 'Cabinet 1 cash', 3000, false, 'Cabinet 1', 'SRL'),
    acc('demo-2', 'Cabinet 1 card', 2800, false, 'Cabinet 1', 'SRL'),
    acc('demo-3', 'Cabinet 2 card', 2800, true, 'Cabinet 2', 'PFI'),
  ];
  let n = 0;
  const add = (back, acct, day, lei, lab = 0, procedure = '', patient = '') => {
    const ym = addMonths(now, -back); let date = `${ym}-${pad(Math.min(day, daysInMonth(ym)))}`; if (date > today) date = today;
    s.payments.push({ id: `demo-p${++n}`, accountId: `demo-${acct}`, date, amount: lei * 100, lab: lab * 100, patient, procedure, note: '', at: n, demo: true });
  };
  add(0, 1, 3, 800); add(0, 1, 10, 450, 0, 'detartraj', 'Ana P.');
  add(0, 2, 4, 1200); add(0, 2, 11, 800, 0, 'obturație', 'Mihai R.');
  add(0, 3, 9, 2000, 500, 'coroană ceramică', 'Elena D.');
  const past = [[1, 1900, 2600, 2400, 600], [2, 1500, 2100, 1800, 350], [3, 1700, 1650, 2900, 900], [4, 900, 1200, 1100, 0], [5, 1350, 1900, 1600, 400]];
  for (const [b, x, y, z, lab] of past) {
    add(b, 1, 6, Math.round(x * 0.4)); add(b, 1, 19, x - Math.round(x * 0.4));
    add(b, 2, 8, Math.round(y * 0.55)); add(b, 2, 22, y - Math.round(y * 0.55));
    add(b, 3, 14, z, lab);
  }
  for (const [b] of past) {
    const month = addMonths(now, -b);
    for (const g of invoiceGroups(s, month)) {
      const paid = b > 1 || g.form === 'SRL';
      s.invoices.push({ month, key: g.key, status: paid ? 'incasat' : 'facturat', amount: g.due, invoicedAt: firstDay(addMonths(month, 1)), paidAt: paid ? today : null, demo: true });
    }
    if (b > 1) s.locks[month] = { demo: true };
  }
  return s;
}

export function removeDemo(state) {
  const payments = state.payments.filter((p) => !p.demo);
  const used = new Set(payments.map((p) => p.accountId));
  const accounts = state.accounts.filter((a) => !a.demo || used.has(a.id)).map(({ demo, ...a }) => a);
  const months = new Set(payments.map((p) => monthOf(p.date))); // o lună rămasă goală nu are de ce să fie blocată
  const locks = Object.fromEntries(Object.entries(state.locks).filter(([m, v]) => !v.demo && months.has(m)));
  const ids = new Set(accounts.map((a) => a.id));
  return { ...state, accounts, payments, invoices: state.invoices.filter((i) => !i.demo), locks, settings: { ...state.settings, lastAccount: ids.has(state.settings.lastAccount) ? state.settings.lastAccount : null } };
}
export const hasDemo = (s) => s.accounts.some((a) => a.demo) || s.payments.some((p) => p.demo);
