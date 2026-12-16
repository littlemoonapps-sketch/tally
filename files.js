// Fișiere create direct pe telefon, fără internet: Excel (.xlsx) și PDF.
import { fmtLei, fmtBp, fmtDate, fmtMonth, cap, billingAt, ruleAt, monthOf, shares } from './calc.js';

/* ───────── conținutul raportului, comun pentru PDF și Excel ───────── */

export function reportData(state, totals, { title, period, withList, withNotes, withPatients }) {
  const shown = totals.accounts.filter((t) => t.count);
  const sh = shares(shown.map((t) => t.due));
  const formAt = (t) => { const ms = [...t.months.keys()]; const b = billingAt(t.account, ms.sort().at(-1)); return [b.cabinet, b.form].filter(Boolean).join(', '); };
  const ids = new Map(shown.map((t) => [t.account.id, t.account]));
  const list = !withList ? [] : state.payments.filter((p) => ids.has(p.accountId) && p.date >= totals.from && p.date <= totals.to)
    .sort((a, b) => a.date.localeCompare(b.date) || a.at - b.at)
    .map((p) => { const a = ids.get(p.accountId); const r = ruleAt(a, p.date); return { date: p.date, account: a.name, amount: p.amount, lab: r.lab ? p.lab : 0, bp: r.bp, patient: withPatients ? p.patient || '' : '', procedure: withPatients ? p.procedure || '' : '', note: withNotes ? p.note : '' }; });
  return {
    title, period, withNotes, withPatients, withDetails: !!(withNotes || withPatients), list,
    accounts: shown.map((t, i) => ({ name: t.account.name, billing: formAt(t), rates: t.rates, gross: t.gross, lab: t.lab, due: t.due, share: sh[i] })),
    months: [...totals.byMonth.values()].sort((a, b) => a.month.localeCompare(b.month)),
    hasLab: totals.lab > 0, gross: totals.gross, lab: totals.lab, due: totals.due,
  };
}

/* ───────── ZIP necomprimat ───────── */

const CRC = (() => { const t = new Uint32Array(256); for (let i = 0; i < 256; i++) { let c = i; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[i] = c >>> 0; } return t; })();
const crc32 = (b) => { let c = 0xffffffff; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
function zip(files) {
  const enc = new TextEncoder(); const parts = []; const central = []; let offset = 0;
  const d = new Date(); const time = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1); const day = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
  for (const [name, text] of files) {
    const n = enc.encode(name); const data = enc.encode(text); const crc = crc32(data);
    const common = (v) => { v.setUint16(0, 20, true); v.setUint16(2, 0x0800, true); v.setUint16(4, 0, true); v.setUint16(6, time, true); v.setUint16(8, day, true); v.setUint32(10, crc, true); v.setUint32(14, data.length, true); v.setUint32(18, data.length, true); v.setUint16(22, n.length, true); };
    const h = new Uint8Array(30); const hv = new DataView(h.buffer); hv.setUint32(0, 0x04034b50, true); common(new DataView(h.buffer, 4));
    const c = new Uint8Array(46); const cv = new DataView(c.buffer); cv.setUint32(0, 0x02014b50, true); cv.setUint16(4, 20, true); common(new DataView(c.buffer, 6)); cv.setUint32(42, offset, true);
    parts.push(h, n, data); central.push(c, n); offset += 30 + n.length + data.length;
  }
  const size = central.reduce((s, x) => s + x.length, 0);
  const e = new Uint8Array(22); const ev = new DataView(e.buffer); ev.setUint32(0, 0x06054b50, true); ev.setUint16(8, files.length, true); ev.setUint16(10, files.length, true); ev.setUint32(12, size, true); ev.setUint32(16, offset, true);
  return new Blob([...parts, ...central, e], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}

/* ───────── Excel ───────── */

const xml = (s) => String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f￾￿]/g, '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const colName = (i) => String.fromCharCode(65 + i);
const serial = (iso) => Math.round((Date.parse(`${iso}T00:00:00Z`) - Date.UTC(1899, 11, 30)) / 864e5);
const S = { text: 0, title: 1, head: 2, money: 3, pct: 4, date: 5, totalText: 6, totalMoney: 7, muted: 8, headRight: 9, shares: 10 };

