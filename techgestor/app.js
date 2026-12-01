/* ---------------------- estado ---------------------- */
/* APP_VERSION vem de techgestor/version.js (conferido contra VERSION no build). */
const DB_VERSION = 3;
const DB_KEY = 'techgestor.v2';
const PREIMPORT_KEY = 'techgestor.v2.preimport';
const TIMER_KEY = 'techgestor.timer';
const OLD_KEYS = ['techgestor.v1'];

const S = {
  tab: 'inicio',
  stack: [{ name: 'inicio' }],
  month: curMonth(),
  q: {},
  timer: null,
  vault: false,
  pin: '',
  shown: new Set(),
  listRender: null,
  key: null,      // CryptoKey do cofre, só em memória
  secrets: {},    // senhas decifradas, só em memória
  saveError: false,
  lastScreen: '',
  lastActivity: Date.now(),
  backups: null,   // lista de cópias no aparelho (preenchida por app.backup.js)
  backupDir: ''
};

function emptyDB() {
  return {
    version: DB_VERSION,
    onboarded: false,
    clients: [],
    items: [],
    entries: [],
    moves: [],
    creds: [],
    invoices: [],
    settings: {
      theme: 'light',
      autoSend: false,
      sendDay: 5,
      autoBackup: true,      // cópia automática na memória do aparelho
      lastAutoBackup: 0,     // instante (ms) da última cópia automática
      nextInvoice: 1,
      pin: '',           // legado: só existe até o cofre ser cifrado
      vault: null,       // { v, iter, salt, check }
      pinFails: 0,       // tentativas erradas seguidas
      pinLockUntil: 0,   // teclado do cofre bloqueado até este instante
      tech: { name: '', doc: '', email: '', phone: '', rate: 0 },
      pay: { pix: '', bank: '' }
    }
  };
}

function str(v) {
  return typeof v === 'string' ? v : (v == null ? '' : String(v));
}

