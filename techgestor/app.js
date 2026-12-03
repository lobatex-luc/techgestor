/* ---------------------- estado ---------------------- */
/* APP_VERSION vem de techgestor/version.js (conferido contra VERSION no build). */
const DB_VERSION = 5;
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
  pinBusy: false,
  secretErrors: {},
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
    calls: [],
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
      nextCall: 1,            // sequência dos chamados
      dueDays: 7,             // prazo padrão do comprovante
      budgetValidDays: 7,     // validade padrão do orçamento
      minMinutes: 0,          // tempo mínimo de cobrança (0 = desligado)
      pin: '',           // legado: só existe até o cofre ser cifrado
      vault: null,       // { v, iter, salt, check }
      vaultBio: null,    // chave do cofre cifrada pelo Keystore do Android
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

  ['clients', 'items', 'calls', 'entries', 'moves', 'creds', 'invoices'].forEach(k => {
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
  db.settings.theme = st.theme === 'dark' ? 'dark' : st.theme === 'auto' ? 'auto' : 'light';
  db.settings.autoSend = !!st.autoSend;
  db.settings.sendDay = Math.min(28, Math.max(1, Number(st.sendDay) || 5));
  db.settings.autoBackup = st.autoBackup !== false;
  db.settings.lastAutoBackup = Math.max(0, Number(st.lastAutoBackup) || 0);
  db.settings.nextInvoice = Math.max(1, Number(st.nextInvoice) || 1);
  db.settings.nextCall = Math.max(1, Number(st.nextCall) || 1);
  db.settings.dueDays = Math.min(180, Math.max(0, Math.round(num(st.dueDays == null ? 7 : st.dueDays))));
  db.settings.budgetValidDays = Math.min(180, Math.max(1, Math.round(num(st.budgetValidDays == null ? 7 : st.budgetValidDays))));
  db.settings.vaultBio = st.vaultBio && typeof st.vaultBio === 'object' && st.vaultBio.ct && st.vaultBio.iv
    ? { v: 1, iv: str(st.vaultBio.iv), ct: str(st.vaultBio.ct) }
    : null;
  if (!db.settings.vault) db.settings.vaultBio = null;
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
    rate: num(c.rate),
    minMinutes: Math.max(0, Math.round(num(c.minMinutes))),
    archived: !!c.archived
  }));

  db.items = db.items.map(it => ({
    id: str(it.id) || uid('it'),
    name: str(it.name),
    category: str(it.category) || 'Geral',
    qty: Math.max(0, Math.round(num(it.qty))),
    minQty: Math.max(0, Math.round(num(it.minQty))),
    costPrice: num(it.costPrice),
    salePrice: num(it.salePrice),
    archived: !!it.archived
  }));

  db.calls = db.calls.map(c => ({
    id: str(c.id) || uid('call'),
    number: str(c.number),
    clientId: str(c.clientId),
    equipment: str(c.equipment),
    brand: str(c.brand),
    model: str(c.model),
    serial: str(c.serial),
    defect: str(c.defect),
    diagnosis: str(c.diagnosis),
    status: ['aberto', 'orcamento', 'aprovado', 'aguardando', 'pronto', 'entregue', 'cancelado'].indexOf(str(c.status)) >= 0
      ? str(c.status) : 'aberto',
    openedAt: /^\d{4}-\d{2}-\d{2}/.test(str(c.openedAt)) ? str(c.openedAt).slice(0, 10) : todayISO(),
    closedAt: c.closedAt ? str(c.closedAt) : '',
    deliveredAt: c.deliveredAt ? str(c.deliveredAt) : '',
    dueDate: /^\d{4}-\d{2}-\d{2}/.test(str(c.dueDate)) ? str(c.dueDate).slice(0, 10) : '',
    notes: Array.isArray(c.notes) ? c.notes.filter(n => n && typeof n === 'object').map(n => ({
      at: str(n.at) || new Date().toISOString(),
      text: str(n.text)
    })).filter(n => n.text) : [],
    budget: normalizeBudget(c.budget),
    createdAt: str(c.createdAt) || new Date().toISOString(),
    updatedAt: str(c.updatedAt) || str(c.createdAt) || new Date().toISOString()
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
    source: e.source === 'timer' ? 'timer' : 'manual',
    invoiceId: e.invoiceId ? str(e.invoiceId) : null,
    callId: e.callId ? str(e.callId) : null,
    freeReason: str(e.freeReason),
    billNote: str(e.billNote),
    nextDay: !!e.nextDay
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
    salePrice: m.salePrice == null ? null : num(m.salePrice),
    costPrice: m.costPrice == null ? null : num(m.costPrice),
    invoiceId: m.invoiceId ? str(m.invoiceId) : null,
    callId: m.callId ? str(m.callId) : null,
    reverses: m.reverses ? str(m.reverses) : null
  }));
  /* Congela o preço das movimentações antigas que não guardavam o valor. */
  db.moves.forEach(m => {
    if (m.salePrice == null) {
      const it = db.items.find(i => i.id === m.itemId);
      if (it) m.salePrice = num(it.salePrice);
    }
  });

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
    status: ['pendente', 'enviado', 'parcial', 'pago', 'cancelado'].indexOf(i.status) >= 0 ? i.status : 'pendente',
    createdAt: str(i.createdAt),
    sentAt: i.sentAt ? str(i.sentAt) : null,
    items: Array.isArray(i.items) ? i.items : [],
    partItems: Array.isArray(i.partItems) ? i.partItems : [],
    hours: num(i.hours),
    hoursValue: num(i.hoursValue),
    rate: i.rate == null ? null : num(i.rate),
    parts: num(i.parts),
    total: num(i.total),
    entryIds: Array.isArray(i.entryIds) ? i.entryIds.map(str) : [],
    moveIds: Array.isArray(i.moveIds) ? i.moveIds.map(str) : [],
    payments: Array.isArray(i.payments) ? i.payments.filter(p => p && typeof p === 'object').map(p => ({
      id: str(p.id) || uid('pay'),
      at: str(p.at) || str(i.createdAt) || new Date().toISOString(),
      amount: Math.abs(num(p.amount)),
      method: str(p.method),
      note: str(p.note),
      type: p.type === 'refund' ? 'refund' : 'payment'
    })) : [],
    cancelledAt: i.cancelledAt ? str(i.cancelledAt) : null,
    cancelReason: str(i.cancelReason),
    dueDate: /^\d{4}-\d{2}-\d{2}/.test(str(i.dueDate)) ? str(i.dueDate).slice(0, 10) : '',
    client: i.client && typeof i.client === 'object' ? invoiceClientDetails(i.client) : null,
    tech: i.tech && typeof i.tech === 'object' ? i.tech : null,
    pay: i.pay && typeof i.pay === 'object' ? i.pay : null
  }));
  db.invoices.forEach(inv => {
    const client = db.clients.find(c => c.id === inv.clientId);
    if (!inv.client && client) inv.client = invoiceClientDetails(client);
    /* Comprovante pago antes da 2.2 não tinha histórico de pagamento:
       cria o registro para o saldo a receber ficar correto. */
    if (inv.status === 'pago' && !inv.payments.length) {
      inv.payments.push({
        id: uid('pay'),
        at: inv.sentAt || inv.createdAt || new Date().toISOString(),
        amount: num(inv.total),
        method: '',
        note: 'Pagamento registrado antes da versão 2.2',
        type: 'payment'
      });
    }
    if (inv.status === 'pago') {
      if (!inv.tech) inv.tech = { ...db.settings.tech };
      if (!inv.pay) inv.pay = { ...db.settings.pay };
    }
    /* Comprovantes antigos não tinham vencimento: usa a emissão + prazo. */
    if (!inv.dueDate && inv.createdAt) inv.dueDate = addDaysISO(inv.createdAt.slice(0, 10), db.settings.dueDays);
  });

  migrateCalls(db);
  migrateInvoiceLinks(db);
  repairInvoiceNumbers(db);
  return db;
}