export function makeXlsx(r) {
  const strings = []; const index = new Map();
  const si = (t) => { if (!index.has(t)) { index.set(t, strings.length); strings.push(t); } return index.get(t); };
  const cell = (c, ref) => {
    if (c == null) return '';
    const [v, s = 0, f] = Array.isArray(c) ? c : [c];
    if (v === '') return s ? `<c r="${ref}" s="${s}"/>` : '';
    if (typeof v === 'number') return `<c r="${ref}" s="${s}">${f ? `<f>${xml(f)}</f>` : ''}<v>${v}</v></c>`;
    return `<c r="${ref}" s="${s}" t="s"><v>${si(String(v))}</v></c>`;
  };
  const sheet = (rows, widths, freeze) => `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><sheetViews><sheetView workbookViewId="0" showGridLines="0">${freeze ? `<pane ySplit="${freeze}" topLeftCell="A${freeze + 1}" activePane="bottomLeft" state="frozen"/>` : ''}</sheetView></sheetViews><sheetFormatPr defaultRowHeight="16"/><cols>${widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols><sheetData>${rows.map((row, i) => (row.length ? `<row r="${i + 1}">${row.map((c, j) => cell(c, colName(j) + (i + 1))).join('')}</row>` : '')).join('')}</sheetData><pageMargins left="0.5" right="0.5" top="0.6" bottom="0.6" header="0.3" footer="0.3"/><pageSetup paperSize="9" orientation="portrait" fitToWidth="1" fitToHeight="0"/></worksheet>`;
  const lei = (b) => b / 100;
  const sum = (col, a, b) => `SUM(${col}${a}:${col}${b})`;

  // Sumar
  const rows = [[[r.title, S.title]], [[r.period, S.muted]], [], []];
  const lab = r.hasLab;
  rows[3] = [['Cont', S.head], ['Cabinet, facturare', S.head], ['Procent', S.headRight], ['Încasări (lei)', S.headRight], ...(lab ? [['Laborator (lei)', S.headRight]] : []), ['Sumă cuvenită (lei)', S.headRight], ['Pondere', S.headRight]];
  const a0 = rows.length + 1;
  for (const a of r.accounts) rows.push([a.name, a.billing, a.rates.length === 1 ? [a.rates[0] / 10000, S.pct] : [a.rates.map(fmtBp).join(' / '), S.text], [lei(a.gross), S.money], ...(lab ? [[lei(a.lab), S.money]] : []), [lei(a.due), S.money], [a.share / 1000, S.shares]]);
  const a1 = rows.length; const dueCol = lab ? 'F' : 'E';
  rows.push([['Total', S.totalText], ['', S.totalText], ['', S.totalText], [lei(r.gross), S.totalMoney, sum('D', a0, a1)], ...(lab ? [[lei(r.lab), S.totalMoney, sum('E', a0, a1)]] : []), [lei(r.due), S.totalMoney, sum(dueCol, a0, a1)], ['', S.totalText]]);
  if (r.months.length > 1) {
    rows.push([], [['Luna', S.head], ['', S.head], ['', S.head], ['Încasări (lei)', S.headRight], ...(lab ? [['Laborator (lei)', S.headRight]] : []), ['Sumă cuvenită (lei)', S.headRight]]);
    const m0 = rows.length + 1;
    for (const m of r.months) rows.push([cap(fmtMonth(m.month)), null, null, [lei(m.gross), S.money], ...(lab ? [[lei(m.lab), S.money]] : []), [lei(m.due), S.money]]);
    const m1 = rows.length;
    rows.push([['Total', S.totalText], ['', S.totalText], ['', S.totalText], [lei(r.gross), S.totalMoney, sum('D', m0, m1)], ...(lab ? [[lei(r.lab), S.totalMoney, sum('E', m0, m1)]] : []), [lei(r.due), S.totalMoney, sum(dueCol, m0, m1)]]);
  }
  const sheets = [['Sumar', sheet(rows, [26, 26, 14, 16, ...(lab ? [16] : []), 20, 11], 0)]];

  // Încasări
  if (r.list.length) {
    const l = [[['Data', S.head], ['Cont', S.head], ['Încasat (lei)', S.headRight], ...(lab ? [['Laborator (lei)', S.headRight]] : []), ['Procent', S.headRight], ...(r.withPatients ? [['Pacient', S.head], ['Manoperă', S.head]] : []), ...(r.withNotes ? [['Notă', S.head]] : [])]];
    for (const p of r.list) l.push([[serial(p.date), S.date], p.account, [lei(p.amount), S.money], ...(lab ? [[lei(p.lab), S.money]] : []), [p.bp / 10000, S.pct], ...(r.withPatients ? [p.patient, p.procedure] : []), ...(r.withNotes ? [p.note] : [])]);
    const n = l.length;
    l.push([['Total', S.totalText], ['', S.totalText], [lei(r.gross), S.totalMoney, sum('C', 2, n)], ...(lab ? [[lei(r.lab), S.totalMoney, sum('D', 2, n)]] : []), ['', S.totalText], ...(r.withPatients ? [['', S.totalText], ['', S.totalText]] : []), ...(r.withNotes ? [['', S.totalText]] : [])]);
    sheets.push(['Încasări', sheet(l, [13, 28, 16, ...(lab ? [16] : []), 11, ...(r.withPatients ? [26, 28] : []), ...(r.withNotes ? [36] : [])], 1)]);
  }

  const H = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n'; const NS = 'http://schemas.openxmlformats.org';
  const xf = (num, font, fill, border, align) => `<xf numFmtId="${num}" fontId="${font}" fillId="${fill}" borderId="${border}" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1"${align ? ` applyAlignment="1"><alignment horizontal="${align}"/></xf>` : '/>'}`;
  const styles = `${H}<styleSheet xmlns="${NS}/spreadsheetml/2006/main"><numFmts count="2"><numFmt numFmtId="164" formatCode="dd\\.mm\\.yyyy"/><numFmt numFmtId="165" formatCode="0.0%"/></numFmts><fonts count="4"><font><sz val="11"/><color rgb="FF34291F"/><name val="Calibri"/><family val="2"/></font><font><b/><sz val="16"/><color rgb="FF34291F"/><name val="Calibri"/><family val="2"/></font><font><b/><sz val="11"/><color rgb="FF34291F"/><name val="Calibri"/><family val="2"/></font><font><sz val="11"/><color rgb="FF6F5F4F"/><name val="Calibri"/><family val="2"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFF3E6D6"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border><left/><right/><top style="thin"><color rgb="FF98653F"/></top><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="11">${[
    xf(0, 0, 0, 0), xf(0, 1, 0, 0), xf(0, 2, 2, 0), xf(4, 0, 0, 0), xf(10, 0, 0, 0), xf(164, 0, 0, 0, 'left'), xf(0, 2, 0, 1), xf(4, 2, 0, 1), xf(0, 3, 0, 0), xf(0, 2, 2, 0, 'right'), xf(165, 0, 0, 0)].join('')}</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;
  return zip([
    ['[Content_Types].xml', `${H}<Types xmlns="${NS}/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/><Override PartName="/xl/sharedStrings.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sharedStrings+xml"/></Types>`],
    ['_rels/.rels', `${H}<Relationships xmlns="${NS}/package/2006/relationships"><Relationship Id="rId1" Type="${NS}/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ['xl/workbook.xml', `${H}<workbook xmlns="${NS}/spreadsheetml/2006/main" xmlns:r="${NS}/officeDocument/2006/relationships"><sheets>${sheets.map(([n], i) => `<sheet name="${n}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`],
    ['xl/_rels/workbook.xml.rels', `${H}<Relationships xmlns="${NS}/package/2006/relationships">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${NS}/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId8" Type="${NS}/officeDocument/2006/relationships/styles" Target="styles.xml"/><Relationship Id="rId9" Type="${NS}/officeDocument/2006/relationships/sharedStrings" Target="sharedStrings.xml"/></Relationships>`],
    ['xl/styles.xml', styles],
    ...sheets.map(([, x], i) => [`xl/worksheets/sheet${i + 1}.xml`, x]),
    ['xl/sharedStrings.xml', `${H}<sst xmlns="${NS}/spreadsheetml/2006/main" uniqueCount="${strings.length}">${strings.map((t) => `<si><t xml:space="preserve">${xml(t)}</t></si>`).join('')}</sst>`],
  ]);
}