function normalize(raw) {
  const db = emptyDB();
  if (!raw || typeof raw !== 'object') return db;

  ['clients', 'items', 'entries', 'moves', 'creds', 'invoices'].forEach(k => {
    db[k] = Array.isArray(raw[k]) ? raw[k].filter(x => x && typeof x === 'object') : [];
  });

  const st = raw.settings && typeof raw.settings === 'object' ? raw.settings : {};
  db.settings = Object.assign(db.settings, st);
  db.settings.tech = Object.assign(emptyDB().settings.tech, st.tech && typeof st.tech === 'object' ? st.tech : {});
  db.settings.pay = Object.assign(emptyDB().settings.pay, st.pay && typeof st.pay === 'object' ? st.pay : {});
  db.settings.pin = str(st.pin);
  db.settings.vault = st.vault && typeof st.vault === 'object' && st.vault.salt ? st.vault : null;
  db.settings.pinFails = Math.max(0, Math.round(num(st.pinFails)));
  db.settings.pinLockUntil = Math.max(0, Number(st.pinLockUntil) || 0);
  db.settings.theme = st.theme === 'dark' ? 'dark' : 'light';
  db.settings.autoSend = !!st.autoSend;
  db.settings.sendDay = Math.min(28, Math.max(1, Number(st.sendDay) || 5));
  db.settings.autoBackup = st.autoBackup !== false;
  db.settings.lastAutoBackup = Math.max(0, Number(st.lastAutoBackup) || 0);
  db.settings.nextInvoice = Math.max(1, Number(st.nextInvoice) || 1);
  db.onboarded = !!raw.onboarded;
  db.version = DB_VERSION;

  db.clients = db.clients.map(c => ({
    id: str(c.id) || uid('cl'),
    name: str(c.name),
    email: str(c.email),
    phone: str(c.phone),
    doc: str(c.doc),
    address: str(c.address),
    notes: str(c.notes),
    rate: num(c.rate)
  }));

  db.items = db.items.map(it => ({
    id: str(it.id) || uid('it'),
    name: str(it.name),
    category: str(it.category) || 'Geral',
    qty: Math.max(0, Math.round(num(it.qty))),
    minQty: Math.max(0, Math.round(num(it.minQty))),
    costPrice: num(it.costPrice),
    salePrice: num(it.salePrice)
  }));

  db.entries = db.entries.map(e => ({
    id: str(e.id) || uid('entry'),
    clientId: str(e.clientId),
    date: /^\d{4}-\d{2}-\d{2}/.test(str(e.date)) ? str(e.date).slice(0, 10) : todayISO(),
    hours: num(e.hours),
    workedMinutes: e.workedMinutes == null ? null : num(e.workedMinutes),
    billedMinutes: e.billedMinutes == null ? null : num(e.billedMinutes),
    arrival: str(e.arrival),
    departure: str(e.departure),
    returnOf: str(e.returnOf),
    returnDate: str(e.returnDate),
    rate: e.rate == null ? null : num(e.rate),
    description: str(e.description),
    chamado: str(e.chamado),
    source: e.source === 'timer' ? 'timer' : 'manual'
  }));

  db.moves = db.moves.map(m => ({
    id: str(m.id) || uid('mv'),
    itemId: str(m.itemId),
    type: m.type === 'out' ? 'out' : 'in',
    qty: Math.max(0, Math.round(num(m.qty))),
    clientId: m.clientId ? str(m.clientId) : null,
    date: /^\d{4}-\d{2}-\d{2}/.test(str(m.date)) ? str(m.date).slice(0, 10) : todayISO(),
    note: str(m.note),
    itemName: str(m.itemName),
    salePrice: m.salePrice == null ? null : num(m.salePrice)
  }));

  db.creds = db.creds.map(p => ({
    id: str(p.id) || uid('cr'),
    clientId: str(p.clientId),
    service: str(p.service),
    username: str(p.username),
    password: str(p.password),
    enc: p.enc && typeof p.enc === 'object' ? p.enc : null,
    url: str(p.url),
    notes: str(p.notes)
  }));

  db.invoices = db.invoices.map(i => ({
    id: str(i.id) || uid('inv'),
    clientId: str(i.clientId),
    month: /^\d{4}-\d{2}$/.test(str(i.month)) ? str(i.month) : curMonth(),
    number: str(i.number),
    status: ['pendente', 'enviado', 'pago'].indexOf(i.status) >= 0 ? i.status : 'pendente',
    createdAt: str(i.createdAt),
    sentAt: i.sentAt ? str(i.sentAt) : null,
    items: Array.isArray(i.items) ? i.items : [],
    partItems: Array.isArray(i.partItems) ? i.partItems : [],
    hours: num(i.hours),
    hoursValue: num(i.hoursValue),
    rate: i.rate == null ? null : num(i.rate),
    parts: num(i.parts),
    total: num(i.total),
    client: i.client && typeof i.client === 'object' ? invoiceClientDetails(i.client) : null,
    tech: i.tech && typeof i.tech === 'object' ? i.tech : null,
    pay: i.pay && typeof i.pay === 'object' ? i.pay : null
  }));
  db.invoices.forEach(inv => {
    const client = db.clients.find(c => c.id === inv.clientId);
    if (!inv.client && client) inv.client = invoiceClientDetails(client);
    if (inv.status === 'pago') {
      if (!inv.tech) inv.tech = { ...db.settings.tech };
      if (!inv.pay) inv.pay = { ...db.settings.pay };
    }
  });

  return db;
}

function loadDB() {
  try {
    OLD_KEYS.forEach(k => localStorage.removeItem(k));
  } catch (e) {}
  try {
    const raw = localStorage.getItem(DB_KEY);
    return normalize(raw ? JSON.parse(raw) : null);
  } catch (e) {
    return emptyDB();
  }
}

let DB = loadDB();