/* Liga cada atendimento/peça ao comprovante do mês. Comprovantes antigos não
   guardavam os vínculos: adota os itens ainda sem dono, do mais antigo para o
   mais novo, para que os pagos já existentes fiquem congelados. */
function migrateInvoiceLinks(db) {
  db.entries.forEach(e => {
    if (e.invoiceId && !db.invoices.some(i => i.id === e.invoiceId)) e.invoiceId = null;
  });
  db.moves.forEach(m => {
    if (m.invoiceId && !db.invoices.some(i => i.id === m.invoiceId)) m.invoiceId = null;
  });
  const ordered = db.invoices.slice().sort((a, b) =>
    String(a.createdAt || '').localeCompare(String(b.createdAt || '')) || a.month.localeCompare(b.month));
  ordered.forEach(inv => {
    inv.entryIds = inv.entryIds.filter(id => db.entries.some(e => e.id === id));
    inv.moveIds = inv.moveIds.filter(id => db.moves.some(m => m.id === id));
    if (!inv.entryIds.length && !inv.moveIds.length) {
      /* Sem vínculos antigos: adota só o que existia até a emissão do
         comprovante (data do serviço), para não congelar lançamentos novos. */
      const created = inv.createdAt ? String(inv.createdAt).slice(0, 10) : '';
      db.entries
        .filter(e => !e.invoiceId && e.clientId === inv.clientId && e.date.slice(0, 7) === inv.month
          && (!created || e.date <= created))
        .forEach(e => { e.invoiceId = inv.id; inv.entryIds.push(e.id); });
      db.moves
        .filter(m => !m.invoiceId && m.type === 'out' && m.clientId === inv.clientId && m.date.slice(0, 7) === inv.month
          && (!created || m.date <= created))
        .forEach(m => { m.invoiceId = inv.id; inv.moveIds.push(m.id); });
    }
  });
  db.entries.forEach(e => {
    const inv = e.invoiceId ? db.invoices.find(i => i.id === e.invoiceId) : null;
    if (inv && !inv.entryIds.includes(e.id)) inv.entryIds.push(e.id);
  });
  db.moves.forEach(m => {
    const inv = m.invoiceId ? db.invoices.find(i => i.id === m.invoiceId) : null;
    if (inv && !inv.moveIds.includes(m.id)) inv.moveIds.push(m.id);
  });
}

