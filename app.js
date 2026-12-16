import * as C from './calc.js';
import * as St from './store.js';
import * as Face from './faceid.js';
import { cleanCode, newRecoveryCode } from './vault.js';

const APP = 'Tally';
const VERSION = '1.2.1';
const { fmtLei, fmtBp, fmtDate, fmtMonth, cap } = C;

/* ───────── stare ───────── */

let S = null;                       // datele salvate
let today = C.todayISO();
const ui = {
  view: 'acasa', tab: 'all', month: C.monthOf(today),
  rep: { mode: 'luna', anchor: C.monthOf(today), from: C.firstDay(C.monthOf(today)), to: today, scope: 'all', bar: null },
  reorder: false, update: null, installEvent: null, installHidden: false, recentDate: null,
};
let sheet = null;                   // fereastra deschisă acum: { name, data }
const shown = new Map();            // ultima sumă afișată, pentru animația cifrelor

const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`);
const plural = (n, one, many) => (n === 1 ? `1 ${one}` : `${n} ${n === 0 || (n % 100 > 0 && n % 100 < 20) ? '' : 'de '}${many}`);
const account = (id) => S.accounts.find((a) => a.id === id);
const activeAccounts = () => S.accounts.filter((a) => a.active);
const listRo = (a) => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} și ${a.at(-1)}`);
const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const isAndroid = /Android/.test(navigator.userAgent);

// Orice modificare trece pe aici: schimbă, salvează, reafișează. Întoarce starea dinainte, pentru „Anulează”.
function commit(next, { undo, text, action } = {}) {
  const before = S;
  next.rev = Math.max(before?.rev || 0, next.rev || 0) + 1;
  S = next;
  St.save(S).catch(() => toast('Nu s-a putut salva. Verifică spațiul liber de pe telefon.'));
  render();
  if (text) toast(text, undo ? { label: 'Anulează', run: () => commit({ ...before, rev: S.rev }) } : action);
}
const change = (fn) => { const n = structuredClone(S); fn(n); return n; };

/* ───────── pictograme ───────── */