/* ───────── PDF ───────── */

function readFont(buf) {
  const v = new DataView(buf); const t = {};
  for (let i = 0; i < v.getUint16(4); i++) { const o = 12 + i * 16; t[String.fromCharCode(v.getUint8(o), v.getUint8(o + 1), v.getUint8(o + 2), v.getUint8(o + 3))] = v.getUint32(o + 8); }
  const upm = v.getUint16(t.head + 18); const nh = v.getUint16(t.hhea + 34); const scale = 1000 / upm;
  const adv = (g) => v.getUint16(t.hmtx + Math.min(g, nh - 1) * 4) * scale;
  const map = new Map(); let sub = 0;
  for (let i = 0; i < v.getUint16(t.cmap + 2); i++) { const o = t.cmap + v.getUint32(t.cmap + 4 + i * 8 + 4); if (v.getUint16(o) === 4) sub = o; }
  const sc = v.getUint16(sub + 6) / 2;
  for (let i = 0; i < sc; i++) {
    const end = v.getUint16(sub + 14 + i * 2); const start = v.getUint16(sub + 16 + sc * 2 + i * 2); const delta = v.getUint16(sub + 16 + sc * 4 + i * 2);
    const ro = sub + 16 + sc * 6 + i * 2; const off = v.getUint16(ro);
    for (let c = start; c <= end && c !== 0xffff; c++) { let g = off ? v.getUint16(ro + off + (c - start) * 2) : c; if (g || !off) g = (g + delta) & 0xffff; if (g) map.set(c, g); }
  }
  const box = [36, 38, 40, 42].map((o) => Math.round(v.getInt16(t.head + o) * scale));
  return { bytes: new Uint8Array(buf), map, adv, box, asc: Math.round(v.getInt16(t.hhea + 4) * scale), desc: Math.round(v.getInt16(t.hhea + 6) * scale) };
}
// Semnele pe care fontul nu le are (de exemplu emoji) se înlocuiesc, ca să nu apară pătrate
const clean = (font, s) => [...String(s).replace(/[️‍]/g, '').replace(/−/g, '–')].map((ch) => (font.map.has(ch.codePointAt(0)) ? ch : /\s/.test(ch) ? ' ' : '?')).join('');
const widthOf = (font, s, size) => [...s].reduce((w, ch) => w + font.adv(font.map.get(ch.codePointAt(0)) || 0), 0) * size / 1000;
function fit(font, s, size, max) { let t = clean(font, s); if (widthOf(font, t, size) <= max) return t; while (t && widthOf(font, `${t}…`, size) > max) t = t.slice(0, -1); return `${t.trimEnd()}…`; }