/* Nenhum comprovante pode repetir número: os antigos duplicados recebem o
   próximo número livre, preservando o documento original quando possível. */
function repairInvoiceNumbers(db) {
  const seen = new Set();
  db.invoices.slice()
    .sort((a, b) => String(a.createdAt || '').localeCompare(String(b.createdAt || '')))
    .forEach(inv => {
      const n = str(inv.number).trim();
      if (n && !seen.has(n)) { seen.add(n); return; }
      let seq = Math.max(1, Number(db.settings.nextInvoice) || 1);
      while (seen.has(String(seq).padStart(4, '0'))) seq += 1;
      inv.number = String(seq).padStart(4, '0');
      seen.add(inv.number);
      db.settings.nextInvoice = seq + 1;
    });
}

/* Dados ilegíveis não são substituídos por uma base vazia em silêncio:
   a base original fica guardada e o app abre a tela de recuperação. */
let LOAD_ERROR = null;
let LOAD_RAW = '';
function looksLikeDB(o) {
  return !!o && typeof o === 'object' && !Array.isArray(o)
    && Array.isArray(o.clients) && Array.isArray(o.entries)
    && o.settings && typeof o.settings === 'object' && !Array.isArray(o.settings);
}
function loadDB() {
  try {
    OLD_KEYS.forEach(k => localStorage.removeItem(k));
  } catch (e) {}
  let raw = '';
  try {
    raw = localStorage.getItem(DB_KEY) || '';
  } catch (e) {
    return emptyDB();
  }
  if (!raw) return emptyDB();
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch (e) {
    LOAD_ERROR = 'O arquivo de dados está corrompido e não pôde ser lido.';
    LOAD_RAW = raw;
    return emptyDB();
  }
  if (!looksLikeDB(parsed)) {
    LOAD_ERROR = 'O arquivo de dados está incompleto ou em formato desconhecido.';
    LOAD_RAW = raw;
    return emptyDB();
  }
  try {
    return normalize(parsed);
  } catch (e) {
    LOAD_ERROR = 'Não foi possível ler os dados guardados neste aparelho.';
    LOAD_RAW = raw;
    return emptyDB();
  }
}

let DB = loadDB();