const I = (() => {
  const s = (d, w = 24) => `<svg viewBox="0 0 24 24" width="${w}" height="${w}" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  return {
    acasa: s('<path d="M4 11.2 12 4.5l8 6.7V19a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 19z"/><path d="M9.6 20.3v-5.6h4.8v5.6"/>'),
    facturi: s('<path d="M6 3.8h12v16.6l-2.4-1.5-2.4 1.5-2.4-1.5-2.4 1.5L6 18.9z"/><path d="M9.3 8.6h5.4M9.3 12.4h5.4"/>'),
    rapoarte: s('<path d="M5 20v-6.5M12 20V4.5M19 20v-10"/>'),
    setari: s('<path d="M4 7.5h8.2M17.8 7.5H20M4 16.5h2.2M11.8 16.5H20"/><circle cx="15" cy="7.5" r="2.6"/><circle cx="9" cy="16.5" r="2.6"/>'),
    left: s('<path d="m14.5 5.5-6.5 6.5 6.5 6.5"/>'), right: s('<path d="m9.5 5.5 6.5 6.5-6.5 6.5"/>'),
    up: s('<path d="M12 19V5.5M6 11.3l6-5.8 6 5.8"/>', 20), down: s('<path d="M12 5v13.5M6 12.7l6 5.8 6-5.8"/>', 20),
    plus: s('<path d="M12 5v14M5 12h14"/>'), close: s('<path d="m6.5 6.5 11 11M17.5 6.5l-11 11"/>'),
    lock: s('<rect x="5" y="10.5" width="14" height="9.5" rx="2.4"/><path d="M8.2 10.3V7.8a3.8 3.8 0 0 1 7.6 0v2.5"/>', 20),
    copy: s('<rect x="8.5" y="8.5" width="11.5" height="11.5" rx="2.6"/><path d="M15.5 5.6A2 2 0 0 0 13.6 4H6.4A2.4 2.4 0 0 0 4 6.4v7.2a2 2 0 0 0 1.6 1.9"/>', 20),
    send: s('<path d="M12 15V4.2M7.6 8.3 12 4l4.4 4.3"/><path d="M5 13.5v4.3A2.2 2.2 0 0 0 7.2 20h9.6a2.2 2.2 0 0 0 2.2-2.2v-4.3"/>', 20),
    check: s('<path d="m5.5 12.6 4.2 4.2 8.8-9.4"/>', 18),
    back: s('<path d="M9 5.5h9.2A1.8 1.8 0 0 1 20 7.3v9.4a1.8 1.8 0 0 1-1.8 1.8H9L3.5 12z"/><path d="m11 9.5 5 5M16 9.5l-5 5"/>', 26),
    trash: s('<path d="M5 7h14M9.5 6.8V5.2c0-.7.5-1.2 1.2-1.2h2.6c.7 0 1.2.5 1.2 1.2v1.6M7 7l.8 11.4a1.7 1.7 0 0 0 1.7 1.6h5a1.7 1.7 0 0 0 1.7-1.6L17 7"/>', 20),
  };
})();

/* ───────── bucăți de ecran ───────── */

const btn = (act, label, cls = '', extra = '') => `<button type="button" class="btn ${cls}" data-act="${act}" ${extra}>${label}</button>`;
const lei = (b) => `<span class="num">${fmtLei(b)}</span> lei`;

function bigSum(key, bani) {
  const t = fmtLei(bani);
  const em = [...t].reduce((w, c) => w + (/\d/.test(c) ? 0.585 : 0.24), 0) + 0.95;
  return `<p class="big" style="--em:${em.toFixed(2)}" aria-label="${t} lei"><span data-count="${esc(key)}" data-to="${bani}">${t}</span><small aria-hidden="true">lei</small></p>`;
}

function monthBar(month, act, { locked = false, label, atEnd } = {}) {
  const now = C.monthOf(today);
  return `<div class="monthbar"><h2>${esc(label || cap(fmtMonth(month)))}${locked ? `<span class="lockmark" title="Lună blocată">${I.lock}<span class="sr">blocată</span></span>` : ''}</h2>
    ${month !== now && !label ? `<button type="button" class="link" data-act="${act}" data-to="now" aria-label="Luna curentă">Azi</button>` : ''}
    <button type="button" class="icon" data-act="${act}" data-to="-1" aria-label="Înapoi">${I.left}</button>
    <button type="button" class="icon" data-act="${act}" data-to="1" aria-label="Înainte" ${atEnd ? 'disabled' : ''}>${I.right}</button></div>`;
}

// Bara: toată încasarea este 100%, partea plină este suma cuvenită, dungile sunt laboratorul
function shareBar({ gross, due, lab, label }) {
  const p = gross ? (due / gross) * 100 : 0; const l = gross ? (lab / gross) * 100 : 0;
  const avail = Math.min(innerWidth, 520) - 40; const inside = label && (avail * p) / 100 > label.length * 11 + 26;
  return `<div class="sharebar" role="img" aria-label="${gross ? `Suma ta este ${(p).toFixed(1).replace('.', ',')}% din încasări` : 'Fără încasări'}">
    <i class="mine" style="width:${p}%">${inside ? `<b>${esc(label)}</b>` : ''}</i>${label && !inside ? `<b class="out">${esc(label)}</b>` : ''}${l ? `<i class="lab" style="width:${l}%"></i>` : ''}</div>`;
}

const ratesText = (a, rates, month) => {
  if (rates.length > 1) return rates.map(fmtBp).join(' / ');
  if (rates.length === 1) return fmtBp(rates[0]);
  return fmtBp(C.ruleAt(a, month === C.monthOf(today) ? today : C.lastDay(month)).bp);
};

function banner() {
  const s = S.settings;
  if (!standalone() && !ui.installHidden && (isIOS || isAndroid || ui.installEvent)) {
    return `<aside class="note"><p><strong>Instalează aplicația întâi.</strong> ${isIOS ? 'Pe iPhone, datele introduse în Safari nu trec în aplicația instalată.' : 'O vei avea pe ecranul principal și va merge și fără internet.'}</p>
      <div class="row">${btn('install', ui.installEvent ? 'Instalează' : 'Arată-mi cum', 'small solid')}${btn('install-hide', 'Mai târziu', 'small')}</div></aside>`;
  }
  if (C.hasDemo(S)) return `<aside class="note flat"><p>Sunt date demo.</p>${btn('demo-clear', 'Șterge datele demo', 'small solid')}</aside>`;
  const since = s.lastBackup && (!s.firstReal || s.lastBackup > s.firstReal) ? s.lastBackup : s.firstReal;
  if (since && C.daysBetween(since, today) >= 30 && !(s.snooze && s.snooze > today)) {
    return `<aside class="note"><p>${s.lastBackup ? `Ultima copie de siguranță e din ${fmtDate(s.lastBackup)}.` : 'Nu ai făcut încă nicio copie de siguranță.'} Datele sunt doar pe acest telefon.</p>
      <div class="row">${btn('backup', 'Salvează o copie', 'small solid')}${btn('backup-snooze', 'Mai târziu', 'small')}</div></aside>`;
  }
  return '';
}

/* ───────── Acasă ───────── */

function viewHome() {
  const act = activeAccounts();
  if (!S.accounts.length) {
    return `<header class="plain"><h1>${APP}</h1></header><div class="empty first"><h2>Adaugă primul cont</h2><p>Un cont e un loc din care primești bani, cu procentul lui. De exemplu „Cabinet 1 cash”, cu 30%.</p>${btn('account-new', 'Adaugă un cont', 'solid')}<button type="button" class="link" data-act="restore">Am o copie de siguranță</button></div>${banner()}`;
  }
  if (ui.tab !== 'all' && !act.some((a) => a.id === ui.tab)) ui.tab = 'all';
  const from = C.firstDay(ui.month); const to = C.lastDay(ui.month); const locked = C.isLocked(S, ui.month);
  const monthName = C.LUNI[+ui.month.slice(5) - 1]; const bar = monthBar(ui.month, 'month', { locked });

  if (ui.tab === 'all') {
    const t = C.periodTotals(S, from, to);
    const off = t.accounts.filter((x) => !x.account.active && x.count); const offDue = off.reduce((n, x) => n + x.due, 0); const offGross = off.reduce((n, x) => n + x.gross, 0);
    const cards = t.accounts.filter((x) => x.account.active).map((x) => `<li class="acct ${x.account.color ? 'colored' : ''}" ${x.account.color ? `style="--c:${esc(x.account.color)}"` : ''}><button type="button" class="open" data-act="tab" data-id="${esc(x.account.id)}" aria-label="${esc(x.account.name)}: ${fmtLei(x.due)} lei. Vezi încasările">
        <b>${esc(x.account.name)}</b><span class="due"><span class="num" data-count="card:${esc(x.account.id)}" data-to="${x.due}">${fmtLei(x.due)}</span> <small>lei</small></span><small>${ratesText(x.account, x.rates, ui.month)} din ${fmtLei(x.gross)} lei${x.lab ? `, minus ${fmtLei(x.lab)} lei laborator` : ''}</small></button>
        <button type="button" class="plus" data-act="pay-new" data-id="${esc(x.account.id)}" aria-label="Adaugă o încasare în ${esc(x.account.name)}">${I.plus}</button></li>`).join('');
    return `${bar}${banner()}<section class="hero"><p class="cap">De încasat în ${monthName}</p>${bigSum('home:all', t.due)}<p class="quiet">din încasări totale de <span class="num">${fmtLei(t.gross)} lei</span></p></section>
      <ul class="accts">${cards}</ul>${off.length ? `<p class="quiet offline-acc">Totalul include ${fmtLei(offDue)} lei din conturi dezactivate (încasări de ${fmtLei(offGross)} lei).</p>` : ''}${cards ? '' : '<div class="empty"><p>Toate conturile sunt dezactivate. Le poți activa din Setări.</p></div>'}`;
  }

  const a = account(ui.tab); const t = C.accountTotal(S, a, from, to); const label = ratesText(a, t.rates, ui.month);
  const pays = S.payments.filter((p) => p.accountId === a.id && p.date >= from && p.date <= to).sort((x, y) => y.date.localeCompare(x.date) || y.at - x.at);
  const rows = pays.map((p) => {
    const lab = C.ruleAt(a, p.date).lab && p.lab ? `laborator ${fmtLei(p.lab)} lei` : '';
    const sub = [[p.patient, p.procedure].filter(Boolean).join(', '), lab, p.note].filter(Boolean).map(esc).join('. ');
    return `<li><button type="button" class="line pay" data-act="pay-edit" data-id="${esc(p.id)}" aria-label="Editează încasarea de ${fmtLei(p.amount)} lei din ${fmtDate(p.date)}"><span class="l"><span class="num date">${fmtDate(p.date)}</span>${sub ? `<small>${sub}</small>` : ''}</span><span class="r num">${fmtLei(p.amount)}</span></button></li>`;
  }).join('');
  return `<header class="detail"><button type="button" class="icon" data-act="home" aria-label="Înapoi la toate conturile">${I.left}</button><h1>${esc(a.name)}</h1><button type="button" class="icon" data-act="account-edit" data-id="${esc(a.id)}" aria-label="Setările contului">${I.setari}</button></header>${bar}<section class="hero"><p class="cap">De încasat în ${monthName}</p>${bigSum(`home:${a.id}`, t.due)}${shareBar({ ...t, label })}
    <dl class="facts"><div><dt>Total încasări</dt><dd>${lei(t.gross)}</dd></div>${t.lab ? `<div><dt><i class="sw lab"></i>Laborator, scăzut înainte</dt><dd>${lei(t.lab)}</dd></div>` : ''}<div><dt>Procentul tău</dt><dd class="num">${label}</dd></div></dl></section>
    <section><h3>${pays.length ? `${cap(plural(pays.length, 'încasare', 'încasări'))} în ${monthName}` : `Nicio încasare în ${monthName}`}</h3>${pays.length ? `<ul class="lines">${rows}</ul>` : `<p class="quiet">Apasă „+ Încasare” și scrie suma.</p>`}</section>`;
}

/* ───────── De facturat ───────── */

const STATUS = [['de-facturat', 'De facturat'], ['facturat', 'Facturat'], ['incasat', 'Încasat']];

function viewInvoices() {
  const month = ui.month; const locked = C.isLocked(S, month); const groups = C.invoiceGroups(S, month);
  const by = { 'de-facturat': 0, facturat: 0, incasat: 0 }; let total = 0;
  groups.forEach((g) => { by[g.status] += g.due; total += g.due; });
  const w = (v) => (total ? (v / total) * 100 : 0);
  const open = C.openMonths(S, C.monthOf(today), month);
  const openRows = open.slice(0, 4).map((o) => `<li><button type="button" class="line slim" data-act="month-go" data-month="${o.month}"><span class="l"><b>${cap(fmtMonth(o.month))}</b></span><span class="r">${[o.toInvoice ? `de facturat ${fmtLei(o.toInvoice)}` : '', o.toCollect ? `de încasat ${fmtLei(o.toCollect)}` : ''].filter(Boolean).map((x) => `<span class="num">${x}</span>`).join('')}</span></button></li>`).join('');
  const sections = ['SRL', 'PFI', ''].map((form) => {
    const gs = groups.filter((g) => g.form === form); if (!gs.length) return '';
    const cards = gs.map((g) => `<article class="card">
        <header><h4>${esc(g.label)}</h4><button type="button" class="icon soft" data-act="inv-send" data-key="${esc(g.key)}" aria-label="Trimite raportul pentru ${esc(g.label)}">${I.send}</button></header>
        <div class="sumrow"><p class="mid"><span class="num">${fmtLei(g.due)}</span> <small>lei</small></p>${btn('inv-copy', `${I.copy}Copiază suma`, 'small', `data-sum="${g.due}"`)}</div>
        ${g.items.length ? `<dl class="parts">${g.items.map((t) => `<div><dt>${esc(t.account.name)}</dt><dd><small>${t.rates.map(fmtBp).join(' / ')} din ${fmtLei(t.gross)}${t.lab ? ` minus ${fmtLei(t.lab)}` : ''}</small><span class="num">${fmtLei(t.due)}</span></dd></div>`).join('')}</dl>` : ''}
        <div class="seg" role="radiogroup" aria-label="Status ${esc(g.label)}">${STATUS.map(([v, l]) => `<button type="button" role="radio" aria-checked="${g.status === v}" class="${v}" data-act="inv-status" data-key="${esc(g.key)}" data-status="${v}">${g.status === v && v !== 'de-facturat' ? I.check : ''}${l}</button>`).join('')}</div>
        ${g.invoice ? `<p class="quiet when">${g.invoice.invoicedAt ? `Facturat pe ${fmtDate(g.invoice.invoicedAt)}` : 'Facturat'}${g.status === 'incasat' && g.invoice.paidAt ? `, încasat pe ${fmtDate(g.invoice.paidAt)}` : ''}.</p>` : ''}
        ${g.changed ? `<div class="warn"><p>Ai facturat ${fmtLei(g.invoice.amount)} lei, dar acum suma este ${fmtLei(g.due)} lei.</p>${btn('inv-resync', `Am facturat ${fmtLei(g.due)} lei`, 'small', `data-key="${esc(g.key)}"`)}</div>` : ''}
      </article>`).join('');
    return `<section class="form"><h3><span>${form || 'Fără formă de facturare'}</span>${gs.length > 1 ? `<span class="num">${fmtLei(gs.reduce((s, g) => s + g.due, 0))} lei</span>` : ''}</h3>${!form ? '<p class="quiet">Alege SRL sau PFI la fiecare cont, din Setări.</p>' : ''}${cards}</section>`;
  }).join('');
  return `<header class="plain"><h1>De facturat</h1></header>${monthBar(month, 'month', { locked })}
    <section class="hero"><p class="cap">Suma lunii</p>${bigSum('inv', total)}
      <div class="sharebar status" role="img" aria-label="Stadiul facturilor"><i class="mine" style="width:${w(by.incasat)}%"></i><i class="half" style="width:${w(by.facturat)}%"></i></div>
      <dl class="facts"><div><dt><i class="sw none"></i>De facturat</dt><dd>${lei(by['de-facturat'])}</dd></div><div><dt><i class="sw half"></i>Facturat, neîncasat</dt><dd>${lei(by.facturat)}</dd></div><div><dt><i class="sw mine"></i>Încasat</dt><dd>${lei(by.incasat)}</dd></div></dl></section>
    ${open.length ? `<section><h3>Rămas din alte luni</h3><ul class="lines">${openRows}</ul>${open.length > 4 ? `<p class="quiet">Și încă ${plural(open.length - 4, 'lună', 'luni')} mai vechi.</p>` : ''}</section>` : ''}
    ${sections || `<div class="empty"><p>Nu ai încasări în ${fmtMonth(month)}.</p></div>`}
    ${groups.length || locked ? `<section class="lockbox"><p>${locked ? `<b>${cap(fmtMonth(month))} e blocată.</b> Încasările și procentele ei nu se mai pot schimba. Poți marca în continuare facturile ca încasate.` : 'După ce ai facturat, blochează luna ca să nu fie modificată din greșeală.'}</p>${btn(locked ? 'unlock' : 'lock', locked ? 'Deblochează luna' : `${I.lock}Blochează luna`, locked ? '' : 'solid')}</section>` : ''}`;
}

/* ───────── Rapoarte ───────── */

const monthShort = (ym) => C.LUNI_SCURT[+ym.slice(5) - 1];
const pct1 = (x) => `${Math.abs(x).toFixed(1).replace('.', ',')}%`;

function repState() {
  const r = ui.rep; if (r.scope !== 'all' && !account(r.scope)) r.scope = 'all';
  const range = C.periodRange(r); const prevP = C.previousPeriod(r); const prevRange = C.periodRange(prevP);
  return { r, range, prevRange, cur: C.periodTotals(S, range.from, range.to, r.scope), prev: C.periodTotals(S, prevRange.from, prevRange.to, r.scope) };
}

function chart({ r, range, cur }) {
  let months; let on;
  if (r.mode === 'luna') { months = Array.from({ length: 6 }, (_, i) => C.addMonths(r.anchor, i - 5)); on = (m) => m === r.anchor; }
  else if (r.mode === 'trim') { const f = C.monthOf(range.from); months = Array.from({ length: 6 }, (_, i) => C.addMonths(f, i - 3)); on = (m) => m >= f; }
  else { months = C.monthsBetween(range.from, range.to); on = () => true; }
  const data = r.mode === 'luna' || r.mode === 'trim' ? C.periodTotals(S, C.firstDay(months[0]), C.lastDay(months.at(-1)), r.scope).byMonth : cur.byMonth;
  const val = (m) => data.get(m) || { due: 0, gross: 0 };
  const max = Math.max(...months.map((m) => val(m).due), 0);
  if (!max) return '';
  const sel = months.includes(r.bar) ? r.bar : null; const dense = months.length > 6;
  const top = months.find((m) => val(m).due === max);
  const bars = months.map((m) => {
    const v = val(m); const h = (v.due / max) * 100; const tag = v.due && (!dense || (sel ? m === sel : m === top));
    return `<button type="button" class="col ${on(m) ? 'on' : ''} ${m === sel ? 'sel' : ''}" data-act="rep-bar" data-month="${m}" aria-label="${fmtMonth(m)}: ${fmtLei(v.due)} lei din încasări de ${fmtLei(v.gross)} lei"><span class="plot">${tag ? `<em class="num">${fmtLei(Math.round(v.due / 100) * 100).slice(0, -3)}</em>` : ''}<i style="height:${v.due ? Math.max(h, 1.5) : 0}%"></i></span><span class="x">${months.length > 12 && (m.endsWith('-01') || m === months[0]) ? `${monthShort(m)} ${m.slice(2, 4)}` : monthShort(m)}</span></button>`;
  }).join('');
  return `<section><h3>Suma cuvenită pe luni</h3><p class="quiet readout" aria-live="polite">${sel ? `${cap(fmtMonth(sel))}: ${fmtLei(val(sel).due)} lei din încasări de ${fmtLei(val(sel).gross)} lei.` : 'În lei. Atinge o coloană pentru suma exactă.'}</p><div class="chart ${dense ? 'dense' : ''}" ${months.length > 12 ? `style="--cols:${months.length}" data-wide` : ''}>${bars}</div></section>`;
}

function viewReports() {
  const st = repState(); const { r, range, prevRange, cur, prev } = st;
  const modes = [['luna', 'Lună'], ['trim', 'Trimestru'], ['an', 'An'], ['interval', 'Interval']];
  const chips = [{ id: 'all', name: 'Toate conturile' }, ...S.accounts];
  const dateBtn = (k, l) => `<label class="datebtn"><small>${l}</small><span class="num">${fmtDate(r[k])}</span><input type="date" value="${r[k]}" data-change="rep-date" data-k="${k}" aria-label="${l}"></label>`;
  const cmp = (label, a, b) => {
    const d = a - b; const p = b ? (d / b) * 100 : 1e6; const ic = d > 0 ? I.up : d < 0 ? I.down : '';
    return `<div><dt>${label}</dt><dd>${d ? `<span class="num">${d > 0 ? '+' : '−'}${fmtLei(Math.abs(d))} lei</span>${Math.abs(p) < 1000 ? `<span class="delta num" aria-label="${d > 0 ? 'creștere' : 'scădere'} ${pct1(p)}">${ic}${pct1(p)}</span>` : ''}` : 'la fel'}</dd></div>`;
  };
  const prevLabel = r.mode === 'interval' ? prevRange.label : prevRange.label.charAt(0).toLowerCase() + prevRange.label.slice(1);
  const running = range.from <= today && range.to > today;
  const list = cur.accounts.filter((t) => t.count); const sh = C.shares(list.map((t) => t.due));
  const rows = list.map((t, i) => [t, sh[i]]).sort((a, b) => b[0].due - a[0].due).map(([t, s]) => `<li class="part"><div class="l"><b>${esc(t.account.name)}${t.account.active ? '' : ' (dezactivat)'}</b><span class="num">${fmtLei(t.due)}</span></div><div class="meter"><i style="width:${s / 10}%"></i></div><div class="l sub"><small>${t.rates.map(fmtBp).join(' / ')} din ${fmtLei(t.gross)} lei${t.lab ? `, minus ${fmtLei(t.lab)} lei laborator` : ''}</small><small class="num">${(s / 10).toFixed(1).replace('.', ',')}%</small></div></li>`).join('');
  return `<header class="plain"><h1>Rapoarte</h1></header>
    <div class="seg modes" role="radiogroup" aria-label="Perioada">${modes.map(([v, l]) => `<button type="button" role="radio" aria-checked="${r.mode === v}" data-act="rep-mode" data-mode="${v}">${l}</button>`).join('')}</div>
    ${r.mode === 'interval' ? `<div class="dates">${dateBtn('from', 'De la')}${dateBtn('to', 'Până la')}</div>` : monthBar(r.anchor, 'rep-step', { label: range.label })}
    <div class="tabs" role="tablist" aria-label="Conturi">${chips.map((a) => `<button type="button" role="tab" aria-selected="${a.id === r.scope}" data-act="rep-scope" data-id="${esc(a.id)}">${esc(a.name)}</button>`).join('')}</div>
    <section class="hero"><p class="cap">Suma cuvenită</p>${bigSum('rep', cur.due)}${shareBar(cur)}<dl class="facts"><div><dt>Încasări</dt><dd>${lei(cur.gross)}</dd></div>${cur.lab ? `<div><dt><i class="sw lab"></i>Laborator</dt><dd>${lei(cur.lab)}</dd></div>` : ''}</dl></section>
    ${cur.count || prev.count ? `<section><h3>Față de ${esc(prevLabel)}</h3>${prev.count ? `<dl class="facts cmp">${cmp('Suma cuvenită', cur.due, prev.due)}${cmp('Încasări', cur.gross, prev.gross)}</dl>${running ? '<p class="quiet">Perioada aleasă e încă în curs.</p>' : ''}` : '<p class="quiet">Nu ai încasări atunci, deci nu există ce compara.</p>'}</section>` : `<div class="empty"><p>Nu ai încasări în perioada aleasă.</p></div>`}
    ${chart(st)}
    ${list.length ? `<section><h3>${r.scope === 'all' ? 'Ponderea fiecărui cont' : 'Contul'}</h3><ul class="partlist">${rows}</ul></section><div class="foot">${btn('export-open', `${I.send}Trimite raportul`, 'solid wide')}</div>` : ''}`;
}

/* ───────── Setări ───────── */

function viewSettings() {
  const s = S.settings;
  const acc = S.accounts.map((a, i) => {
    const b = C.billingAt(a, C.monthOf(today)); const r = C.ruleAt(a, today);
    const sub = [b.cabinet, b.form, r.lab ? 'laborator scăzut' : '', a.active ? '' : 'dezactivat'].filter(Boolean).join(', ');
    return `<li>${ui.reorder ? `<div class="line"><span class="l"><b>${esc(a.name)}</b></span><span class="moves"><button type="button" class="icon soft" data-act="move" data-id="${esc(a.id)}" data-d="-1" aria-label="Mută ${esc(a.name)} mai sus" ${i ? '' : 'disabled'}>${I.up}</button><button type="button" class="icon soft" data-act="move" data-id="${esc(a.id)}" data-d="1" aria-label="Mută ${esc(a.name)} mai jos" ${i < S.accounts.length - 1 ? '' : 'disabled'}>${I.down}</button></span></div>`
      : `<button type="button" class="line ${a.active ? '' : 'off'}" data-act="account-edit" data-id="${esc(a.id)}"><span class="l"><b>${a.color ? `<i class="dot" style="background:${esc(a.color)}"></i>` : ''}${esc(a.name)}</b>${sub ? `<small>${esc(sub)}</small>` : ''}</span><span class="r num">${fmtBp(r.bp)}</span></button>`}</li>`;
  }).join('');
  return `<header class="plain"><h1>Setări</h1></header>
    <section><h3><span>Conturi</span>${S.accounts.length > 1 ? `<button type="button" class="link" data-act="reorder">${ui.reorder ? 'Gata' : 'Schimbă ordinea'}</button>` : ''}</h3>${acc ? `<ul class="lines">${acc}</ul>` : ''}${ui.reorder ? '' : btn('account-new', `${I.plus}Adaugă un cont`, 'wide')}</section>
    <section><h3>Copie de siguranță</h3><p class="quiet">Datele sunt doar pe acest telefon. ${s.lastBackup ? `Ultima copie: ${fmtDate(s.lastBackup)}.` : 'Nu ai făcut încă nicio copie.'} O dată pe lună îți amintesc eu.${St.hasVault() ? ' Copia e criptată și se deschide cu codul de recuperare.' : S.payments.some((p) => p.patient) ? ' Copia conține și numele pacienților, deci păstreaz-o într-un loc sigur.' : ''}</p><div class="stack">${btn('backup', 'Salvează o copie', 'solid wide')}${btn('restore', 'Pune datele dintr-o copie', 'wide')}</div></section>
    <section><h3>Cod de acces</h3>${St.hasVault()
    ? `<p class="quiet">Datele sunt criptate. Aplicația se blochează după ${IDLE} minute în care nu o folosești.</p><div class="stack">${btn('lock-now', `${I.lock}Blochează acum`, 'solid wide')}${St.hasBio() ? btn('face-off', `Oprește ${FACE}`, 'wide') : ui.face ? btn('face-on', `Deschide cu ${FACE}`, 'wide') : ''}${btn('pin-change', 'Schimbă codul', 'wide')}${btn('code-new', 'Cod de recuperare nou', 'wide')}${btn('pin-off', 'Oprește codul', 'wide')}</div>`
    : `<p class="quiet">Aplicația cere un cod la deschidere, iar datele și copiile de siguranță sunt criptate.</p>${btn('pin-on', `${I.lock}Pune un cod de acces`, 'wide')}`}</section>
    <section><h3>Aspect</h3><div class="seg" role="radiogroup" aria-label="Aspect">${[['auto', 'Ca telefonul'], ['light', 'Luminos'], ['dark', 'Întunecat']].map(([v, l]) => `<button type="button" role="radio" aria-checked="${s.theme === v}" data-act="theme" data-v="${v}">${l}</button>`).join('')}</div></section>
    ${C.hasDemo(S) ? `<section><h3>Date demo</h3>${btn('demo-clear', 'Șterge datele demo', 'wide')}</section>` : !S.accounts.length ? `<section><h3>Date demo</h3>${btn('demo-load', 'Arată aplicația cu date demo', 'wide')}</section>` : ''}
    ${standalone() ? '' : `<section><h3>Instalare</h3>${btn('install', 'Pune aplicația pe ecranul principal', 'wide')}</section>`}
    <p class="quiet about">${APP} ${VERSION}. Fără cont și fără server: nimic din ce scrii nu pleacă de pe telefon decât dacă trimiți tu un raport sau o copie.</p>`;
}

/* ───────── afișarea ecranului ───────── */

const NAV = [['acasa', 'Acasă', viewHome], ['facturi', 'De facturat', viewInvoices], ['rapoarte', 'Rapoarte', viewReports], ['setari', 'Setări', viewSettings]];
let lastView = null; let lastCtx = null;

function render() {
  if (!S) return;
  applyTheme(); document.body.dataset.view = ui.view;
  const view = $('#view'); const keepTabs = $('.tabs', view)?.scrollLeft || 0; const top = view.scrollTop; const focusKey = focusId();
  view.innerHTML = `<div class="page ${ui.view}">${NAV.find((n) => n[0] === ui.view)[2]()}</div>`;
  const ctx = `${ui.view}|${ui.tab}|${ui.month}`; view.scrollTop = lastView === ui.view && lastCtx === ctx ? top : 0;
  const tabs = $('.tabs', view);
  if (tabs) { tabs.scrollLeft = lastView === ui.view ? keepTabs : 0; const on = $('[aria-selected=true]', tabs); if (on) { const l = on.offsetLeft - tabs.offsetLeft; tabs.scrollTo({ left: l - (tabs.clientWidth - on.offsetWidth) / 2, behavior: lastView === ui.view && !reduced() ? 'smooth' : 'auto' }); } }
  const wide = $('[data-wide]', view); if (wide) wide.scrollLeft = wide.scrollWidth;
  $('#dock').innerHTML = (ui.update ? `<div class="updatebar"><span>E gata o versiune nouă.</span>${btn('update', 'Actualizează', 'small solid')}</div>` : '')
    + (ui.view === 'acasa' && ui.tab !== 'all' ? btn('pay-new', `${I.plus}Încasare`, 'solid add', `data-id="${esc(ui.tab)}"`) : '');
  $('#nav').innerHTML = NAV.map(([id, l]) => `<button type="button" data-act="nav" data-id="${id}" ${ui.view === id ? 'aria-current="page"' : ''}><span>${I[id]}</span>${l}</button>`).join('');
  restoreFocus(focusKey);
  countUp(view);
  lastView = ui.view; lastCtx = ctx;
}
const focusId = () => { const e = document.activeElement; return e && e.dataset && e.dataset.act ? JSON.stringify({ ...e.dataset }) : null; };
function restoreFocus(k) { if (!k || sheet) return; for (const e of document.querySelectorAll('[data-act]')) if (JSON.stringify({ ...e.dataset }) === k) { e.focus({ preventScroll: true }); return; } }
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

// Cifrele urcă spre noua sumă doar când aceeași sumă s-a schimbat (după o încasare nouă, de exemplu)
function countUp(root) {
  for (const el of root.querySelectorAll('[data-count]')) {
    const key = `${el.dataset.count}|${ui.view === 'rapoarte' ? JSON.stringify([ui.rep.mode, ui.rep.anchor, ui.rep.from, ui.rep.to, ui.rep.scope]) : ui.month}`; const to = +el.dataset.to; const from = shown.get(key); shown.set(key, to);
    if (from === undefined || from === to || reduced()) continue;
    const t0 = performance.now();
    const step = (t) => { if (!el.isConnected) return; const k = Math.min(1, (t - t0) / 550); el.textContent = fmtLei(Math.round(from + (to - from) * (1 - (1 - k) ** 3))); if (k < 1) requestAnimationFrame(step); };
    requestAnimationFrame(step);
  }
}

function applyTheme() {
  const t = S.settings.theme; const dark = t === 'dark' || (t === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light'; $('meta[name=theme-color]').content = dark ? '#201A15' : '#FDFAF4';
  try { localStorage.setItem('incasari-medic:theme', t); } catch { /* opțional */ }
}

/* ───────── mesaje scurte ───────── */

let toastTimer = 0; let toastRun = null;
function toast(text, action) {
  const el = $('#toast'); toastRun = action ? action.run : null;
  el.innerHTML = `<div class="toast"><span>${esc(text)}</span>${action ? `<button type="button" data-act="toast-run">${esc(action.label)}</button>` : ''}</div>`;
  clearTimeout(toastTimer); toastTimer = setTimeout(hideToast, action ? 7000 : 3200);
}
function hideToast() { clearTimeout(toastTimer); toastRun = null; $('#toast').innerHTML = ''; }

/* ───────── ferestre de jos ───────── */

let opener = null; let watcher = null;
function openSheet(name, data = {}) {
  if (!sheet) opener = focusId(); hideToast();
  sheet = { name, data }; $('#app').inert = true;
  if (!$('#sheets .scrim')) $('#sheets').innerHTML = '<div class="scrim" data-act="sheet-close"></div><div class="sheet" role="dialog" aria-modal="true" tabindex="-1"></div>';
  drawSheet(); $('#sheets .sheet').scrollTop = 0;
  const f = data.focus ? $(data.focus, $('#sheets')) : $('#sheets .sheet'); if (f) f.focus({ preventScroll: true });
  if (window.CloseWatcher && !watcher) { try { watcher = new CloseWatcher(); watcher.onclose = () => { watcher = null; closeSheet(); }; } catch { watcher = null; } }
}
function drawSheet() { const el = $('#sheets .sheet'); if (!el) return; el.className = `sheet ${sheet.name}`; el.innerHTML = SHEETS[sheet.name](sheet.data); const h = $('h2', el); if (h) { h.id = 'sheet-title'; el.setAttribute('aria-labelledby', 'sheet-title'); } }
function closeSheet() {
  if (!sheet) return; sheet = null; $('#app').inert = false;
  if (watcher) { const w = watcher; watcher = null; w.onclose = null; w.destroy(); }
  const box = $('#sheets'); document.activeElement?.blur?.();
  const done = () => { if (!sheet) box.innerHTML = ''; box.classList.remove('closing'); };
  if (reduced()) done(); else { box.classList.add('closing'); setTimeout(done, 170); }
  restoreFocus(opener); opener = null;
}
const sheetHead = (t, sub = '') => `<div class="sheethead"><h2>${esc(t)}${sub ? `<small>${esc(sub)}</small>` : ''}</h2><button type="button" class="icon soft" data-act="sheet-close" aria-label="Închide">${I.close}</button></div>`;
// Sugestii din ce s-a mai scris, cele mai noi întâi
const past = (k) => `<datalist id="l-${k}">${[...new Set([...S.payments].sort((a, b) => b.at - a.at).map((p) => p[k]).filter(Boolean))].slice(0, 80).map((v) => `<option value="${esc(v)}"></option>`).join('')}</datalist>`;

// tastatura din aplicație: textul introdus, cu virgulă pentru bani
const rawOf = (b) => (b ? `${Math.floor(b / 100)}${b % 100 ? `,${String(b % 100).padStart(2, '0')}` : ''}` : '');
const baniOf = (raw) => { const [i, f = ''] = raw.split(','); return Number(i || 0) * 100 + Number((f + '00').slice(0, 2)); };
const prettyRaw = (raw) => { if (!raw) return '0'; const [i, f] = raw.split(','); const g = (i || '0').replace(/\B(?=(\d{3})+(?!\d))/g, '.'); return f === undefined ? g : `${g},${f}`; };

const payLab = (d) => { const a = account(d.accountId); return a ? C.ruleAt(a, d.date).lab : false; };
function payText(d) {
  const a = account(d.accountId); const r = C.ruleAt(a, d.date); const amount = baniOf(d.amount); const lab = r.lab ? baniOf(d.lab) : 0;
  if (C.isLocked(S, C.monthOf(d.date))) return `<span class="stop">${cap(fmtMonth(C.monthOf(d.date)))} e blocată. Alege altă dată sau deblocheaz-o din „De facturat”.</span>`;
  if (lab > amount) return '<span class="stop">Laboratorul nu poate depăși suma încasată.</span>';
  if (!amount) return `${fmtBp(r.bp)} îți revin ție`;
  return `Îți revin <b class="num">${fmtLei(C.roundDiv((amount - lab) * r.bp, 10000))} lei</b> (${fmtBp(r.bp)})`;
}
const payOk = (d) => { const lab = payLab(d) ? baniOf(d.lab) : 0; const b = baniOf(d.amount); return b > 0 && lab <= b && !C.isLocked(S, C.monthOf(d.date)); };

const COLORS = [['#C96B5C', 'cărămiziu'], ['#E08E5A', 'portocaliu'], ['#D9A441', 'galben'], ['#7E9B6B', 'verde'], ['#4F9A94', 'turcoaz'], ['#5C8FC0', 'albastru'], ['#8C7BB0', 'mov'], ['#C97C9D', 'roz'], ['#9B7B5E', 'maro'], ['#7C8794', 'gri']];
function colorPicker(c) {
  const own = c && !COLORS.some(([v]) => v === c);
  return `<div class="field"><span id="l-color">Conturul cardului, opțional</span><div class="colors" role="radiogroup" aria-labelledby="l-color"><button type="button" class="swatch" role="radio" aria-checked="${!c}" data-act="acc-color" data-v="" aria-label="bej, fără culoare">${I.check}</button>${COLORS.map(([v, l]) => `<button type="button" class="swatch" role="radio" aria-checked="${c === v}" style="--c:${v}" data-act="acc-color" data-v="${v}" aria-label="${l}">${I.check}</button>`).join('')}<label class="swatch any" data-on="${!!own}" ${own ? `style="--c:${esc(c)}"` : ''}>${I.check}<input type="color" value="${esc(c || '#C96B5C')}" data-input="acc-color" aria-label="Altă culoare"></label></div><small>Ultimul pătrat îți lasă orice culoare.</small></div>`;
}

const SHEETS = {
  pay(d) {
    const accs = S.accounts.filter((a) => a.active || a.id === d.accountId); const yes = C.addDays(today, -1);
    const lab = payLab(d); if (!lab) d.field = 'amount';
    const f = (k, l) => `<button type="button" class="amount ${d.field === k ? 'on' : ''} ${d.fresh === k ? 'fresh' : ''}" data-act="pay-field" data-k="${k}">${lab ? `<small>${l}</small>` : ''}<span><b class="num ${d[k] ? '' : 'zero'}" style="--c:${prettyRaw(d[k]).length}">${prettyRaw(d[k])}</b> lei</span></button>`;
    const other = d.date !== today && d.date !== yes; const recent = !other && ui.recentDate && ui.recentDate !== today && ui.recentDate !== yes ? ui.recentDate : null;
    const chip = (v, l) => `<button type="button" class="chip" aria-pressed="${d.date === v}" data-act="pay-date" data-v="${v}">${l}</button>`;
    return `${d.id ? sheetHead('Editează încasarea') : sheetHead('Încasare nouă', `${account(d.accountId).name}, ${fmtMonth(C.monthOf(d.date))}`)}
      ${d.id && accs.length > 1 ? `<div class="chips scroll" role="group" aria-label="Contul">${accs.map((a) => `<button type="button" class="chip" aria-pressed="${a.id === d.accountId}" data-act="pay-account" data-id="${esc(a.id)}">${esc(a.name)}</button>`).join('')}</div>` : ''}
      <div class="amounts ${lab ? 'two' : ''}">${f('amount', 'Încasat')}${lab ? f('lab', 'Laborator') : ''}</div>
      <p class="preview" aria-live="polite">${payText(d)}</p>
      <div class="chips" role="group" aria-label="Data">${chip(today, 'Azi')}${chip(yes, 'Ieri')}${recent ? chip(recent, fmtDate(recent)) : ''}<label class="chip datechip" data-on="${other}"><span class="num">${other ? fmtDate(d.date) : 'Altă dată'}</span><input type="date" value="${d.date}" data-change="pay-date" aria-label="Altă dată"></label>${d.showNote || d.note ? '' : '<button type="button" class="chip" data-act="pay-note-open">+ Notă</button>'}</div>
      <div class="who"><input type="text" maxlength="80" value="${esc(d.patient)}" placeholder="Pacient" aria-label="Numele pacientului, opțional" data-input="pay-text" data-k="patient" list="l-patient" autocomplete="off" autocapitalize="words" enterkeyhint="next"><input type="text" maxlength="80" value="${esc(d.procedure)}" placeholder="Manoperă" aria-label="Manoperă, opțional" data-input="pay-text" data-k="procedure" list="l-procedure" autocomplete="off" enterkeyhint="done">${past('patient')}${past('procedure')}</div>
      ${d.showNote || d.note ? `<div class="who one"><input type="text" id="f-note" maxlength="120" value="${esc(d.note)}" placeholder="Notă" aria-label="Notă, opțional" data-input="pay-text" data-k="note" autocomplete="off" enterkeyhint="done"></div>` : ''}<p class="hint">Opțional. Rămân doar pe acest telefon.</p>
      <div class="keys" aria-label="Tastatură numerică">${['1', '2', '3', '4', '5', '6', '7', '8', '9', ',', '0'].map((k) => `<button type="button" data-act="key" data-k="${k}" ${k === ',' ? 'aria-label="virgulă"' : ''}>${k}</button>`).join('')}<button type="button" data-act="key" data-k="back" aria-label="Șterge ultima cifră">${I.back}</button></div>
      <div class="actions">${d.id ? btn('pay-delete', `${I.trash}Șterge`, '') : ''}${btn('pay-save', d.id ? 'Salvează' : 'Adaugă', 'solid wide', payOk(d) ? '' : 'disabled')}</div>`;
  },

  account(d) {
    const a = d.id ? account(d.id) : null; const now = C.monthOf(today);
    const cabs = [...new Set(S.accounts.flatMap((x) => x.billing.map((b) => b.cabinet)).filter(Boolean))].filter((c) => c !== d.cabinet).slice(0, 6);
    const hist = a && a.rules.length > 1 ? `<div class="field"><span>Istoricul procentului</span><ul class="hist">${a.rules.map((r, i) => `<li><span class="num"><b>${fmtBp(r.bp)}</b>${r.lab ? ', după laborator' : ''} ${i === 0 ? `până pe ${fmtDate(C.addDays(a.rules[1].from, -1))}` : `din ${fmtDate(r.from)}`}</span>${i ? `<button type="button" class="link" data-act="rule-del" data-from="${r.from}">Șterge</button>` : ''}</li>`).join('')}</ul></div>` : '';
    const has = a && S.payments.some((p) => p.accountId === a.id);
    return `${sheetHead(a ? 'Editează contul' : 'Cont nou')}
      <label class="field"><span>Numele contului</span><input type="text" id="f-name" maxlength="60" value="${esc(d.name)}" placeholder="Cabinet 1 cash" data-input="acc" data-k="name" autocomplete="off"></label>
      <label class="field"><span>Procentul tău</span><span class="suffix"><input type="text" id="f-pct" inputmode="decimal" maxlength="6" value="${esc(d.pct)}" placeholder="30" data-input="acc" data-k="pct" autocomplete="off"><em>%</em></span></label>${hist}
      <button type="button" class="switch" role="switch" aria-checked="${d.lab}" data-act="acc-toggle" data-k="lab"><span><b>Scade laboratorul înainte de procent</b><small>La fiecare încasare vei putea trece și costul de laborator.</small></span><i></i></button>
      <label class="field"><span>Cabinetul, opțional</span><input type="text" id="f-cab" maxlength="60" value="${esc(d.cabinet)}" placeholder="Cabinet 1" data-input="acc" data-k="cabinet" autocomplete="off"><small>Conturile cu același cabinet se adună într-o singură factură.</small></label>
      ${cabs.length ? `<div class="chips tight">${cabs.map((c) => `<button type="button" class="chip" data-act="acc-cab" data-v="${esc(c)}">${esc(c)}</button>`).join('')}</div>` : ''}
      <div class="field"><span id="l-form">Facturezi pe</span><div class="seg" role="radiogroup" aria-labelledby="l-form">${[['SRL', 'SRL'], ['PFI', 'PFI'], ['', 'Nu aleg']].map(([v, l]) => `<button type="button" role="radio" aria-checked="${d.form === v}" data-act="acc-form" data-v="${v}">${l}</button>`).join('')}</div></div>
      ${colorPicker(d.color)}
      ${a ? `<button type="button" class="switch" role="switch" aria-checked="${d.active}" data-act="acc-toggle" data-k="active"><span><b>Cont activ</b><small>Dezactivat, dispare de pe Acasă, dar rămâne în rapoarte.</small></span><i></i></button>` : ''}
      <p class="error" role="alert">${esc(d.error || '')}</p>
      <div class="actions">${a && !has ? btn('acc-delete', `${I.trash}Șterge`, '') : ''}${btn('acc-save', a ? 'Salvează' : 'Adaugă contul', 'solid wide')}</div>`;
  },

  when(d) {
    const a = account(d.id); const now = C.monthOf(today); const p = whenPlan(d);
    const opt = (v, t, s) => `<button type="button" class="option" role="radio" aria-checked="${d.opt === v}" data-act="when-opt" data-v="${v}"><i></i><span><b>${t}</b>${s ? `<small>${s}</small>` : ''}</span></button>`;
    const what = [d.ruleChanged ? (d.bp !== C.ruleAt(a, today).bp ? `procentul de ${fmtBp(d.bp)}` : d.lab ? 'scăderea laboratorului' : 'calculul fără laborator') : '', d.billChanged ? 'noile date de facturare' : ''].filter(Boolean).join(' și ');
    return `${sheetHead('De când se aplică?')}<p class="lead">${esc(a.name)}: ${esc(what)}.</p>
      <div class="options" role="radiogroup" aria-label="De când se aplică">
        ${d.ruleChanged && today !== C.firstDay(now) ? opt('today', `De azi, ${fmtDate(today)}`) : ''}${opt('month', `De la începutul lunii, ${fmtDate(C.firstDay(now))}`)}
        ${opt('date', 'De la altă dată')}${d.opt === 'date' ? `<label class="datebtn"><small>Începând cu</small><span class="num">${fmtDate(d.date)}</span><input type="date" value="${d.date}" data-change="when-date" aria-label="Începând cu"></label>` : ''}
        ${opt('all', 'Pentru toate încasările', 'Doar dacă a fost greșit de la început.')}</div>
      <p class="preview left" aria-live="polite">${p.text}</p>
      <div class="actions">${btn('when-back', 'Înapoi')}${btn('when-save', 'Aplică', 'solid wide', p.ok ? '' : 'disabled')}</div>`;
  },

  pin: (d) => `${sheetHead(d.title)}<p class="lead">${esc(d.hint)}</p>${pinPad(d)}<div class="actions">${btn('pin-next', d.yes || 'Continuă', 'solid wide', d.value.length >= 4 && !d.busy ? '' : 'disabled')}</div>`,

  face: (d) => `${sheetHead(`Deschide cu ${FACE}`)}<p class="lead">${d.bio ? `Passkey-ul e creat. Mai confirmă o dată, ca să verificăm că deschide datele.` : `Telefonul îți va propune să salvezi un passkey pentru ${APP}. Acceptă-l. Aplicația nu vede ${isIOS ? 'fața' : 'fața sau amprenta'} ta, iar codul rămâne ca rezervă.`}</p><p class="error" role="alert">${esc(d.error || '')}</p>
      <div class="actions">${btn('face-go', d.busy ? 'Se așteaptă telefonul…' : d.bio ? 'Verifică' : 'Continuă', 'solid wide', d.busy ? 'disabled' : '')}</div>`,

  recovery: (d) => `${sheetHead('Codul de recuperare')}<p class="lead">Cu el intri dacă uiți codul de acces și deschizi copiile de siguranță. Îl vezi doar acum.</p><p class="bigcode num">${d.code}</p>${btn('code-copy', `${I.copy}Copiază`, 'wide')}<p class="preview left"><b>Scrie-l pe hârtie sau pune-l în managerul de parole.</b> Dacă pierzi și codul de acces, și acest cod, datele nu mai pot fi deschise de nimeni.</p>${d.old ? '<p class="preview left">Copiile de siguranță făcute până acum se deschid în continuare cu codul vechi.</p>' : ''}
      <label class="field"><span>Ca să fim siguri, scrie ultimele 4 semne</span><input type="text" id="f-last" maxlength="4" value="${esc(d.last || '')}" data-input="field" data-k="last" autocomplete="off" autocapitalize="characters" spellcheck="false"></label><p class="error" role="alert">${esc(d.error || '')}</p>
      <div class="actions">${btn('code-ok', d.busy ? 'Se criptează…' : 'L-am păstrat', 'solid wide', d.busy ? 'disabled' : '')}</div>`,

  code: (d) => `${sheetHead(d.title)}<p class="lead">${esc(d.hint)}</p><label class="field"><span>Codul de recuperare</span><input type="text" id="f-code" maxlength="24" value="${esc(d.value)}" placeholder="XXXX-XXXX-XXXX-XXXX" data-input="field" data-k="value" autocomplete="off" autocapitalize="characters" spellcheck="false"></label><p class="error" role="alert">${esc(d.error || '')}</p>
      <div class="actions">${btn('code-go', d.busy ? 'Se verifică…' : 'Continuă', 'solid wide', d.busy ? 'disabled' : '')}</div>`,

  confirm: (d) => `${sheetHead(d.title)}<div class="lead">${d.html}</div><div class="actions">${btn('sheet-close', 'Renunță')}${btn('confirm-yes', esc(d.yes), 'solid wide')}</div>`,

  export: (d) => `${sheetHead('Trimite raportul')}<p class="lead">${esc(d.title)}, ${esc(d.period.charAt(0).toLowerCase() + d.period.slice(1))}: <b class="num">${fmtLei(d.totals.due)} lei</b> din încasări de <span class="num">${fmtLei(d.totals.gross)} lei</span>.</p>
      <button type="button" class="switch" role="switch" aria-checked="${d.list}" data-act="exp-toggle" data-k="list"><span><b>Cu lista încasărilor</b><small>Data, suma și procentul fiecăreia.</small></span><i></i></button>
      ${d.list ? `<button type="button" class="switch" role="switch" aria-checked="${d.patients}" data-act="exp-toggle" data-k="patients"><span><b>Cu pacienții și manoperele</b><small>Doar dacă destinatarul are voie să vadă numele.</small></span><i></i></button><button type="button" class="switch" role="switch" aria-checked="${d.notes}" data-act="exp-toggle" data-k="notes"><span><b>Cu notele tale</b><small>Verifică să nu conțină date despre pacienți.</small></span><i></i></button>` : ''}
      <div class="actions two">${btn('exp-run', 'PDF', 'solid wide', 'data-kind="pdf"')}${btn('exp-run', 'Excel', 'solid wide', 'data-kind="xlsx"')}</div>`,

  install: () => `${sheetHead('Pune aplicația pe ecranul principal')}${isIOS
    ? `<ol class="steps"><li>Deschide pagina în <b>Safari</b>.</li><li>Apasă butonul de partajare, pătratul cu săgeată în sus. Pe iPhone-urile cu iOS 26 îl găsești în meniul cu trei puncte.</li><li>Alege <b>Adaugă pe ecranul principal</b>, apoi <b>Adaugă</b>.</li><li>De acum deschide aplicația doar din pictogramă.</li></ol>`
    : `<ol class="steps"><li>Deschide pagina în <b>Chrome</b>.</li><li>Apasă meniul cu trei puncte, sus în dreapta.</li><li>Alege <b>Adaugă pe ecranul de pornire</b>, apoi <b>Instalează</b>.</li><li>De acum deschide aplicația din pictogramă.</li></ol>`}<div class="actions">${btn('sheet-close', 'Am înțeles', 'solid wide')}</div>`,
};

/* ───────── schimbarea procentului sau a facturării ───────── */

const whenFrom = (d) => (d.opt === 'today' ? today : d.opt === 'month' ? C.firstDay(C.monthOf(today)) : d.opt === 'all' ? null : d.date);
function whenPlan(d) {
  const a = account(d.id); const from = whenFrom(d);
  const locked = [...new Set([...(d.ruleChanged ? C.lockedTouched(S, d.id, from) : []), ...(d.billChanged ? C.lockedTouched(S, d.id, from && C.monthOf(from)) : [])])].sort();
  if (locked.length) return { ok: false, text: `<span class="stop">${cap(listRo(locked.slice(0, 3).map(fmtMonth)))}${locked.length > 3 ? ` și încă ${locked.length - 3}` : ''}: ${locked.length === 1 ? 'lună blocată' : 'luni blocate'}. Alege o dată mai nouă sau deblochează din „De facturat”.</span>` };
  const parts = [];
  if (d.ruleChanged) {
    const n = S.payments.filter((p) => p.accountId === d.id && (from === null || p.date >= from)).length;
    parts.push(n ? `Se recalculează ${plural(n, 'încasare', 'încasări')}.` : 'Nicio încasare de până acum nu se schimbă.');
    if (from) parts.push(`Cele de dinainte de ${fmtDate(from)} rămân cu ${fmtBp(C.ruleAt(a, C.addDays(from, -1)).bp)}.`);
    const later = a.rules.filter((r) => r.from && (from === null || r.from > from));
    if (later.length) parts.push(`Se înlocuiește și ce era setat din ${listRo(later.map((r) => fmtDate(r.from)))}.`);
  }
  if (d.billChanged) parts.push(from ? `Datele de facturare se schimbă începând cu toată luna ${fmtMonth(C.monthOf(from))}.` : 'Datele de facturare se schimbă în toate lunile.');
  return { ok: true, text: parts.join(' ') };
}

function saveAccount(d, from) {
  const before = S;
  const next = change((n) => {
    if (!d.id) { n.accounts.push({ id: uid(), name: d.name.trim(), active: true, ...(d.color ? { color: d.color } : {}), rules: [{ from: null, bp: d.bp, lab: d.lab }], billing: [{ from: null, cabinet: d.cabinet.trim(), form: d.form }] }); return; }
    const a = n.accounts.find((x) => x.id === d.id); a.name = d.name.trim(); a.active = d.active; if (d.color) a.color = d.color; else delete a.color;
    if (d.ruleChanged) a.rules = C.withRule(a, { bp: d.bp, lab: d.lab }, from);
    if (d.billChanged) { a.billing = C.withBilling(a, { cabinet: d.cabinet.trim(), form: d.form }, from && C.monthOf(from)); n.invoices = C.moveInvoices(before, n, a.id); }
  });
  closeSheet(); commit(next, { text: d.id ? 'Cont salvat' : 'Cont adăugat', undo: !!d.id });
}

/* ───────── fișiere: rapoarte și copii ───────── */

let fonts = null;
const loadFonts = () => (fonts ||= Promise.all(['pdf-regular.ttf', 'pdf-bold.ttf'].map((f) => fetch(f).then((r) => { if (!r.ok) throw new Error(f); return r.arrayBuffer(); }))).then(([regular, bold]) => ({ regular, bold })).catch((e) => { fonts = null; throw e; }));
let filesMod = null; const loadFiles = () => (filesMod ||= import('./files.js').catch((e) => { filesMod = null; throw e; }));

// Pe telefon deschide meniul de trimitere; dacă telefonul nu îl acceptă pentru acel tip de fișier, îl descarcă.
async function deliver(blob, name) {
  const file = new File([blob], name, { type: blob.type });
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return 'shared'; } catch (e) { if (e.name === 'AbortError') return 'cancelled'; }
  }
  const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 60000);
  return 'downloaded';
}
const slug = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60);

function openExport(title, period, totals) { loadFonts().catch(() => {}); loadFiles().catch(() => {}); openSheet('export', { title, period, totals, list: true, patients: false, notes: false }); }

async function runExport(kind) {
  const d = sheet.data;
  try {
    const [F, f] = await Promise.all([loadFiles(), kind === 'pdf' ? loadFonts() : null]);
    const r = F.reportData(S, d.totals, { title: d.title, period: d.period, withList: d.list, withNotes: d.list && d.notes, withPatients: d.list && d.patients });
    const blob = kind === 'pdf' ? F.makePdf(r, f, { appName: APP, today }) : F.makeXlsx(r); const name = `${slug(`${APP} raport ${d.period} ${d.title}`)}.${kind}`;
    const how = await deliver(blob, name); if (how === 'cancelled') return;
    closeSheet(); toast(how === 'shared' ? 'Raport trimis' : `Salvat în Descărcări: ${name}`);
  } catch { toast('Raportul nu s-a putut crea. Deschide aplicația o dată cu internet și încearcă din nou.'); }
}

async function doBackup() {
  const state = change((n) => { n.settings.lastBackup = today; n.settings.snooze = null; });
  const name = `${slug(APP)}-copie-${today}.json`;
  const how = await deliver(new Blob([await St.backupText(state)], { type: 'application/json' }), name);
  if (how === 'cancelled' || !S) return;
  commit(change((n) => { n.settings.lastBackup = today; n.settings.snooze = null; }), { text: how === 'shared' ? 'Copie salvată' : `Copie salvată în Descărcări: ${name}` });
}

// Citește o copie; dacă e criptată cu altă cheie, cere codul de recuperare
async function readPicked(file, done, fail) {
  const text = await file.text();
  try { done(await St.readBackup(text)); } catch (e) {
    if (e.message !== 'need-code') { fail(e); return; }
    openSheet('code', { title: 'Copia e criptată', hint: 'Scrie codul de recuperare folosit când a fost făcută copia.', value: '', focus: '#f-code', run: async (code) => { const b = await St.readBackup(text, code); closeSheet(); done(b); } });
  }
}
let pickedBackup = (file) => readPicked(file, confirmBackup, (e) => { openSheet('confirm', { title: 'Copia nu poate fi folosită', html: `<p>Motivul: ${esc(e.message)}.</p><p>Datele de acum au rămas neschimbate.</p>`, yes: 'Alege alt fișier', run: () => { closeSheet(); $('#import-file').click(); } }); });
function confirmBackup(b) {
  const n = b.state; const last = n.payments.map((p) => p.date).sort().at(-1); const mine = S.payments.filter((p) => !p.demo).length;
  openSheet('confirm', {
    title: 'Pui datele din copie?',
    html: `<p>${b.exportedAt ? `Copia din ${fmtDate(b.exportedAt)}` : 'Copia'} are ${plural(n.accounts.length, 'cont', 'conturi')} și ${plural(n.payments.length, 'încasare', 'încasări')}${last ? `, ultima din ${fmtDate(last)}` : ''}.</p><p>${mine ? `Va înlocui tot ce este acum în aplicație, inclusiv ${plural(mine, 'încasare', 'încasări')}.` : 'Va înlocui ce este acum în aplicație.'}</p>`,
    yes: 'Înlocuiește datele',
    run: async () => { await St.keepSafetyCopy(S); closeSheet(); ui.tab = 'all'; commit({ ...n, settings: { ...n.settings, theme: S.settings.theme, lastBackup: b.exportedAt || n.settings.lastBackup, snooze: null } }, { text: 'Datele din copie sunt puse', undo: true }); },
  });
}

/* ───────── acțiuni ───────── */

// Încasarea nouă intră în luna afișată: azi pentru luna curentă, altfel ultima dată folosită acolo sau capătul lunii
function defaultDate() {
  const now = C.monthOf(today); if (ui.month === now) return today;
  if (ui.recentDate && C.monthOf(ui.recentDate) === ui.month) return ui.recentDate;
  return ui.month < now ? C.lastDay(ui.month) : C.firstDay(ui.month);
}
const payData = () => sheet.data;
function setAnchor(cur, to, step = 1) { return to === 'now' ? C.monthOf(today) : C.addMonths(cur, Number(to) * step); }
const group = (key) => C.invoiceGroups(S, ui.month).find((g) => g.key === key);
const setInvoice = (key, fn, opts) => commit(change((n) => { const i = n.invoices.findIndex((x) => x.month === ui.month && x.key === key); const v = fn(i < 0 ? null : n.invoices[i]); if (i >= 0) n.invoices.splice(i, 1); if (v) n.invoices.push(v); }), opts);
const lockMonth = (m) => commit(change((n) => { n.locks[m] = {}; }), { text: `${cap(fmtMonth(m))} e blocată`, undo: true });
function askUnlock(m) { openSheet('confirm', { title: `Deblochezi ${fmtMonth(m)}?`, html: '<p>Încasările și procentele ei se vor putea schimba din nou, chiar dacă ai trimis deja factura.</p>', yes: 'Deblochează', run: () => { closeSheet(); commit(change((n) => { delete n.locks[m]; }), { text: `${cap(fmtMonth(m))} e deblocată`, undo: true }); } }); }

function key(k) {
  const d = payData(); let v = d.fresh === d.field && k !== 'back' ? '' : d[d.field]; d.fresh = null;
  if (k === 'back') v = v.slice(0, -1);
  else if (k === ',' || k === '.') { if (!v.includes(',')) { v = `${v || '0'},`; d.dot = k === '.'; } }
  else {
    const [i, f] = v.split(',');
    if (f !== undefined && f.length === 2) { if (d.dot && i !== '0' && i.length <= 3) { v = `${i}${f}${k}`; d.dot = false; } } // „1.250” tastat cu punct = 1250
    else if (f === undefined && i.length >= 8) { /* destul */ } else v = v === '0' ? k : v + k;
  }
  d[d.field] = v; d.error = ''; updatePay();
}
function updatePay() {
  const d = payData(); const root = $('#sheets .sheet');
  for (const el of root.querySelectorAll('.amount')) { const k = el.dataset.k; el.classList.toggle('on', d.field === k); el.classList.toggle('fresh', d.fresh === k); const b = $('b', el); b.textContent = prettyRaw(d[k]); b.style.setProperty('--c', b.textContent.length); b.classList.toggle('zero', !d[k]); }
  if (!d.id) $('.sheethead small', root).textContent = `${account(d.accountId).name}, ${fmtMonth(C.monthOf(d.date))}`;
  $('.preview', root).innerHTML = payText(d); $('[data-act=pay-save]', root).disabled = !payOk(d);
}

/* ───────── codul de acces ───────── */

const IDLE = 2; // minute
const FACE = isIOS ? 'Face ID' : 'amprentă sau față';
const faceError = (e) => (e.message === 'no-prf' ? `Versiunea telefonului nu permite încă asta. Pe iPhone e nevoie de iOS 18.4 sau mai nou.` : e.name === 'NotAllowedError' ? 'Confirmarea a fost anulată sau a expirat.' : 'Nu a mers. Folosește codul.');
let lockEnv = null; let lockUi = null; let lastUse = Date.now();
const pinPad = (d) => `<div class="pins" role="img" aria-label="${plural(d.value.length, 'cifră introdusă', 'cifre introduse')}">${Array.from({ length: d.len || 6 }, (_, i) => `<i class="${i < d.value.length ? 'on' : ''} ${!d.len && i > 3 ? 'extra' : ''}"></i>`).join('')}</div><p class="pinmsg" role="alert">${esc(d.busy ? 'Se verifică…' : d.error || '')}</p>
  <div class="keys">${['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0'].map((k) => (k ? `<button type="button" data-act="pin-key" data-k="${k}">${k}</button>` : '<span></span>')).join('')}<button type="button" data-act="pin-key" data-k="back" aria-label="Șterge ultima cifră">${I.back}</button></div>`;
const waitText = (s) => `Prea multe încercări. Așteaptă ${s >= 60 ? plural(Math.ceil(s / 60), 'minut', 'minute') : plural(s, 'secundă', 'secunde')}.`;

function drawLock() {
  const el = $('#lock'); el.hidden = !lockUi; $('#app').hidden = !!lockUi; if (!lockUi) { el.innerHTML = ''; return; }
  el.innerHTML = `<div class="lockbody"><h1>${APP}</h1><p class="quiet">Scrie codul de acces</p>${pinPad(lockUi)}${lockEnv.bio ? btn('face-unlock', `Deschide cu ${FACE}`, 'solid wide', lockUi.busy ? 'disabled' : '') : ''}<button type="button" class="link" data-act="pin-forgot">Am uitat codul</button></div>`;
}
function showLock(env) {
  lockEnv = env; S = null; St.forgetKey(); shown.clear(); hideToast();
  if (sheet) { closeSheet(); $('#sheets').innerHTML = ''; }
  $('#view').innerHTML = ''; $('#dock').innerHTML = ''; ui.tab = 'all'; ui.view = 'acasa'; dropBack();
  lockUi = { value: '', len: St.pinLength(env), error: '' }; drawLock();
}
async function lockNow() {
  if (!S || !St.hasVault() || ui.locking) return; ui.locking = true;
  S = null; $('#app').hidden = true; if (sheet) { closeSheet(); $('#sheets').innerHTML = ''; }
  try { const got = await St.load(); if (got.locked) showLock(got.locked); else location.reload(); } finally { ui.locking = false; }
}
function enter(state) { S = state; St.clearTries(); lockEnv = null; lockUi = null; lastUse = Date.now(); const was = C.monthOf(today); today = C.todayISO(); if (ui.month === was) ui.month = C.monthOf(today); drawLock(); render(); }
async function tryUnlock() {
  const d = lockUi; const left = St.waitLeft(); if (left) { d.value = ''; d.error = waitText(left); drawLock(); return; }
  d.busy = true; drawLock();
  try { enter(await St.unlock(lockEnv, { pin: d.value })); } catch (e) {
    d.busy = false; d.value = ''; if (e.message === 'wrong') St.failedTry(); const w = St.waitLeft();
    d.error = e.message !== 'wrong' ? 'Datele nu s-au putut deschide. Închide aplicația și încearcă din nou.' : w ? waitText(w) : 'Cod greșit'; drawLock();
  }
}
// Cere un cod nou de două ori, apoi îl dă mai departe
function askNewPin(title, done) {
  openSheet('pin', { title, hint: 'Alege între 4 și 6 cifre. Cu 6 e mai sigur.', value: '', next: (first) => openSheet('pin', { title, hint: 'Scrie codul încă o dată.', value: '', next: (again) => { if (again === first) return done(first); openSheet('pin', { ...sheet.data, value: '', error: 'Codurile nu sunt la fel. Scrie-l din nou pe cel ales.' }); return undefined; } }) });
}
function askCurrentPin(title, done) {
  openSheet('pin', { title, hint: 'Scrie întâi codul de acum.', value: '', next: async (pin) => {
    const d = sheet.data; const left = St.waitLeft(); if (left) { d.value = ''; d.error = waitText(left); drawSheet(); return; }
    d.busy = true; drawSheet();
    try { await St.checkPin(pin); } catch { St.failedTry(); d.busy = false; d.value = ''; const w = St.waitLeft(); d.error = w ? waitText(w) : 'Cod greșit'; if (sheet?.data === d) drawSheet(); return; }
    St.clearTries(); done();
  } });
}
const showCode = (old, save) => openSheet('recovery', { code: newRecoveryCode(), old, save });
function pinKey(k) {
  const d = sheet?.name === 'pin' ? sheet.data : !sheet && lockUi ? lockUi : null; if (!d || d.busy) return;
  if (k === 'back') d.value = d.value.slice(0, -1); else if (d.value.length < (d.len || 6)) d.value += k;
  d.error = ''; if (d !== lockUi) { drawSheet(); return; }
  drawLock(); if (d.value.length === d.len) tryUnlock();
}
setInterval(() => { if (S && St.hasVault() && Date.now() - lastUse > IDLE * 60000) lockNow(); }, 5000);
for (const t of ['pointerdown', 'keydown', 'input']) document.addEventListener(t, () => { if (Date.now() - lastUse <= IDLE * 60000) lastUse = Date.now(); }, true);

const dropBack = () => { const b = ui.backWatch; ui.backWatch = null; if (b) { b.onclose = null; b.destroy(); } };
const ACT = {
  nav: (e) => { if (ui.view === e.id) $('#view').scrollTo({ top: 0, behavior: 'smooth' }); ui.view = e.id; ui.tab = 'all'; dropBack(); ui.reorder = false; hideToast(); render(); },
  tab: (e) => {
    ui.tab = e.id; hideToast(); render();
    // butonul „înapoi” de pe Android revine la carduri în loc să închidă aplicația
    if (window.CloseWatcher) { try { dropBack(); ui.backWatch = new CloseWatcher(); ui.backWatch.onclose = () => { ui.backWatch = null; if (ui.view === 'acasa' && ui.tab !== 'all') ACT.home(); }; } catch { ui.backWatch = null; } }
  },
  home: () => { ui.tab = 'all'; dropBack(); render(); },
  month: (e) => { ui.month = setAnchor(ui.month, e.to); render(); },
  'month-go': (e) => { ui.month = e.month; render(); },
  'toast-run': () => { const r = toastRun; hideToast(); if (r) r(); },
  'sheet-close': () => closeSheet(),
  'confirm-yes': () => sheet.data.run(),

  'pay-new': (e) => { if (account(e.id)) openSheet('pay', { id: null, accountId: e.id, date: defaultDate(), amount: '', lab: '', patient: '', procedure: '', note: '', field: 'amount', fresh: null }); },
  'pay-edit': (e) => {
    const p = S.payments.find((x) => x.id === e.id); const m = C.monthOf(p.date);
    if (C.isLocked(S, m)) { toast(`${cap(fmtMonth(m))} e blocată`, { label: 'Deblochează', run: () => askUnlock(m) }); return; }
    openSheet('pay', { id: p.id, accountId: p.accountId, date: p.date, amount: rawOf(p.amount), lab: rawOf(p.lab), patient: p.patient, procedure: p.procedure, note: p.note, field: 'amount', fresh: 'amount' });
  },
  'pay-account': (e) => { payData().accountId = e.id; const x = $('#sheets .chips.scroll').scrollLeft; drawSheet(); $('#sheets .chips.scroll').scrollLeft = x; },
  'pay-field': (e) => { const d = payData(); d.field = e.k; d.fresh = d[e.k] ? e.k : null; updatePay(); },
  'pay-date': (e) => { payData().date = e.v; drawSheet(); },
  'pay-note-open': () => { sheet.data.showNote = true; drawSheet(); $('#f-note').focus(); },
  key: (e) => key(e.k),
  'pay-save': () => {
    const d = payData(); if (!sheet || !payOk(d)) return;
    const a = account(d.accountId); const isLab = payLab(d); const amount = baniOf(d.amount); const text = { patient: d.patient.trim(), procedure: d.procedure.trim(), note: d.note.trim() };
    if (d.date !== today && d.date !== C.addDays(today, -1)) ui.recentDate = d.date;
    const next = change((n) => {
      if (d.id) { const p = n.payments.find((x) => x.id === d.id); Object.assign(p, { accountId: a.id, date: d.date, amount, ...text, lab: isLab ? baniOf(d.lab) : Math.min(p.lab, amount) }); }
      else { n.payments.push({ id: uid(), accountId: a.id, date: d.date, amount, lab: isLab ? baniOf(d.lab) : 0, ...text, at: Date.now() }); n.settings.firstReal ||= today; }
      n.settings.lastAccount = a.id;
    });
    ui.month = C.monthOf(d.date); if (ui.tab !== 'all') ui.tab = a.active ? a.id : 'all';
    closeSheet(); commit(next, { text: d.id ? 'Încasare salvată' : `Adăugat: ${fmtLei(amount)} lei în ${a.name}`, undo: true });
    if (navigator.vibrate) { try { navigator.vibrate(12); } catch { /* opțional */ } }
  },
  'pay-delete': () => { const { id } = payData(); closeSheet(); commit(change((n) => { n.payments = n.payments.filter((p) => p.id !== id); }), { text: 'Încasare ștearsă', undo: true }); },

  'inv-copy': async (e) => {
    const t = fmtLei(+e.sum).replace(/\./g, '');
    try { await navigator.clipboard.writeText(t); } catch { const x = document.createElement('textarea'); x.value = t; x.style.cssText = 'position:fixed;opacity:0;font-size:16px'; document.body.append(x); x.select(); let ok = false; try { ok = document.execCommand('copy'); } catch { /* */ } x.remove(); if (!ok) { toast(`Nu am putut copia. Suma este ${t}`); return; } }
    toast(`Am copiat ${t}`);
  },
  'inv-status': (e) => {
    const g = group(e.key); if (!g || g.status === e.status) return; const locked = C.isLocked(S, ui.month);
    if (e.status === 'de-facturat') { if (locked) { const m = ui.month; toast('Luna e blocată', { label: 'Deblochează', run: () => askUnlock(m) }); return; } setInvoice(e.key, () => null); return; }
    setInvoice(e.key, (o) => ({ month: ui.month, key: e.key, status: e.status, amount: o ? o.amount : g.due, invoicedAt: o?.invoicedAt || today, paidAt: e.status === 'incasat' ? today : null, ...(g.items.length && g.items.every((t) => t.account.demo) ? { demo: true } : {}) }));
    const m = ui.month; if (!locked && m < C.monthOf(today) && C.invoiceGroups(S, m).every((x) => x.status !== 'de-facturat')) toast(`Tot ce era în ${C.LUNI[+m.slice(5) - 1]} e facturat`, { label: 'Blochează luna', run: () => lockMonth(m) });
  },
  'inv-resync': (e) => { const g = group(e.key); setInvoice(e.key, (o) => ({ ...o, amount: g.due, invoicedAt: today }), { text: 'Sumă actualizată', undo: true }); },
  'inv-send': (e) => {
    const g = group(e.key); const ids = new Set(g.items.map((t) => t.account.id)); if (!ids.size) return;
    const sub = { ...S, accounts: S.accounts.filter((a) => ids.has(a.id)) };
    openExport(g.hasCabinet && g.form ? `${g.label}, ${g.form}` : g.label, cap(fmtMonth(ui.month)), C.periodTotals(sub, C.firstDay(ui.month), C.lastDay(ui.month)));
  },
  lock: () => { const open = C.invoiceGroups(S, ui.month).filter((g) => g.status === 'de-facturat').length; const m = ui.month; if (!open) { lockMonth(m); return; } openSheet('confirm', { title: `Blochezi ${fmtMonth(m)}?`, html: `<p>${open === 1 ? 'O sumă nu e' : `${open} sume nu sunt`} încă marcat${open === 1 ? 'ă ca facturată' : 'e ca facturate'}. Cât timp luna e blocată, nu poți adăuga sau schimba încasări în ea.</p>`, yes: 'Blochează luna', run: () => { closeSheet(); lockMonth(m); } }); },
  unlock: () => askUnlock(ui.month),

  'rep-mode': (e) => { const r = ui.rep; if (e.mode === 'interval' && r.mode !== 'interval') { const x = C.periodRange(r); r.from = x.from; r.to = x.to > today && x.from <= today ? today : x.to; } r.mode = e.mode; r.bar = null; render(); },
  'rep-step': (e) => { const r = ui.rep; r.anchor = setAnchor(r.anchor, e.to, { luna: 1, trim: 3, an: 12 }[r.mode]); r.bar = null; render(); },
  'rep-scope': (e) => { ui.rep.scope = e.id; render(); },
  'rep-bar': (e) => { ui.rep.bar = ui.rep.bar === e.month ? null : e.month; const x = $('.chart')?.scrollLeft; render(); const c = $('.chart'); if (c) c.scrollLeft = x; },
  'export-open': () => { const { range, cur, r } = repState(); openExport(r.scope === 'all' ? 'Toate conturile' : account(r.scope).name, range.label, cur); },
  'exp-toggle': (e) => { sheet.data[e.k] = !sheet.data[e.k]; drawSheet(); },
  'exp-run': (e) => runExport(e.kind),

  'account-new': () => openSheet('account', { id: null, name: '', pct: '', lab: false, cabinet: '', form: '', color: '', active: true, focus: '#f-name' }),
  'account-edit': (e) => { const a = account(e.id); const r = C.ruleAt(a, today); const b = C.billingAt(a, C.monthOf(today)); openSheet('account', { id: a.id, name: a.name, pct: fmtBp(r.bp).slice(0, -1), lab: r.lab, cabinet: b.cabinet, form: b.form, color: a.color || '', active: a.active }); },
  'acc-toggle': (e) => { sheet.data[e.k] = !sheet.data[e.k]; drawSheet(); },
  'acc-form': (e) => { sheet.data.form = e.v || ''; drawSheet(); },
  'acc-color': (e) => { sheet.data.color = e.v || ''; drawSheet(); },
  'acc-cab': (e) => { sheet.data.cabinet = e.v; drawSheet(); },
  'acc-save': () => {
    const d = sheet.data; const name = d.name.trim(); const bp = C.parsePercent(d.pct);
    const fail = (m, f) => { d.error = m; $('#sheets .error').textContent = m; $(f).focus(); };
    if (!name) return fail('Scrie un nume pentru cont.', '#f-name');
    if (S.accounts.some((a) => a.id !== d.id && a.name.toLocaleLowerCase('ro') === name.toLocaleLowerCase('ro'))) return fail('Ai deja un cont cu acest nume.', '#f-name');
    if (bp === null) return fail('Scrie un procent între 0,01 și 100, cu cel mult două zecimale.', '#f-pct');
    d.bp = bp; d.error = '';
    if (!d.id) return saveAccount(d, null);
    const a = account(d.id); const r = C.ruleAt(a, today); const b = C.billingAt(a, C.monthOf(today)); const has = S.payments.some((p) => p.accountId === a.id);
    d.ruleChanged = r.bp !== bp || r.lab !== d.lab; d.billChanged = b.cabinet !== d.cabinet.trim() || b.form !== d.form;
    if (d.ruleChanged || (d.billChanged && has)) { openSheet('when', { ...d, focus: null, opt: d.ruleChanged && today !== C.firstDay(C.monthOf(today)) ? 'today' : 'month', date: C.firstDay(C.addMonths(C.monthOf(today), 1)) }); return undefined; }
    return saveAccount(d, null);
  },
  'acc-delete': () => { const { id } = sheet.data; closeSheet(); commit(change((n) => { n.accounts = n.accounts.filter((a) => a.id !== id); if (n.settings.lastAccount === id) n.settings.lastAccount = null; }), { text: 'Cont șters', undo: true }); },
  'rule-del': (e) => {
    const { id } = sheet.data; const a = account(id); const locked = C.lockedTouched(S, id, e.from);
    if (locked.length) { $('#sheets .error').textContent = `${cap(fmtMonth(locked[0]))} e blocată. Deblocheaz-o întâi din „De facturat”.`; return; }
    const i = a.rules.findIndex((r) => r.from === e.from);
    commit(change((n) => { const x = n.accounts.find((y) => y.id === id); x.rules.splice(i, 1); x.rules = x.rules.filter((r, j) => !j || r.bp !== x.rules[j - 1].bp || r.lab !== x.rules[j - 1].lab); }), { text: 'Schimbare ștearsă', undo: true });
    const r = C.ruleAt(account(id), today); sheet.data.pct = fmtBp(r.bp).slice(0, -1); sheet.data.lab = r.lab; drawSheet();
  },
  'when-opt': (e) => { sheet.data.opt = e.v; drawSheet(); },
  'when-back': () => openSheet('account', { ...sheet.data }),
  'when-save': () => { const d = sheet.data; if (whenPlan(d).ok) saveAccount(d, whenFrom(d)); },
  reorder: () => { ui.reorder = !ui.reorder; render(); },
  move: (e) => commit(change((n) => { const i = n.accounts.findIndex((a) => a.id === e.id); const j = i + Number(e.d); if (j < 0 || j >= n.accounts.length) return; [n.accounts[i], n.accounts[j]] = [n.accounts[j], n.accounts[i]]; })),
  theme: (e) => commit(change((n) => { n.settings.theme = e.v; })),

  'pin-key': (e) => pinKey(e.k),
  'pin-next': () => { const d = sheet.data; if (d.value.length >= 4 && !d.busy) d.next(d.value); },
  'pin-on': () => askNewPin('Cod de acces', (pin) => showCode(false, async (code) => { await St.enableVault(S, pin, code); St.clearTries(); lastUse = Date.now(); closeSheet(); render(); toast('Codul de acces e pornit'); })),
  'pin-change': () => askCurrentPin('Schimbă codul', () => askNewPin('Codul nou', async (pin) => { sheet.data.busy = true; drawSheet(); await St.changePin(S, pin); closeSheet(); toast('Cod schimbat'); })),
  'code-new': () => askCurrentPin('Cod de recuperare nou', () => showCode(true, async (code) => { await St.changeCode(S, code); closeSheet(); toast('Codul de recuperare e schimbat'); })),
  'pin-off': () => askCurrentPin('Oprește codul', async () => { await St.disableVault(S); closeSheet(); render(); toast('Codul e oprit. Datele nu mai sunt criptate.'); }),
  'lock-now': () => lockNow(),
  'pin-forgot': () => openSheet('code', { title: 'Am uitat codul', hint: 'Scrie codul de recuperare primit când ai pornit codul de acces. Datele rămân.', value: '', focus: '#f-code', run: async (code) => {
    const state = await St.unlock(lockEnv, { code });
    askNewPin('Alege un cod nou', async (pin) => { sheet.data.busy = true; drawSheet(); await St.changePin(state, pin); closeSheet(); enter(state); toast('Cod schimbat. Codul de recuperare rămâne același.'); });
  } }),
  'face-on': () => askCurrentPin(`Deschide cu ${FACE}`, () => openSheet('face', { bio: null })),
  'face-go': async () => {
    const d = sheet.data; d.busy = true; d.error = ''; drawSheet();
    try {
      if (!d.bio) d.bio = await Face.create(APP);
      else { const s = await Face.secret(d.bio); if (!S) return; await St.setBio(S, d.bio, s); lastUse = Date.now(); closeSheet(); render(); toast(`${cap(FACE)}: pornit`); return; }
    } catch (e) { d.error = faceError(e); }
    d.busy = false; lastUse = Date.now(); if (sheet?.data === d) drawSheet();
  },
  'face-off': () => askCurrentPin(`Oprește ${FACE}`, async () => { await St.setBio(S, null); closeSheet(); render(); toast(`${cap(FACE)}: oprit`); }),
  'face-unlock': async () => {
    const d = lockUi; if (!d || d.busy) return; d.busy = true; d.error = ''; drawLock();
    try { const s = await Face.secret(lockEnv.bio); enter(await St.unlock(lockEnv, { face: s })); } catch (e) { if (lockUi !== d) return; d.busy = false; d.value = ''; d.error = faceError(e); drawLock(); }
  },
  'code-copy': async () => { try { await navigator.clipboard.writeText(sheet.data.code); toast('Cod copiat'); } catch { toast('Nu am putut copia. Scrie-l pe hârtie.'); } },
  'code-ok': async () => {
    const d = sheet.data; if (cleanCode(d.last || '') !== cleanCode(d.code).slice(-4)) { d.error = 'Nu se potrivește. Uită-te la ultimul grup din cod.'; drawSheet(); $('#f-last').focus(); return; }
    d.busy = true; d.error = ''; drawSheet();
    try { await d.save(d.code); } catch { if (sheet?.data === d) { d.busy = false; d.error = 'Nu s-a putut activa. Datele au rămas ca înainte.'; drawSheet(); } }
  },
  'code-go': async () => {
    const d = sheet.data; if (cleanCode(d.value).length !== 16) { d.error = 'Codul are 16 semne, în patru grupuri.'; drawSheet(); return; }
    d.busy = true; d.error = ''; drawSheet();
    try { await d.run(d.value); } catch (e) { if (sheet?.data === d) { d.busy = false; d.error = e.message === 'wrong' ? 'Codul nu e bun. Verifică fiecare semn.' : `Nu a mers: ${e.message}.`; drawSheet(); } }
  },

  backup: () => { doBackup().catch(() => toast('Copia nu s-a putut salva. Încearcă din nou.')); },
  'backup-snooze': () => commit(change((n) => { n.settings.snooze = C.addDays(today, 3); }), { text: 'Îți amintesc peste 3 zile' }),
  restore: () => $('#import-file').click(),
  'demo-clear': () => {
    const next = C.removeDemo(S); const kept = next.accounts.filter((a) => S.accounts.find((x) => x.id === a.id).demo).map((a) => `„${esc(a.name)}”`);
    const n = S.payments.length - next.payments.length; const k = S.accounts.length - next.accounts.length;
    openSheet('confirm', { title: 'Ștergi datele demo?', html: `<p>Se șterg ${plural(k, 'cont', 'conturi')} și ${plural(n, 'încasare', 'încasări')} demo.</p>${kept.length ? `<p>Rămâne ${listRo(kept)}, pentru că ai adăugat încasări în ${kept.length > 1 ? 'ele' : 'el'}.</p>` : ''}${next.accounts.length > kept.length ? '<p>Conturile tale rămân.</p>' : ''}`, yes: 'Șterge datele demo', run: () => { closeSheet(); ui.tab = 'all'; ui.rep.scope = 'all'; ui.view = 'acasa'; commit(next, { text: 'Datele demo sunt șterse', undo: true }); } });
  },
  'demo-load': () => { const d = C.demoState(today); d.settings = { ...S.settings }; ui.view = 'acasa'; ui.tab = 'all'; commit(d); },
  install: async () => { if (ui.installEvent) { const ev = ui.installEvent; ui.installEvent = null; ev.prompt(); await ev.userChoice.catch(() => {}); render(); } else openSheet('install'); },
  'install-hide': () => { ui.installHidden = true; render(); },
  update: () => { ui.reloading = true; ui.update.postMessage('update'); setTimeout(() => location.reload(), 4000); },
};

/* ───────── evenimente ───────── */

document.addEventListener('click', (ev) => {
  const el = ev.target.closest('[data-act]'); if (!el || el.disabled) return;
  const fn = ACT[el.dataset.act]; if (fn) fn({ ...el.dataset });
});
document.addEventListener('input', (ev) => {
  const el = ev.target; const k = el.dataset.input; if (!k || !sheet) return;
  if (k === 'field') sheet.data[el.dataset.k] = el.value;
  if (k === 'pay-text') sheet.data[el.dataset.k] = el.value;
  if (k === 'acc-color') { // fereastra nu se reface cât timp paleta telefonului e deschisă
    sheet.data.color = el.value; const l = el.closest('label'); l.dataset.on = 'true'; l.style.setProperty('--c', el.value);
    document.querySelectorAll('.colors [role=radio]').forEach((b) => b.setAttribute('aria-checked', 'false'));
  }
  if (k === 'acc') { sheet.data[el.dataset.k] = el.value; if (sheet.data.error) { sheet.data.error = ''; $('#sheets .error').textContent = ''; } }
});
// Calendarul de pe iPhone rămâne deschis după alegere: textul se schimbă pe loc, ecranul se reface la închidere.
document.addEventListener('change', (ev) => {
  const el = ev.target;
  if (el.id === 'import-file') { const f = el.files[0]; el.value = ''; if (f) pickedBackup(f); return; }
  const k = el.dataset.change; if (!k) return; const v = el.value; if (!C.isDate(v) || v < '2000-01-01' || v > '2099-12-31') return;
  const text = el.closest('label').querySelector('span'); text.textContent = fmtDate(v); let redraw;
  if (k === 'pay-date') { sheet.data.date = v; updatePay(); redraw = () => { if (sheet?.name === 'pay') drawSheet(); }; }
  if (k === 'when-date') { sheet.data.date = v; redraw = () => { if (sheet?.name === 'when') drawSheet(); }; }
  if (k === 'rep-date') { const r = ui.rep; r[el.dataset.k] = v; if (r.from > r.to) { if (el.dataset.k === 'from') r.to = v; else r.from = v; } r.bar = null; redraw = render; }
  if (isIOS && document.activeElement === el) el.addEventListener('blur', redraw, { once: true }); else redraw();
});
document.addEventListener('click', (ev) => { const el = ev.target; if (el.matches?.('input[type=date]') && !isIOS) { try { el.showPicker(); } catch { /* deja deschis */ } } });
document.addEventListener('focusin', (ev) => { if (ev.target.matches('input[type=text]')) $('#sheets .sheet')?.classList.add('typing'); });
document.addEventListener('focusout', (ev) => { if (ev.target.matches('input[type=text]')) setTimeout(() => { if (!document.activeElement?.matches('input[type=text]')) $('#sheets .sheet')?.classList.remove('typing'); }, 350); });
document.addEventListener('keydown', (ev) => {
  if ((sheet?.name === 'pin' || (!sheet && lockUi)) && /^[0-9]$|^Backspace$/.test(ev.key)) { ev.preventDefault(); pinKey(ev.key === 'Backspace' ? 'back' : ev.key); return; }
  if (sheet?.name === 'pin' && ev.key === 'Enter') { ev.preventDefault(); ACT['pin-next'](); return; }
  if (!sheet) return;
  if (ev.key === 'Escape') { ev.preventDefault(); closeSheet(); return; }
  if (ev.key === 'Tab') { const f = [...$('#sheets .sheet').querySelectorAll('button:not(:disabled),input')]; if (!f.length) return; const i = f.indexOf(document.activeElement); if (ev.shiftKey && i <= 0) { ev.preventDefault(); f.at(-1).focus(); } else if (!ev.shiftKey && i === f.length - 1) { ev.preventDefault(); f[0].focus(); } return; }
  const inField = ev.target.matches('input');
  if (ev.key === 'Enter' && inField) { ev.preventDefault(); ev.target.blur(); if (['account', 'pay'].includes(sheet.name)) { const x = [...document.querySelectorAll('#sheets input[type=text]')]; const n = x[x.indexOf(ev.target) + 1]; if (n) n.focus(); } return; }
  if (sheet.name !== 'pay' || inField || ev.ctrlKey || ev.metaKey) return;
  if (/^[0-9.,]$/.test(ev.key)) { ev.preventDefault(); key(ev.key); } else if (ev.key === 'Backspace') { ev.preventDefault(); key('back'); } else if (ev.key === 'Enter' && !ev.target.matches('button')) { ev.preventDefault(); ACT['pay-save'](); }
});
document.addEventListener('paste', (ev) => { if (sheet?.name !== 'pay' || ev.target.matches('input')) return; const b = C.parseLei(ev.clipboardData.getData('text')); if (b) { sheet.data[sheet.data.field] = rawOf(b); sheet.data.fresh = null; updatePay(); } else toast('Textul copiat nu e o sumă'); });

// Fereastra rămâne deasupra tastaturii telefonului
const vv = window.visualViewport;
if (vv) {
  const fitKb = (ev) => {
    const root = document.documentElement.style; const kb = Math.max(0, Math.round(innerHeight - vv.height - vv.offsetTop));
    root.setProperty('--kb', `${kb}px`); root.setProperty('--vt', `${Math.max(0, Math.round(vv.offsetTop))}px`);
    const f = document.activeElement; if (ev.type === 'resize' && kb && f?.matches('#sheets input[type=text]')) f.scrollIntoView({ block: 'center' });
  };
  vv.addEventListener('resize', fitKb); vv.addEventListener('scroll', fitKb);
}

matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => S && applyTheme());
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); ui.installEvent = e; render(); });
window.addEventListener('appinstalled', () => { ui.installEvent = null; ui.installHidden = true; render(); });
window.addEventListener('resize', () => { if (S && !sheet) render(); });

// Telefonul ține aplicația deschisă zile întregi: la revenire verifică dacă s-a schimbat ziua
function wake() {
  const t = C.todayISO(); if (t === today) return;
  const was = C.monthOf(today); const now = C.monthOf(t); if (sheet?.name === 'pay' && !sheet.data.id && sheet.data.date === today) sheet.data.date = t;
  today = t; if (ui.month === was) ui.month = now; if (ui.rep.anchor === was) ui.rep.anchor = now;
  render(); if (sheet) drawSheet();
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') {
    if (S && St.hasVault() && Date.now() - lastUse > IDLE * 60000) lockNow();
    document.documentElement.classList.remove('veil'); wake(); checkUpdate();
  } else if (S && St.hasVault()) document.documentElement.classList.add('veil'); // sumele nu rămân vizibile în lista de aplicații
});
setInterval(wake, 60000);
St.onOutsideChange((s) => { if (!s) { location.reload(); return; } if (S && s.rev > S.rev) { S = s; render(); } });

/* ───────── offline și actualizări ───────── */

let reg = null; let lastCheck = 0;
function checkUpdate() { if (reg && Date.now() - lastCheck > 3600e3) { lastCheck = Date.now(); reg.update().catch(() => {}); } }
async function startOffline() {
  if (!('serviceWorker' in navigator)) return;
  try {
    reg = await navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }); lastCheck = Date.now();
    const ready = (w) => { if (w && navigator.serviceWorker.controller) { ui.update = w; render(); } };
    ready(reg.waiting);
    reg.addEventListener('updatefound', () => { const w = reg.installing; w.addEventListener('statechange', () => { if (w.state === 'installed') ready(w); }); });
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (ui.reloading) location.reload(); });
    navigator.serviceWorker.ready.then((r) => r.active.postMessage('check'));
  } catch { /* aplicația merge și fără, dar numai cu internet */ }
}

/* ───────── pornire ───────── */

Face.available().then((v) => { ui.face = v; if (v && S && ui.view === 'setari' && !sheet) render(); });

(async () => {
  const got = await St.load();
  if (got.locked) { showLock(got.locked); startOffline(); return; }
  if (got.broken) {
    $('#view').innerHTML = `<div class="page"><div class="empty first"><h2>Datele nu pot fi citite</h2><p>Nu am șters nimic. Descarcă datele așa cum sunt și păstrează fișierul, apoi pune o copie de siguranță.</p>${btn('raw', 'Descarcă datele', 'solid')}${btn('restore', 'Pune datele dintr-o copie', '')}</div></div>`;
    S = null; ACT.raw = () => deliver(new Blob([got.broken], { type: 'application/json' }), `${slug(APP)}-date-brute-${today}.json`);
    pickedBackup = (file) => readPicked(file, (b) => commit(b.state, { text: 'Datele din copie sunt puse' }), (e) => toast(`Copia nu poate fi folosită: ${e.message}`));
    startOffline(); return;
  }
  S = got.state || C.demoState(today);
  if (!got.state) St.save(S).catch(() => {});
  render(); startOffline();
  if (navigator.storage?.persist) navigator.storage.persist().catch(() => {});
})();