function persist() {
  try {
    localStorage.setItem(DB_KEY, JSON.stringify(DB));
  } catch (e) {
    S.saveError = true;
    toast('Não foi possível salvar neste aparelho. Libere espaço antes de continuar.');
    return false;
  }
  S.saveError = false;
  /* app.backup.js grava uma cópia na memória do aparelho, com atraso. */
  if (typeof scheduleAutoBackup === 'function') scheduleAutoBackup();
  return true;
}

function saveDB(next) {
  const previous = DB;
  DB = next;
  if (persist()) return true;
  DB = previous;
  return false;
}

/* ---------------------- cronômetro persistido ---------------------- */
function saveTimer() {
  try {
    if (S.timer) localStorage.setItem(TIMER_KEY, JSON.stringify(S.timer));
    else localStorage.removeItem(TIMER_KEY);
  } catch (e) {}
}

function loadTimer() {
  try {
    const raw = localStorage.getItem(TIMER_KEY);
    if (!raw) return null;
    const t = JSON.parse(raw);
    if (!t || !t.clientId) return null;
    return {
      clientId: str(t.clientId),
      desc: str(t.desc) || 'Serviço técnico',
      chamado: str(t.chamado),
      acc: Math.max(0, Number(t.acc) || 0),
      firstStart: Number(t.firstStart) || 0,
      pausedAt: Number(t.pausedAt) || 0,
      startedAt: Number(t.startedAt) || Date.now(),
      running: !!t.running
    };
  } catch (e) {
    return null;
  }
}

S.timer = loadTimer();

/* ---------------------- utilidades ---------------------- */
const appEl = document.getElementById('app');
const toastsEl = document.getElementById('toasts');