export function makePdf(r, fontBuffers, { appName, today }) {
  const F = { r: readFont(fontBuffers.regular), b: readFont(fontBuffers.bold) };
  const W = 595.28; const H = 841.89; const M = 48; const R = W - M;
  const INK = '0.204 0.161 0.122'; const MUTED = '0.435 0.373 0.310'; const ACCENT = '0.596 0.396 0.247'; const TINT = '0.953 0.902 0.839'; const LINE = '0.898 0.843 0.761';
  const pages = []; let out; let y;
  const hex = (font, s) => [...s].map((ch) => (font.map.get(ch.codePointAt(0)) || 0).toString(16).padStart(4, '0')).join('');
  const text = (x, yy, s, { f = 'r', size = 10, color = INK, align = 'l', max = 999 } = {}) => {
    const t = fit(F[f], s, size, max); const w = widthOf(F[f], t, size); const px = align === 'r' ? x - w : x;
    out.push(`BT /${f === 'r' ? 'F1' : 'F2'} ${size} Tf ${color} rg ${px.toFixed(2)} ${(H - yy).toFixed(2)} Td <${hex(F[f], t)}> Tj ET`); return w;
  };
  const rect = (x, yy, w, h, color) => out.push(`${color} rg ${x.toFixed(2)} ${(H - yy - h).toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re f`);
  const newPage = () => { out = []; pages.push(out); y = M; };
  const need = (h, again) => { if (y + h > H - M - 24) { newPage(); if (again) again(); } };

  newPage();
  y += 18; text(M, y, r.title, { f: 'b', size: 22, max: R - M }); y += 20; text(M, y, r.period, { size: 12, color: MUTED }); y += 40;
  text(M, y, 'Sumă cuvenită', { size: 11, color: MUTED }); text(M + 270, y, 'Încasări', { size: 11, color: MUTED }); y += 30;
  text(M, y, `${fmtLei(r.due)} lei`, { f: 'b', size: 28, color: ACCENT, max: 260 }); text(M + 270, y, `${fmtLei(r.gross)} lei`, { f: 'b', size: 18, max: 220 });
  if (r.hasLab) { y += 18; text(M + 270, y, `din care laborator ${fmtLei(r.lab)} lei`, { size: 10, color: MUTED }); }
  y += 34;

  // cols: [titlu, poziție x, lățime, aliniere]
  const table = (cols, rows, total) => {
    const head = () => { rect(M, y, R - M, 22, TINT); cols.forEach(([t, x, w, a]) => text(a === 'r' ? x + w : x, y + 14.5, t, { f: 'b', size: 9.5, align: a, max: w })); y += 22; };
    need(22 + 40, null); head();
    for (const row of rows) {
      const h = row.some((c) => Array.isArray(c)) ? 32 : 21; need(h, head);
      row.forEach((c, i) => { const [, x, w, a] = cols[i]; const [main, sub] = Array.isArray(c) ? c : [c]; text(a === 'r' ? x + w : x, y + 14, main, { size: 10, align: a, max: w }); if (sub) text(x, y + 25.5, sub, { size: 8.5, color: MUTED, max: w }); });
      y += h; rect(M, y, R - M, 0.6, LINE);
    }
    if (total) { need(26, head); rect(M, y, R - M, 1.2, ACCENT); total.forEach((c, i) => { if (c) { const [, x, w, a] = cols[i]; text(a === 'r' ? x + w : x, y + 17, c, { f: 'b', size: 10.5, align: a, max: w }); } }); y += 26; }
    y += 24;
  };
  const P = 8; const lab = r.hasLab; const L = M + P; const E = R - P;
  const c1 = [['Cont', L, lab ? 150 : 190], ['Procent', lab ? 210 : 250, lab ? 70 : 80, 'r'], ['Încasări', lab ? 285 : 340, lab ? 80 : 95, 'r'], ...(lab ? [['Laborator', 370, 75, 'r']] : []), ['Sumă cuvenită', E - 88, 88, 'r']];
  table(c1, r.accounts.map((a) => [a.billing && a.billing !== a.name ? [a.name, a.billing] : a.name, a.rates.map(fmtBp).join(' / '), fmtLei(a.gross), ...(lab ? [fmtLei(a.lab)] : []), fmtLei(a.due)]), ['Total', '', fmtLei(r.gross), ...(lab ? [fmtLei(r.lab)] : []), fmtLei(r.due)]);
  if (r.months.length > 1) {
    const c2 = [['Luna', L, 170], ['Încasări', c1[2][1], c1[2][2], 'r'], ...(lab ? [['Laborator', 370, 75, 'r']] : []), ['Sumă cuvenită', E - 88, 88, 'r']];
    table(c2, r.months.map((m) => [cap(fmtMonth(m.month)), fmtLei(m.gross), ...(lab ? [fmtLei(m.lab)] : []), fmtLei(m.due)]));
  }
  if (r.list.length) {
    need(90, null); text(M, y + 6, 'Lista încasărilor', { f: 'b', size: 13 }); y += 18;
    const n = r.withDetails; const detail = (p) => { const x = [p.patient, p.procedure, p.note].filter(Boolean); return x.length > 1 ? [x[0], x.slice(1).join(', ')] : x[0] || ''; };
    const c3 = n
      ? [['Data', L, 62], ['Cont', L + 64, 92], [r.withPatients ? 'Pacient, manoperă' : 'Notă', L + 162, lab ? 120 : 172], ...(lab ? [['Laborator', L + 284, 60, 'r']] : []), ['Procent', E - 138, 50, 'r'], ['Încasat', E - 82, 82, 'r']]
      : [['Data', L, 66], ['Cont', L + 76, 190], ...(lab ? [['Laborator', L + 270, 72, 'r']] : []), ['Procent', E - 138, 50, 'r'], ['Încasat', E - 82, 82, 'r']];
    table(c3, r.list.map((p) => [fmtDate(p.date), p.account, ...(n ? [detail(p)] : []), ...(lab ? [p.lab ? fmtLei(p.lab) : ''] : []), fmtBp(p.bp), fmtLei(p.amount)]), ['Total', '', ...(n ? [''] : []), ...(lab ? [fmtLei(r.lab)] : []), '', fmtLei(r.gross)]);
  }
  pages.forEach((p, i) => { out = p; text(M, H - 32, `Generat cu ${appName}, ${fmtDate(today)}. Sumele sunt în lei.`, { size: 8.5, color: MUTED }); text(R, H - 32, `${i + 1} / ${pages.length}`, { size: 8.5, color: MUTED, align: 'r' }); });

  // asamblarea fișierului
  const enc = new TextEncoder(); const objs = []; const add = (dict, stream) => { objs.push([dict, stream]); return objs.length; };
  const fontObj = (f, name) => {
    const file = add(`<< /Length ${f.bytes.length} /Length1 ${f.bytes.length} >>`, f.bytes);
    const desc = add(`<< /Type /FontDescriptor /FontName /${name} /Flags 32 /FontBBox [${f.box.join(' ')}] /ItalicAngle 0 /Ascent ${f.asc} /Descent ${f.desc} /CapHeight 700 /StemV 80 /FontFile2 ${file} 0 R >>`);
    const pairs = [...f.map].sort((a, b) => a[1] - b[1]); const seen = new Set(); const uniq = pairs.filter(([, g]) => !seen.has(g) && seen.add(g));
    const cid = add(`<< /Type /Font /Subtype /CIDFontType2 /BaseFont /${name} /CIDSystemInfo << /Registry (Adobe) /Ordering (Identity) /Supplement 0 >> /FontDescriptor ${desc} 0 R /CIDToGIDMap /Identity /DW 600 /W [${uniq.map(([, g]) => `${g} [${Math.round(f.adv(g))}]`).join(' ')}] >>`);
    let cm = '/CIDInit /ProcSet findresource begin 12 dict begin begincmap /CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def /CMapName /Adobe-Identity-UCS def /CMapType 2 def 1 begincodespacerange <0000> <FFFF> endcodespacerange\n';
    for (let i = 0; i < uniq.length; i += 100) { const part = uniq.slice(i, i + 100); cm += `${part.length} beginbfchar\n${part.map(([c, g]) => `<${g.toString(16).padStart(4, '0')}> <${c.toString(16).padStart(4, '0')}>`).join('\n')}\nendbfchar\n`; }
    const cmb = enc.encode(`${cm}endcmap CMapName currentdict /CMap defineresource pop end end`); const uni = add(`<< /Length ${cmb.length} >>`, cmb);
    return add(`<< /Type /Font /Subtype /Type0 /BaseFont /${name} /Encoding /Identity-H /DescendantFonts [${cid} 0 R] /ToUnicode ${uni} 0 R >>`);
  };
  const f1 = fontObj(F.r, 'AAAAAA+FunnelDisplay-Regular'); const f2 = fontObj(F.b, 'AAAAAB+FunnelDisplay-SemiBold');
  const tree = objs.length + pages.length * 2 + 1;
  const kids = pages.map((p) => { const c = enc.encode(p.join('\n')); const s = add(`<< /Length ${c.length} >>`, c); return add(`<< /Type /Page /Parent ${tree} 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /Font << /F1 ${f1} 0 R /F2 ${f2} 0 R >> >> /Contents ${s} 0 R >>`); });
  add(`<< /Type /Pages /Kids [${kids.map((k) => `${k} 0 R`).join(' ')}] /Count ${kids.length} >>`);
  const cat = add(`<< /Type /Catalog /Pages ${tree} 0 R /Lang (ro-RO) >>`);
  const u16 = (s) => `<FEFF${[...s].map((c) => c.codePointAt(0)).filter((c) => c < 65536).map((c) => c.toString(16).padStart(4, '0')).join('')}>`;
  const info = add(`<< /Title ${u16(`${r.title}, ${r.period}`)} /Producer ${u16(appName)} >>`);
  const chunks = []; let pos = 0; const push = (x) => { const b = typeof x === 'string' ? enc.encode(x) : x; chunks.push(b); pos += b.length; };
  push('%PDF-1.7\n'); push(new Uint8Array([37, 226, 227, 207, 211, 10])); const offs = [];
  objs.forEach(([d, s], i) => { offs.push(pos); push(`${i + 1} 0 obj\n${d}\n`); if (s) { push('stream\n'); push(s); push('\nendstream\n'); } push('endobj\n'); });
  const xref = pos;
  push(`xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${offs.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${objs.length + 1} /Root ${cat} 0 R /Info ${info} 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  return new Blob(chunks, { type: 'application/pdf' });
}