function persist() {
  if (LOAD_ERROR) return false;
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

function sanitizeTimer(t) {
  if (!t || typeof t !== 'object' || !t.clientId) return null;
  return {
    clientId: str(t.clientId),
    desc: str(t.desc) || 'Serviço técnico',
    chamado: str(t.chamado),
    acc: Math.max(0, Number(t.acc) || 0),
    firstStart: Number(t.firstStart) || 0,
    pausedAt: Number(t.pausedAt) || 0,
    startedAt: Number(t.startedAt) || Date.now(),
    startedMono: Math.max(0, Number(t.startedMono) || 0),
    running: !!t.running
  };
}
function loadTimer() {
  try {
    const raw = localStorage.getItem(TIMER_KEY);
    return raw ? sanitizeTimer(JSON.parse(raw)) : null;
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
function addDaysISO(iso, days) {
  const base = /^\d{4}-\d{2}-\d{2}/.test(str(iso)) ? new Date(str(iso).slice(0, 10) + 'T12:00:00') : new Date();
  base.setDate(base.getDate() + Math.round(num(days)));
  return todayISO(base);
}
function daysBetween(a, b) {
  const start = new Date(str(a).slice(0, 10) + 'T12:00:00').getTime();
  const end = new Date(str(b).slice(0, 10) + 'T12:00:00').getTime();
  if (isNaN(start) || isNaN(end)) return 0;
  return Math.round((end - start) / 86400000);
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
const FREE_REASONS = { garantia: 'Retorno em garantia', cortesia: 'Cortesia', gratuito: 'Atendimento gratuito' };
const CALL_OPEN = ['aberto', 'orcamento', 'aprovado', 'aguardando', 'pronto'];
const CALL_STATUS = {
  aberto: 'Aberto',
  orcamento: 'Em orçamento',
  aprovado: 'Aprovado',
  aguardando: 'Aguardando peça',
  pronto: 'Pronto para retirada',
  entregue: 'Entregue',
  cancelado: 'Cancelado'
};
const CALL_TONE = {
  aberto: 'info', orcamento: 'warn', aprovado: 'info', aguardando: 'warn',
  pronto: 'ok', entregue: '', cancelado: 'danger'
};
const BUDGET_STATUS = { pendente: 'Aguardando aprovação', aprovado: 'Aprovado', recusado: 'Recusado' };
const PAY_LABEL = { pendente: 'Pendente', enviado: 'Enviado, aguardando pagamento', parcial: 'Parcialmente pago', pago: 'Pago', cancelado: 'Cancelado' };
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
/* Tempo sempre em horas e minutos na tela; as contas usam os minutos exatos. */
function fmtMinutes(minutes) {
  const total = Math.max(0, Math.round(num(minutes)));
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (!h) return m + ' min';
  return h + ' h' + (m ? ' ' + m + ' min' : '');
}
function round2(v) {
  return Math.round((num(v) + Number.EPSILON) * 100) / 100;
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
/* Senha copiada some da área de transferência depois de 30 s. No APK a
   ponte marca o conteúdo como sensível (Android 13+). */
let clipboardTimer = 0;
function copySecret(text) {
  if (!text) { toast('Não foi possível ler esta senha.'); return; }
  const done = () => toast('Senha copiada. Ela será apagada da área de transferência em 30 s.');
  const fail = () => toast('Não foi possível copiar neste aparelho.');
  const bridge = window.AndroidClipboard;
  try {
    if (bridge && typeof bridge.copySensitive === 'function' && bridge.copySensitive(text, 30) === 'ok') {
      done();
      return;
    }
  } catch (e) {}
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(() => {
      done();
      clearTimeout(clipboardTimer);
      clipboardTimer = setTimeout(() => {
        try { navigator.clipboard.writeText(''); } catch (e) {}
      }, 30000);
    }).catch(fail);
    return;
  }
  copyText(text, 'Senha');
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
  invoice: id => DB.invoices.find(i => i.id === id),
  call: id => DB.calls.find(c => c.id === id)
};

/* ---------------------- chamados e orçamentos ---------------------- */
function normalizeBudget(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const lines = Array.isArray(raw.lines) ? raw.lines.filter(l => l && typeof l === 'object').map(l => ({
    id: str(l.id) || uid('bl'),
    kind: l.kind === 'part' ? 'part' : 'service',
    itemId: l.itemId ? str(l.itemId) : null,
    desc: str(l.desc),
    qty: Math.max(1, num(l.qty) || 1),
    price: Math.max(0, num(l.price))
  })).filter(l => l.desc) : [];
  return {
    lines,
    status: ['pendente', 'aprovado', 'recusado'].indexOf(raw.status) >= 0 ? raw.status : 'pendente',
    validUntil: /^\d{4}-\d{2}-\d{2}/.test(str(raw.validUntil)) ? str(raw.validUntil).slice(0, 10) : '',
    note: str(raw.note),
    createdAt: str(raw.createdAt),
    decidedAt: str(raw.decidedAt)
  };
}
function budgetTotal(budget) {
  return round2(sum((budget && budget.lines) || [], l => lineAmount(l.price, l.qty)));
}
function callServices(call) {
  return call ? DB.entries.filter(e => e.callId === call.id).sort((a, b) => a.date.localeCompare(b.date)) : [];
}
function callParts(call) {
  if (!call) return [];
  const reversed = new Set(DB.moves.filter(m => m.reverses).map(m => m.reverses));
  return DB.moves
    .filter(m => m.callId === call.id && m.type === 'out' && !reversed.has(m.id))
    .sort((a, b) => a.date.localeCompare(b.date));
}
function callIsOpen(call) {
  return !!call && CALL_OPEN.indexOf(call.status) >= 0;
}
function openCalls() {
  return DB.calls.filter(callIsOpen);
}
function nextCallNumber(draft) {
  const taken = new Set((draft.calls || []).map(c => c.number));
  let n = Math.max(1, Number(draft.settings.nextCall) || 1);
  while (taken.has(String(n).padStart(4, '0'))) n += 1;
  draft.settings.nextCall = n + 1;
  return String(n).padStart(4, '0');
}
/* Chamados antigos: o número digitado no atendimento vira um chamado entregue,
   agrupado por cliente e número, para o histórico não se perder. */
function migrateCalls(db) {
  const byNumber = new Map();
  db.calls.forEach(c => byNumber.set(c.clientId + '|' + c.number, c));
  db.entries
    .slice()
    .sort((a, b) => String(a.date).localeCompare(String(b.date)))
    .forEach(e => {
      if (e.callId && db.calls.some(c => c.id === e.callId)) return;
      const number = str(e.chamado).trim();
      if (!number || !db.clients.some(c => c.id === e.clientId)) return;
      const key = e.clientId + '|' + number;
      let call = byNumber.get(key);
      if (!call) {
        call = {
          id: uid('call'),
          number,
          clientId: e.clientId,
          equipment: '',
          brand: '',
          model: '',
          serial: '',
          defect: str(e.description),
          diagnosis: '',
          status: 'entregue',
          openedAt: e.date,
          closedAt: e.date,
          deliveredAt: e.date,
          dueDate: '',
          notes: [{ at: new Date().toISOString(), text: 'Chamado migrado da versão anterior (número digitado no atendimento).' }],
          budget: null,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString()
        };
        db.calls.push(call);
        byNumber.set(key, call);
      }
      e.callId = call.id;
    });
  const ids = new Set(db.calls.map(c => c.id));
  db.entries.forEach(e => { if (e.callId && !ids.has(e.callId)) e.callId = null; });
  db.moves.forEach(m => { if (m.callId && !ids.has(m.callId)) m.callId = null; });
}

function invoiceDueDate(inv) {
  if (!inv) return '';
  if (inv.dueDate) return inv.dueDate;
  if (inv.createdAt) return addDaysISO(inv.createdAt.slice(0, 10), DB.settings.dueDays);
  return '';
}
function invoiceOverdue(inv) {
  const due = invoiceDueDate(inv);
  return !!due && due < todayISO() && invoicePayStatus(inv) !== 'cancelado' && invoiceBalance(inv) > 0.005;
}
function overdueInvoices() {
  return DB.invoices.filter(invoiceOverdue)
    .sort((a, b) => invoiceDueDate(a).localeCompare(invoiceDueDate(b)));
}
function overdueTotal() {
  return round2(sum(overdueInvoices(), invoiceBalance));
}

/* Números do relatório do mês: produção, dinheiro recebido e custo de peças. */
function reportFor(mk) {
  const invs = DB.invoices.filter(i => i.month === mk && invoicePayStatus(i) !== 'cancelado');
  const billed = round2(sum(invs, i => num(i.total)));
  const services = round2(sum(invs, invoiceHoursValue));
  const partsBilled = round2(sum(invs, i => num(i.parts)));
  const unbilled = round2(sum(DB.clients.filter(c => !c.archived), c => unbilledTotal(c.id, mk)));
  const received = round2(sum(DB.invoices, inv => {
    if (invoicePayStatus(inv) === 'cancelado') return 0;
    return sum((inv.payments || []).filter(p => str(p.at).slice(0, 7) === mk),
      p => (p.type === 'refund' ? -1 : 1) * num(p.amount));
  }));
  const outs = DB.moves.filter(m => m.type === 'out' && m.date.slice(0, 7) === mk
    && !DB.moves.some(x => x.reverses === m.id));
  const partsRevenue = round2(sum(outs, m => lineAmount(movePrice(m), m.qty)));
  const partsCost = round2(sum(outs, m => lineAmount(
    m.costPrice != null ? m.costPrice : (get.item(m.itemId) || {}).costPrice, m.qty)));
  const minutes = sum(DB.entries.filter(e => e.date.slice(0, 7) === mk), billedMinutes);
  const produced = round2(billed + unbilled);
  return {
    month: mk,
    billed,
    received,
    services,
    partsBilled,
    partsRevenue,
    partsCost,
    unbilled,
    produced,
    margin: round2(produced - partsCost),
    minutes,
    invoiceCount: invs.length,
    callsOpened: DB.calls.filter(c => String(c.openedAt).slice(0, 7) === mk).length,
    callsDelivered: DB.calls.filter(c => String(c.deliveredAt).slice(0, 7) === mk).length,
    callsOpen: openCalls().length,
    overdue: overdueTotal()
  };
}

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
  if (e.arrival && e.departure) details.push(e.arrival + ' – ' + e.departure + (e.nextDay ? ' (dia seguinte)' : ''));
  if (e.freeReason) details.push(FREE_REASONS[e.freeReason] || 'Sem cobrança');
  if (e.workedMinutes != null) details.push(fmtMinutes(e.workedMinutes) + ' trabalhados');
  if (e.billedMinutes != null) details.push(fmtMinutes(e.billedMinutes) + ' cobrados');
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
/* Peças devolvidas continuam no histórico, mas não entram em cobrança. */
function reversedIds(list) {
  const set = new Set();
  (list || []).forEach(m => { if (m.reverses) set.add(m.reverses); });
  return set;
}
function moveName(m) {
  if (m.itemName) return m.itemName;
  const it = get.item(m.itemId);
  return it ? it.name : 'Item removido';
}
function partsOf(clientId, mk) {
  const reversed = reversedIds(DB.moves);
  return sum(
    DB.moves.filter(m => m.type === 'out' && m.clientId === clientId && m.date.slice(0, 7) === mk && !reversed.has(m.id)),
    m => lineAmount(movePrice(m), m.qty)
  );
}
function totalFor(clientId, mk) {
  if (!get.client(clientId)) return 0;
  return hoursValueOf(clientId, mk) + partsOf(clientId, mk);
}
/* Relógio monotônico do Android (SystemClock.elapsedRealtime), imune a
   mudanças de hora do aparelho. Sem a ponte, usa o relógio normal. */
function monoNow() {
  try {
    const b = window.AndroidClock;
    if (b && typeof b.elapsedRealtime === 'function') {
      const v = Number(b.elapsedRealtime());
      if (isFinite(v) && v >= 0) return v;
    }
  } catch (e) {}
  return 0;
}
function timerRunMs(t) {
  if (!t || !t.running) return 0;
  const mono = monoNow();
  if (mono && t.startedMono && mono >= t.startedMono) return mono - t.startedMono;
  /* Aparelho reiniciou ou relógio recuou: não reduz o tempo já acumulado. */
  return Math.max(0, Date.now() - (t.startedAt || Date.now()));
}
function timerElapsed() {
  if (!S.timer) return 0;
  return S.timer.acc + timerRunMs(S.timer);
}
/* Clientes com serviços no mês que ainda não têm comprovante gerado. */
function missingInvoices(mk) {
  return DB.clients.filter(c => !c.archived && unbilledTotal(c.id, mk) > 0);
}
/* Clientes com algo a gerar, enviar ou receber no mês. */
function pendingClients(mk) {
  return DB.clients.filter(c => !c.archived && (
    unbilledTotal(c.id, mk) > 0
    || DB.invoices.some(i => i.clientId === c.id && i.month === mk
      && ['pendente', 'enviado', 'parcial'].indexOf(invoicePayStatus(i)) >= 0)
  ));
}
/* Tempo mínimo de cobrança: o do cliente prevalece sobre o geral. */
function minMinutesFor(clientId) {
  const c = get.client(clientId);
  const own = c && c.minMinutes != null ? Math.round(num(c.minMinutes)) : 0;
  if (own > 0) return own;
  return Math.max(0, Math.round(num(DB.settings.minMinutes)));
}
function peekNumber(next = DB.settings.nextInvoice) {
  return String(Math.max(1, Number(next) || 1)).padStart(4, '0');
}

/* ---------------------- comprovantes ---------------------- */
/* Fonte única dos dados do comprovante, com preços congelados. */
function entryValueWith(e, rate) {
  if (e.billedMinutes == null) return lineAmount(rate, e.hours);
  return Math.round(Math.round(rate * 100) * Math.round(e.billedMinutes * 100) / 6000) / 100;
}
function invoiceDataFrom(entries, moves, c, items) {
  const findItem = id => (items || []).find(x => x.id === id);
  const list = entries.slice()
    .sort((a, b) => a.date.localeCompare(b.date))
    .map(e => {
      const rate = e.rate == null ? num(c ? c.rate : 0) : num(e.rate);
      return {
        desc: e.description || 'Serviço técnico',
        date: e.date,
        chamado: str(e.chamado),
        hours: num(e.hours),
        minutes: billedMinutes(e),
        rate,
        visit: visitSummary(e),
        value: entryValueWith(e, rate)
      };
    });
  const parts = moves.filter(m => m.type === 'out').map(m => {
    const it = findItem(m.itemId);
    const price = m.salePrice != null ? num(m.salePrice) : (it ? num(it.salePrice) : 0);
    return {
      name: m.itemName || (it ? it.name : 'Item removido'),
      qty: m.qty,
      date: m.date,
      value: lineAmount(price, m.qty)
    };
  });
  const hours = sum(list, i => i.hours);
  const hoursValue = round2(sum(list, i => i.value));
  const partsTotal = round2(sum(parts, p => p.value));
  const rates = Array.from(new Set(list.map(i => i.rate.toFixed(2))));
  return {
    items: list,
    parts,
    hours,
    hoursValue,
    partsTotal,
    total: round2(hoursValue + partsTotal),
    rate: rates.length === 1 ? num(rates[0]) : null
  };
}
function invoiceData(c, mk) {
  const reversed = reversedIds(DB.moves);
  return invoiceDataFrom(
    DB.entries.filter(e => e.clientId === c.id && e.date.slice(0, 7) === mk),
    DB.moves.filter(m => m.type === 'out' && m.clientId === c.id && m.date.slice(0, 7) === mk && !reversed.has(m.id)),
    c,
    DB.items
  );
}
/* Dados a partir dos itens vinculados (ou do rascunho, ao gerar o documento). */
function invoiceDataFor(inv, draft) {
  const d = draft || DB;
  const ids = new Set(inv.entryIds || []);
  const mids = new Set(inv.moveIds || []);
  const c = d.clients.find(x => x.id === inv.clientId) || { rate: 0 };
  return invoiceDataFrom(
    d.entries.filter(e => ids.has(e.id)),
    d.moves.filter(m => mids.has(m.id)),
    c,
    d.items
  );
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
    clients: DB.clients.map(c => ({ ...c })),
    items: DB.items.map(i => ({ ...i })),
    entries: DB.entries.map(e => ({ ...e })),
    moves: DB.moves.map(m => ({ ...m })),
    invoices: DB.invoices.map(inv => ({
      ...inv,
      entryIds: (inv.entryIds || []).slice(),
      moveIds: (inv.moveIds || []).slice(),
      payments: (inv.payments || []).map(p => ({ ...p }))
    })),
    settings: { ...DB.settings }
  };
  const result = change(draft);
  return result && saveDB(draft) ? result : null;
}

/* ---------------------- pagamentos e saldo ---------------------- */
function invoiceReceived(inv) {
  if (!inv) return 0;
  return round2(sum(inv.payments || [], p => (p.type === 'refund' ? -1 : 1) * num(p.amount)));
}
function invoiceBalance(inv) {
  return Math.max(0, round2(num(inv && inv.total) - invoiceReceived(inv)));
}
/* Situação financeira do documento: é ela que o painel e o comprovante usam. */
function invoicePayStatus(inv) {
  if (!inv) return 'pendente';
  if (inv.status === 'cancelado' || inv.cancelledAt) return 'cancelado';
  const total = num(inv.total);
  const received = invoiceReceived(inv);
  if (total > 0 && received >= total - 0.005) return 'pago';
  if (received > 0.005) return 'parcial';
  return inv.sentAt || inv.status === 'enviado' ? 'enviado' : 'pendente';
}
/* Documento quitado (ou cancelado) não pode ter itens alterados/excluídos. */
function invoiceLocked(inv) {
  if (!inv) return false;
  return invoicePayStatus(inv) === 'cancelado' || invoiceReceived(inv) > 0.005;
}
function entryLocked(e) {
  const inv = e && e.invoiceId ? get.invoice(e.invoiceId) : null;
  return invoiceLocked(inv);
}
function invoiceOfMove(m) {
  return m && m.invoiceId ? get.invoice(m.invoiceId) : null;
}
function unbilledEntries(clientId, mk) {
  return DB.entries.filter(e => e.clientId === clientId && e.date.slice(0, 7) === mk && !e.invoiceId);
}
function unbilledMoves(clientId, mk) {
  const reversed = reversedIds(DB.moves);
  return DB.moves.filter(m => m.type === 'out' && m.clientId === clientId && m.date.slice(0, 7) === mk
    && !m.invoiceId && !reversed.has(m.id));
}
function unbilledTotal(clientId, mk) {
  const hours = sum(unbilledEntries(clientId, mk), entryValue);
  const parts = sum(unbilledMoves(clientId, mk), m => lineAmount(movePrice(m), m.qty));
  return round2(hours + parts);
}
/* Totais do mês: faturado, recebido, sem comprovante e a receber. */
function monthFinance(mk) {
  const active = DB.invoices.filter(i => i.month === mk && invoicePayStatus(i) !== 'cancelado');
  const billed = round2(sum(active, i => num(i.total)));
  const received = round2(sum(active, i => invoiceReceived(i)));
  const unbilled = round2(sum(DB.clients.filter(c => !c.archived), c => unbilledTotal(c.id, mk)));
  return {
    billed,
    received,
    unbilled,
    total: round2(billed + unbilled),
    pending: round2(Math.max(0, billed - received) + unbilled)
  };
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

/* Gera (ou completa) o comprovante com os atendimentos e peças do mês que
   ainda não foram faturados. Depois de um comprovante pago, os lançamentos
   novos viram um comprovante complementar. */
function buildInvoice(draft, clientId, mk, { number } = {}) {
  const c = draft.clients.find(x => x.id === clientId);
  if (!c) return null;
  const open = draft.invoices
    .filter(i => i.clientId === clientId && i.month === mk
      && ['pendente', 'enviado'].indexOf(invoicePayStatus(i)) >= 0)
    .sort((a, b) => String(a.createdAt || '').localeCompare(String(b.createdAt || '')))
    .pop() || null;
  const newEntries = draft.entries.filter(e => e.clientId === clientId && e.date.slice(0, 7) === mk && !e.invoiceId);
  const reversed = reversedIds(draft.moves);
  const newMoves = draft.moves.filter(m => m.type === 'out' && m.clientId === clientId && m.date.slice(0, 7) === mk
    && !m.invoiceId && !reversed.has(m.id));
  let inv = open;

  if (!inv) {
    if (!newEntries.length && !newMoves.length) return null;
    inv = {
      id: uid('inv'),
      clientId,
      month: mk,
      number: invoiceNumber(draft, number),
      status: 'pendente',
      createdAt: new Date().toISOString(),
      sentAt: null,
      entryIds: [],
      moveIds: [],
      payments: [],
      cancelledAt: null,
      cancelReason: '',
      dueDate: addDaysISO(todayISO(), draft.settings.dueDays)
    };
    draft.invoices.push(inv);
  } else if (number && String(number).trim() && String(number).trim() !== inv.number) {
    inv.number = invoiceNumber(draft, number);
  }

  newEntries.forEach(e => {
    if (e.rate == null) e.rate = num(c.rate);
    e.invoiceId = inv.id;
    if (!inv.entryIds.includes(e.id)) inv.entryIds.push(e.id);
  });
  newMoves.forEach(m => {
    m.invoiceId = inv.id;
    if (!inv.moveIds.includes(m.id)) inv.moveIds.push(m.id);
  });

  const data = invoiceDataFor(inv, draft);
  if (!inv.entryIds.length && !inv.moveIds.length) {
    draft.invoices = draft.invoices.filter(i => i !== inv);
    return null;
  }
  inv.status = 'pendente';
  inv.sentAt = null;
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
  if (invoiceDueDate(inv)) lines.push('Vencimento: ' + fmtDate(invoiceDueDate(inv)));
  lines.push('Situação: ' + (PAY_LABEL[invoicePayStatus(inv)] || '—'));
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
  lines.push('Horas: ' + fmtMinutes(num(inv.hours) * 60));
  if (inv.rate != null) lines.push('Valor da hora: ' + money(inv.rate));
  lines.push('Serviços: ' + money(invoiceHoursValue(inv)));
  if (num(inv.parts)) lines.push('Peças: ' + money(inv.parts));
  lines.push('TOTAL: ' + money(inv.total));
  const status = invoicePayStatus(inv);
  if (status === 'parcial' || status === 'pago') {
    lines.push('Recebido: ' + money(invoiceReceived(inv)));
    if (status === 'parcial') lines.push('Saldo a receber: ' + money(invoiceBalance(inv)));
    (inv.payments || []).forEach(p => {
      if (!num(p.amount)) return;
      lines.push((p.type === 'refund' ? 'Estorno ' : 'Pagamento ') + fmtDateTime(p.at)
        + (p.method ? ' · ' + p.method : '') + ' · ' + money(p.type === 'refund' ? -num(p.amount) : num(p.amount))
        + (p.note ? ' · ' + p.note : ''));
    });
  }
  if (status === 'cancelado') lines.push('Documento cancelado em ' + fmtDateTime(inv.cancelledAt) + (inv.cancelReason ? ' · ' + inv.cancelReason : ''));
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
    parcial: ['info', 'Parcial'],
    pago: ['ok', 'Pago'],
    cancelado: ['danger', 'Cancelado']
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
  return all + DB.clients.filter(c => !c.archived || c.id === selected).map(c => `<option value="${c.id}" ${selected === c.id ? 'selected' : ''}>${esc(c.name)}${c.archived ? ' (arquivado)' : ''}</option>`).join('');
}

const NAV = [
  ['inicio', 'Início', 'home'],
  ['chamados', 'Chamados', 'parts'],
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