function esc(v) {
  return String(v == null ? '' : v)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
function num(v) {
  const n = typeof v === 'number' ? v : parseFloat(String(v == null ? '' : v).replace(',', '.'));
  return isNaN(n) || !isFinite(n) ? 0 : n;
}
function money(v) {
  return 'R$ ' + num(v).toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}
function hnum(v) {
  return num(v).toFixed(2).replace('.', ',').replace(/,?0+$/, '') || '0';
}
function sum(list, fn) {
  return list.reduce((a, x) => a + num(fn(x)), 0);
}
function uid(prefix) {
  return prefix + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}
function pad(n) {
  return String(n).padStart(2, '0');
}
function todayISO(d = new Date()) {
  return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
}
function curMonth() {
  const d = new Date();
  return d.getFullYear() + '-' + pad(d.getMonth() + 1);
}
function addMonths(mk, delta) {
  let y = Number(mk.slice(0, 4));
  let m = Number(mk.slice(5, 7)) + delta;
  while (m > 12) { m -= 12; y += 1; }
  while (m < 1) { m += 12; y -= 1; }
  return y + '-' + pad(m);
}
function prevMonth(mk) {
  return addMonths(mk, -1);
}
const MONTHS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const MONTHS_SHORT = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
function monthLabel(mk) {
  const m = Number(mk.slice(5, 7));
  return MONTHS[m - 1] + ' de ' + mk.slice(0, 4);
}
function monthShort(mk) {
  return MONTHS_SHORT[Number(mk.slice(5, 7)) - 1] + '/' + mk.slice(2, 4);
}
function fmtDate(iso) {
  if (!iso) return '—';
  const p = String(iso).slice(0, 10).split('-');
  return p.length === 3 ? p[2] + '/' + p[1] + '/' + p[0] : String(iso);
}
function fmtDateTime(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return fmtDate(iso);
  return pad(d.getDate()) + '/' + pad(d.getMonth() + 1) + '/' + d.getFullYear() + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
}
function fmtClock(ms) {
  const total = Math.floor(Math.max(0, ms) / 1000);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return pad(h) + ':' + pad(m) + ':' + pad(s);
}
function initials(name) {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  return (parts[0][0] + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase();
}
function toast(msg) {
  if (!toastsEl) return;
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = msg;
  toastsEl.appendChild(el);
  setTimeout(() => el.remove(), 2600);
}
function copyText(text, label) {
  const done = () => toast((label || 'Texto') + ' copiado.');
  const fail = () => toast('Não foi possível copiar neste aparelho.');
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(done).catch(fail);
    return;
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    ok ? done() : fail();
  } catch (e) {
    fail();
  }
}

/* Só http(s) vira link clicável: evita javascript:, file: e intent: */
function safeUrl(u) {
  const s = String(u || '').trim();
  if (!s) return '';
  if (/^https?:\/\//i.test(s)) return s;
  if (/^[\w-]+(\.[\w-]+)+(\/|$)/.test(s)) return 'https://' + s;
  return '';
}

/* ---------------------- consultas ---------------------- */
const get = {
  client: id => DB.clients.find(c => c.id === id),
  item: id => DB.items.find(i => i.id === id),
  cred: id => DB.creds.find(p => p.id === id),
  invoice: id => DB.invoices.find(i => i.id === id)
};

/* Valor/hora do cliente, usado apenas quando o lançamento não tem um gravado. */
function rateOf(clientId) {
  const c = get.client(clientId);
  return c ? num(c.rate) : 0;
}
function billedMinutes(e) {
  return e.billedMinutes == null ? Math.round(num(e.hours) * 6000) / 100 : e.billedMinutes;
}
function entryValue(e) {
  if (e.billedMinutes == null) return lineAmount(entryRate(e), e.hours);
  const cents = Math.round(entryRate(e) * 100);
  return Math.round(cents * Math.round(e.billedMinutes * 100) / 6000) / 100;
}
function visitSummary(e) {
  const details = [];
  if (e.returnOf) details.push(e.returnDate ? 'Retorno da visita de ' + fmtDate(e.returnDate) : 'Retorno');
  if (e.arrival && e.departure) details.push(e.arrival + ' – ' + e.departure);
  if (e.workedMinutes != null) details.push(hnum(e.workedMinutes) + ' min trabalhados');
  if (e.billedMinutes != null) details.push(hnum(e.billedMinutes) + ' min cobrados');
  return details.join(' · ');
}
function entryRate(e) {
  return e.rate == null ? rateOf(e.clientId) : num(e.rate);
}
function lineAmount(price, quantity) {
  const cents = Math.round(num(price) * 100);
  const hundredths = Math.round(num(quantity) * 100);
  return Math.round(cents * hundredths / 100) / 100;
}
function hoursOf(clientId, mk) {
  return sum(DB.entries.filter(e => e.clientId === clientId && e.date.slice(0, 7) === mk), e => e.hours);
}
/* Valor das horas com o preço congelado no dia do lançamento. */
function hoursValueOf(clientId, mk) {
  return sum(DB.entries.filter(e => e.clientId === clientId && e.date.slice(0, 7) === mk), entryValue);
}
function movePrice(m) {
  if (m.salePrice != null) return num(m.salePrice);
  const it = get.item(m.itemId);
  return it ? num(it.salePrice) : 0;
}
function moveName(m) {
  if (m.itemName) return m.itemName;
  const it = get.item(m.itemId);
  return it ? it.name : 'Item removido';
}
function partsOf(clientId, mk) {
  return sum(
    DB.moves.filter(m => m.type === 'out' && m.clientId === clientId && m.date.slice(0, 7) === mk),
    m => lineAmount(movePrice(m), m.qty)
  );
}
function totalFor(clientId, mk) {
  if (!get.client(clientId)) return 0;
  return hoursValueOf(clientId, mk) + partsOf(clientId, mk);
}
function timerElapsed() {
  if (!S.timer) return 0;
  /* Se o relógio voltar, a sessão atual não reduz o que já foi acumulado. */
  const running = S.timer.running ? Math.max(0, Date.now() - S.timer.startedAt) : 0;
  return S.timer.acc + running;
}
/* Clientes com serviços no mês que ainda não têm comprovante gerado. */
function missingInvoices(mk) {
  return DB.clients.filter(c =>
    !DB.invoices.some(i => i.clientId === c.id && i.month === mk) && totalFor(c.id, mk) > 0
  );
}
function pendingClients(mk) {
  return DB.clients.filter(c => {
    const inv = DB.invoices.find(i => i.clientId === c.id && i.month === mk);
    if (inv && inv.status !== 'pendente') return false;
    return totalFor(c.id, mk) > 0;
  });
}
function peekNumber(next = DB.settings.nextInvoice) {
  return String(Math.max(1, Number(next) || 1)).padStart(4, '0');
}

/* ---------------------- comprovantes ---------------------- */
/* Fonte única dos dados do comprovante, com preços congelados. */
function invoiceData(c, mk) {
  const items = DB.entries
    .filter(e => e.clientId === c.id && e.date.slice(0, 7) === mk)
    .sort((a, b) => a.date.localeCompare(b.date))
    .map(e => {
      const rate = entryRate(e);
      return {
        desc: e.description || 'Serviço técnico',
        date: e.date,
        chamado: str(e.chamado),
        hours: num(e.hours),
        rate,
        visit: visitSummary(e),
        value: entryValue(e)
      };
    });
  const parts = DB.moves
    .filter(m => m.type === 'out' && m.clientId === c.id && m.date.slice(0, 7) === mk)
    .map(m => ({
      name: moveName(m),
      qty: m.qty,
      date: m.date,
      value: lineAmount(movePrice(m), m.qty)
    }));
  const hours = sum(items, i => i.hours);
  const hoursValue = sum(items, i => i.value);
  const partsTotal = sum(parts, p => p.value);
  const rates = Array.from(new Set(items.map(i => i.rate.toFixed(2))));
  return {
    items,
    parts,
    hours,
    hoursValue,
    partsTotal,
    total: hoursValue + partsTotal,
    rate: rates.length === 1 ? num(rates[0]) : null
  };
}

function invoiceClientDetails(client) {
  return { name: str(client.name), doc: str(client.doc), address: str(client.address) };
}

function invoiceClient(inv) {
  return inv.client || get.client(inv.clientId);
}

function saveInvoiceChanges(change) {
  const draft = {
    ...DB,
    invoices: DB.invoices.map(inv => ({ ...inv })),
    settings: { ...DB.settings }
  };
  const result = change(draft);
  return result && saveDB(draft) ? result : null;
}

/* Número do comprovante: usa o informado, mas nunca repete um já existente. */
function invoiceNumber(draft, wanted) {
  const seq = Math.max(1, Number(draft.settings.nextInvoice) || 1);
  const raw = String(wanted == null ? '' : wanted).trim();
  const taken = n => draft.invoices.some(i => i.number === n);
  if (raw && !taken(raw)) {
    const numeric = Number(raw);
    draft.settings.nextInvoice = Math.max(seq, isFinite(numeric) && numeric > 0 ? numeric + 1 : seq);
    return raw;
  }
  let n = seq;
  while (taken(String(n).padStart(4, '0'))) n += 1;
  draft.settings.nextInvoice = n + 1;
  return String(n).padStart(4, '0');
}

function buildInvoice(draft, clientId, mk, { number } = {}) {
  const c = get.client(clientId);
  if (!c) return null;
  let inv = draft.invoices.find(i => i.clientId === clientId && i.month === mk);
  if (inv && inv.status === 'pago') return inv;
  const data = invoiceData(c, mk);
  const now = new Date().toISOString();

  if (!inv) {
    inv = {
      id: uid('inv'),
      clientId,
      month: mk,
      number: invoiceNumber(draft, number),
      status: 'pendente',
      createdAt: now,
      sentAt: null
    };
    draft.invoices.push(inv);
    /* O número (e o avanço da sequência) é reservado em invoiceNumber(). */
  } else {
    if (number && number !== inv.number) inv.number = invoiceNumber(draft, number);
    inv.status = 'pendente';
    inv.sentAt = null;
  }
  inv.items = data.items;
  inv.partItems = data.parts;
  inv.hours = data.hours;
  inv.hoursValue = data.hoursValue;
  inv.rate = data.rate;
  inv.parts = data.partsTotal;
  inv.total = data.total;
  inv.client = invoiceClientDetails(c);
  inv.tech = Object.assign({}, DB.settings.tech);
  inv.pay = Object.assign({}, DB.settings.pay);
  return inv;
}

/* Valor das horas de um comprovante já gravado, com fallback para
   comprovantes antigos que não guardavam hoursValue. */
function invoiceHoursValue(inv) {
  if (inv && inv.hoursValue != null && num(inv.hoursValue) !== 0) return num(inv.hoursValue);
  return num(inv ? inv.total : 0) - num(inv ? inv.parts : 0);
}

function receiptText(inv) {
  const c = invoiceClient(inv);
  const tech = inv.tech || DB.settings.tech;
  const pay = inv.pay || DB.settings.pay || {};
  const lines = [];
  lines.push('COMPROVANTE DE SERVIÇOS');
  lines.push(tech.name || 'Prestador de serviços');
  if (tech.doc) lines.push('CNPJ/CPF: ' + tech.doc);
  if (tech.email) lines.push('E-mail: ' + tech.email);
  if (tech.phone) lines.push('Telefone: ' + tech.phone);
  lines.push('');
  lines.push('Cliente: ' + (c ? c.name : '—'));
  if (c && c.doc) lines.push('CPF/CNPJ: ' + c.doc);
  if (c && c.address) lines.push('Endereço: ' + c.address);
  lines.push('Referência: ' + monthLabel(inv.month));
  lines.push('Número: ' + (inv.number || '—'));
  lines.push('');
  lines.push('SERVIÇOS');
  (inv.items || []).forEach(i => {
    lines.push('- ' + fmtDate(i.date) + ' · ' + i.desc + (i.visit ? ' · ' + i.visit : '') + (i.chamado ? ' · chamado ' + i.chamado : '') + ' · ' + hnum(i.hours) + ' h × ' + money(i.rate) + ' = ' + money(i.value));
  });
  if (!(inv.items || []).length) lines.push('- Nenhum serviço lançado.');
  if ((inv.partItems || []).length) {
    lines.push('');
    lines.push('PEÇAS E MATERIAIS');
    (inv.partItems || []).forEach(p => {
      lines.push('- ' + fmtDate(p.date) + ' · ' + p.name + ' · ' + p.qty + ' un = ' + money(p.value));
    });
  }
  lines.push('');
  lines.push('Horas: ' + hnum(inv.hours) + ' h');
  if (inv.rate != null) lines.push('Valor da hora: ' + money(inv.rate));
  lines.push('Serviços: ' + money(invoiceHoursValue(inv)));
  if (num(inv.parts)) lines.push('Peças: ' + money(inv.parts));
  lines.push('TOTAL: ' + money(inv.total));
  lines.push('');
  if (pay.pix) lines.push('PIX: ' + pay.pix);
  if (pay.bank) lines.push('Banco: ' + pay.bank);
  lines.push('');
  lines.push('Documento gerado com TechGestor.');
  return lines.join('\n');
}

function mailtoFor(inv, withCopy) {
  const c = get.client(inv.clientId);
  const tech = inv.tech || DB.settings.tech;
  const to = c && c.email ? c.email : '';
  const subject = 'Comprovante de serviços — ' + monthLabel(inv.month) + (tech.name ? ' · ' + tech.name : '');
  const body = receiptText(inv);
  const qs = ['subject=' + encodeURIComponent(subject), 'body=' + encodeURIComponent(body)];
  if (withCopy && tech.email) qs.push('cc=' + encodeURIComponent(tech.email));
  return 'mailto:' + String(to || '').trim() + '?' + qs.join('&');
}

/* Abre o aplicativo de e-mail. app.envio.js troca por openMail, que
   tenta primeiro o PDF; o fallback dele chama esta função, sem recursão. */
function openMailto(inv, withCopy) {
  try {
    window.location.href = mailtoFor(inv, withCopy);
  } catch (e) {
    toast('Não foi possível abrir o aplicativo de e-mail.');
  }
}
function openMail(inv, withCopy) {
  openMailto(inv, withCopy);
}

/* ---------------------- blocos de interface ---------------------- */
function field(label, name, value, extra) {
  return `<label class="field"><span>${esc(label)}</span><input class="input" name="${name}" value="${esc(value == null ? '' : value)}" ${extra || ''}></label>`;
}
function statusBadge(status) {
  const map = {
    pendente: ['warn', 'Pendente'],
    enviado: ['info', 'Enviado'],
    pago: ['ok', 'Pago']
  };
  const it = map[status] || ['', status || '—'];
  return `<span class="badge ${it[0]}">${it[1]}</span>`;
}
function themeBtn() {
  return `<button class="iconbtn" data-act="theme" aria-label="Alternar tema">${ico(DB.settings.theme === 'dark' ? 'sun' : 'moon')}</button>`;
}
function confBtn() {
  return `<button class="iconbtn" data-act="config" aria-label="Ajustes">${ico('settings')}</button>`;
}
function monthBar() {
  return `<div class="monthbar">
      <button class="iconbtn sm" data-act="month" data-delta="-1" aria-label="Mês anterior">${ico('left')}</button>
      <strong>${monthLabel(S.month)}</strong>
      <button class="iconbtn sm" data-act="month" data-delta="1" aria-label="Próximo mês">${ico('right')}</button>
    </div>`;
}
function emptyBox(title, text) {
  return `<div class="empty">${ico('spark')}<strong>${esc(title)}</strong>${text ? `<span>${esc(text)}</span>` : ''}</div>`;
}
function clientOptions(selected, includeAll) {
  const all = includeAll ? `<option value="" ${!selected ? 'selected' : ''}>Todos os clientes</option>` : '';
  return all + DB.clients.map(c => `<option value="${c.id}" ${selected === c.id ? 'selected' : ''}>${esc(c.name)}</option>`).join('');
}

const NAV = [
  ['inicio', 'Início', 'home'],
  ['clientes', 'Clientes', 'users'],
  ['estoque', 'Estoque', 'box'],
  ['senhas', 'Senhas', 'lock'],
  ['faturas', 'Faturas', 'receipt']
];

function shell(opts, content) {
  const o = opts || {};
  const nav = o.noNav ? '' : `<nav class="nav">
      ${NAV.map(([key, label, icon]) => `<button class="${S.tab === key ? 'on' : ''}" aria-current="${S.tab === key ? 'page' : 'false'}" data-act="tab" data-tab="${key}">
        ${ico(icon)}<span>${esc(label)}</span></button>`).join('')}
    </nav>`;
  const saveWarn = S.saveError
    ? `<div class="alert danger">${ico('alert')}<div><strong>Nada está sendo salvo</strong><span>O armazenamento deste aparelho está cheio ou bloqueado. Libere espaço; o que você fizer agora pode ser perdido.</span></div></div>`
    : '';
  return `<div class="screen">
    <header class="topbar">
      ${o.back ? `<button class="iconbtn" data-act="back" aria-label="Voltar">${ico('back')}</button>` : ''}
      <div class="topbar-main">
        <h1>${esc(o.title || '')}</h1>
        ${o.subtitle ? `<p>${esc(o.subtitle)}</p>` : ''}
      </div>
      <div class="topbar-actions">${o.actions || ''}</div>
    </header>
    <main class="content">${saveWarn}${content}</main>
    ${nav}
  </div>`;
}
