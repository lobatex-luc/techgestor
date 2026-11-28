/* ============================================================
   TechGestor — protótipo funcional (mobile-first)
   Dados salvos localmente via localStorage.
   ============================================================ */
'use strict';

/* ---------------------- utilidades ---------------------- */
const MONTHS = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
const KEY = 'techgestor.v1';
const pad = n => String(n).padStart(2, '0');
const todayISO = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const curMonth = () => todayISO().slice(0, 7);
const nowISO = () => new Date().toISOString();

function addMonths(mk, delta) {
  const parts = mk.split('-').map(Number);
  const d = new Date(parts[0], parts[1] - 1 + delta, 1);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
}
const prevMonth = mk => addMonths(mk, -1);

function money(v) {
  return (Number(v) || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}
function num(v, d = 0) {
  const n = Number(v);
  return Number.isFinite(n) ? n : d;
}
function hnum(v) {
  return (Number(v) || 0).toLocaleString('pt-BR', { maximumFractionDigits: 2 });
}
function fmtDate(iso) {
  return iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : '—';
}
function fmtDateTime(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} às ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
function monthLabel(mk) {
  const p = mk.split('-');
  return `${MONTHS[Number(p[1]) - 1]} ${p[0]}`;
}
function monthShort(mk) {
  const p = mk.split('-');
  return `${MONTHS[Number(p[1]) - 1].slice(0, 3)}/${p[0].slice(2)}`;
}
function esc(v) {
  return String(v == null ? '' : v).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
}
function initials(name) {
  return (name || '?').trim().split(/\s+/).slice(0, 2).map(w => w[0]).join('').toUpperCase();
}
function uid(p) {
  return `${p}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
}
function sum(arr, f) {
  return arr.reduce((a, x) => a + (f ? f(x) : x), 0);
}

/* ---------------------- ícones ---------------------- */
const ICONS = {
  home: '<path d="M3 10.7 12 3.5l9 7.2"/><path d="M5.5 9.6V20.5h13V9.6"/><path d="M9.8 20.5v-5.6h4.4v5.6"/>',
  users: '<circle cx="9.2" cy="8" r="3.6"/><path d="M2.8 20.3c0-3.4 2.9-5.6 6.4-5.6s6.4 2.2 6.4 5.6"/><path d="M17 8.6a3 3 0 0 1 0 5.9"/><path d="M18.6 20.3c0-2.3-.8-4-2.2-5"/>',
  box: '<path d="M20.5 8.2 12 3.5 3.5 8.2v7.6L12 20.5l8.5-4.7V8.2Z"/><path d="m3.5 8.2 8.5 4.7 8.5-4.7"/><path d="M12 12.9v7.6"/>',
  lock: '<rect x="4.2" y="10.2" width="15.6" height="10.6" rx="2.6"/><path d="M8.2 10.2V7.4a4 4 0 0 1 7.6 0v2.8"/>',
  receipt: '<path d="M6.2 3.2h11.6v17.6l-2.9-1.9-2.9 1.9-2.9-1.9-2.9 1.9V3.2Z"/><path d="M9 8.2h6"/><path d="M9 12.2h6"/>',
  search: '<circle cx="11" cy="11" r="6.2"/><path d="m16 16 4 4"/>',
  plus: '<path d="M12 5.5v13"/><path d="M5.5 12h13"/>',
  back: '<path d="M14.5 5.5 8 12l6.5 6.5"/>',
  left: '<path d="M14.5 5.5 8 12l6.5 6.5"/>',
  right: '<path d="M9.5 5.5 16 12l-6.5 6.5"/>',
  down: '<path d="m6 9.5 6 6 6-6"/>',
  edit: '<path d="M15.4 4.6l4 4"/><path d="M4 20l1-4.6L16.2 4.2a1.7 1.7 0 0 1 2.4 0l1.2 1.2a1.7 1.7 0 0 1 0 2.4L8.6 19 4 20Z"/>',
  trash: '<path d="M4.5 7h15"/><path d="M9.5 7V4.8h5V7"/><path d="M6.5 7l.8 12.2a1.6 1.6 0 0 0 1.6 1.5h6.2a1.6 1.6 0 0 0 1.6-1.5L17.5 7"/>',
  eye: '<path d="M2.5 12S6 5.8 12 5.8 21.5 12 21.5 12 18 18.2 12 18.2 2.5 12 2.5 12Z"/><circle cx="12" cy="12" r="2.8"/>',
  eyeoff: '<path d="M4 4l16 16"/><path d="M9.6 5.9A9.6 9.6 0 0 1 12 5.6c6 0 9.5 6.2 9.5 6.2a17 17 0 0 1-3 3.7"/><path d="M6.4 7.7C4 9.5 2.5 11.8 2.5 11.8S6 18 12 18a9.6 9.6 0 0 0 3.6-.7"/><path d="M10 10a2.8 2.8 0 0 0 4 4"/>',
  copy: '<rect x="9" y="9" width="11" height="11" rx="2.2"/><path d="M15 5.5A2.3 2.3 0 0 0 12.7 3.2H6.4a2 2 0 0 0-2 2v6.5A2.3 2.3 0 0 0 6.7 14"/>',
  play: '<path d="M8 5.2 18.5 12 8 18.8V5.2Z"/>',
  pause: '<path d="M9 5.5v13"/><path d="M15 5.5v13"/>',
  stop: '<rect x="6.5" y="6.5" width="11" height="11" rx="1.8"/>',
  check: '<path d="m5 12.5 4.6 4.5L19 6.5"/>',
  mail: '<rect x="3" y="5.5" width="18" height="13" rx="2.4"/><path d="m4 7 8 6 8-6"/>',
  moon: '<path d="M20 14.5A8.2 8.2 0 0 1 9.5 4 8.4 8.4 0 1 0 20 14.5Z"/>',
  sun: '<circle cx="12" cy="12" r="4.2"/><path d="M12 2.6v2M12 19.4v2M2.6 12h2M19.4 12h2M5.2 5.2l1.4 1.4M17.4 17.4l1.4 1.4M18.8 5.2l-1.4 1.4M6.6 17.4 5.2 18.8"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M12 2.8v2.3M12 18.9v2.3M4.5 7.2l2 1.2M17.5 15.6l2 1.2M4.5 16.8l2-1.2M17.5 8.4l2-1.2"/>',
  alert: '<path d="M12 4.5 21 19.5H3L12 4.5Z"/><path d="M12 10v4.2"/><path d="M12 17.1v.1"/>',
  key: '<circle cx="8" cy="8" r="4"/><path d="m11 11 8.5 8.5"/><path d="m16 16 2-2 2 2-2 2"/>',
  link: '<path d="M10.5 13.5a4 4 0 0 0 5.7 0l2.3-2.3a4 4 0 0 0-5.7-5.7L11 7.2"/><path d="M13.5 10.5a4 4 0 0 0-5.7 0l-2.3 2.3a4 4 0 0 0 5.7 5.7l1.8-1.7"/>',
  clock: '<circle cx="12" cy="12" r="8.4"/><path d="M12 7.4V12l3.2 2"/>',
  wallet: '<rect x="3" y="6.5" width="18" height="12.5" rx="2.6"/><path d="M3 10.5h18"/><circle cx="16.6" cy="14.6" r="1.2"/>',
  parts: '<path d="M20.4 6.6a4.2 4.2 0 0 1-5.4 5.4L8 19h-3v-3l7-7a4.2 4.2 0 0 1 5.4-5.4l-2.6 2.6 2 2 2.6-2.6Z"/>',
  arrowDown: '<path d="M12 4.5v15"/><path d="m6 13.5 6 6 6-6"/>',
  arrowUp: '<path d="M12 19.5v-15"/><path d="m6 10.5 6-6 6 6"/>',
  finger: '<path d="M12 3.6a7.9 7.9 0 0 0-7.9 7.9v2.7"/><path d="M19.9 11.5a7.9 7.9 0 0 0-7.9-7.9"/><path d="M9.2 20.4a11 11 0 0 1-1.5-5.5"/><path d="M12 7.9a3.6 3.6 0 0 1 3.6 3.6v4.3a11 11 0 0 1-1 4.6"/><path d="M12 11.6v4.8a10 10 0 0 1-.8 4"/>',
  lockOpen: '<rect x="4.2" y="10.2" width="15.6" height="10.6" rx="2.6"/><path d="M8.2 10.2V7.4a4 4 0 0 1 7.4-2"/>',
  delete: '<path d="M6.5 6.5l11 11"/><path d="M17.5 6.5l-11 11"/>',
  external: '<path d="M14 4.5h5.5V10"/><path d="M19.5 4.5 11 13"/><path d="M18 14.5v4a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 4 18.5v-11A1.5 1.5 0 0 1 5.5 6h4"/>',
  phone: '<path d="M6.2 3.5h2.6l1.7 4.2-2 1.5a11.5 11.5 0 0 0 5.3 5.3l1.5-2 4.2 1.7v2.6a2.2 2.2 0 0 1-2.4 2.2C9.9 18.3 5.7 14.1 4 6.1a2.2 2.2 0 0 1 2.2-2.6Z"/>'
};
function ico(name, cls) {
  return `<svg class="ico ${cls || ''}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] || ''}</svg>`;
}

/* ---------------------- dados ---------------------- */
let DB = null;
const S = {
  tab: 'inicio',
  stack: [{ name: 'inicio' }],
  month: curMonth(),
  q: {},
  vault: false,
  pin: '',
  shown: new Set(),
  timer: null,
  batch: null,
  listRender: null
};

const appEl = document.getElementById('app');
const toastsEl = document.getElementById('toasts');

function persist() {
  try {
    localStorage.setItem(KEY, JSON.stringify(DB));
  } catch (e) {
    toast('Não foi possível salvar os dados neste dispositivo.');
  }
}

function seed() {
  const mk = curMonth();
  const pm = prevMonth(mk);
  const day = (m, d) => `${m}-${pad(Math.min(d, 28))}`;

  const clients = [
    { id: 'c1', name: 'Ana Paula Ribeiro', email: 'ana.ribeiro@email.com', phone: '(11) 98812-4477', doc: '421.335.890-12', address: 'Rua das Acácias, 210 – São Paulo/SP', rate: 125, notes: 'Notebook Dell, rede doméstica e backup em nuvem.' },
    { id: 'c2', name: 'Marcos Vinícius Alves', email: 'marcos.alves@techsul.com.br', phone: '(11) 97744-2091', doc: '24.881.302/0001-55', address: 'Av. Paulista, 1842, cj. 74 – São Paulo/SP', rate: 450, notes: 'Servidor de arquivos e infraestrutura do escritório.' },
    { id: 'c3', name: 'Clínica Bem Viver', email: 'contato@bemviver.com.br', phone: '(11) 3322-7788', doc: '12.445.991/0001-08', address: 'Rua Harmonia, 85 – Vila Madalena, São Paulo/SP', rate: 180, notes: 'Recepção, prontuário eletrônico e impressão em rede.' }
  ];

  const entries = [
    { id: 'e1', clientId: 'c1', date: day(mk, 3), hours: 2.5, description: 'Manutenção preventiva do notebook', source: 'manual' },
    { id: 'e2', clientId: 'c1', date: day(mk, 9), hours: 2, description: 'Troca de SSD e migração de dados', source: 'manual' },
    { id: 'e3', clientId: 'c1', date: day(mk, 16), hours: 2.5, description: 'Configuração de backup em nuvem', source: 'timer' },
    { id: 'e4', clientId: 'c2', date: day(mk, 6), hours: 1.5, description: 'Ajuste no servidor de arquivos', source: 'timer' },
    { id: 'e5', clientId: 'c2', date: day(mk, 18), hours: 1.5, description: 'Reunião técnica e plano de rede', source: 'manual' },
    { id: 'e6', clientId: 'c3', date: day(mk, 4), hours: 1, description: 'Suporte aos computadores da recepção', source: 'manual' },
    { id: 'e7', clientId: 'c3', date: day(mk, 12), hours: 2, description: 'Instalação de impressora em rede', source: 'timer' },
    { id: 'e8', clientId: 'c3', date: day(mk, 21), hours: 1.5, description: 'Atualização do sistema de prontuário', source: 'manual' },
    { id: 'e9', clientId: 'c1', date: day(pm, 8), hours: 3, description: 'Formatação e instalação do Windows', source: 'manual' },
    { id: 'e10', clientId: 'c1', date: day(pm, 22), hours: 3, description: 'Ajustes finais e testes', source: 'manual' },
    { id: 'e11', clientId: 'c2', date: day(pm, 14), hours: 3, description: 'Manutenção do servidor e backup', source: 'manual' },
    { id: 'e12', clientId: 'c3', date: day(pm, 19), hours: 4, description: 'Revisão dos equipamentos da clínica', source: 'manual' }
  ];

  const items = [
    { id: 'i1', name: 'SSD Kingston A400 480GB', category: 'Armazenamento', qty: 6, costPrice: 189.9, salePrice: 289.9, minQty: 3 },
    { id: 'i2', name: 'Memória RAM DDR4 8GB', category: 'Componentes', qty: 2, costPrice: 145, salePrice: 219, minQty: 4 },
    { id: 'i3', name: 'Cabo HDMI 2.0 – 2m', category: 'Cabos', qty: 12, costPrice: 18.5, salePrice: 39.9, minQty: 5 },
    { id: 'i4', name: 'Fonte ATX 500W', category: 'Componentes', qty: 1, costPrice: 165, salePrice: 249, minQty: 2 },
    { id: 'i5', name: 'Pasta térmica MX-4 4g', category: 'Insumos', qty: 9, costPrice: 32, salePrice: 59.9, minQty: 3 }
  ];

  const moves = [
    { id: 'm1', itemId: 'i1', type: 'in', qty: 4, clientId: null, date: day(mk, 2), note: 'Compra no fornecedor InfoParts' },
    { id: 'm2', itemId: 'i3', type: 'out', qty: 2, clientId: 'c1', date: day(mk, 9), note: 'Instalação na mesa do escritório' },
    { id: 'm3', itemId: 'i5', type: 'out', qty: 1, clientId: 'c1', date: day(mk, 3), note: 'Manutenção do notebook' },
    { id: 'm4', itemId: 'i2', type: 'out', qty: 1, clientId: 'c3', date: day(mk, 12), note: 'Upgrade da recepção' },
    { id: 'm5', itemId: 'i3', type: 'in', qty: 10, clientId: null, date: day(pm, 25), note: 'Reposição de cabos' }
  ];

  const creds = [
    { id: 'p1', clientId: 'c1', service: 'E-mail Gmail', username: 'ana.ribeiro@gmail.com', password: 'Ana@2024#Forte', url: 'https://mail.google.com', notes: 'Conta principal — recuperação no celular da cliente.' },
    { id: 'p2', clientId: 'c2', service: 'Servidor de arquivos', username: 'admin', password: 'Srv!Arquivos#2024', url: 'https://192.168.0.10:5000', notes: 'Acesso somente pela VPN do escritório.' },
    { id: 'p3', clientId: 'c3', service: 'Sistema de prontuário', username: 'clinica.admin', password: 'Pront@2024!Bem', url: 'https://prontuario.bemviver.com.br', notes: 'Perfil administrador — não compartilhar com a recepção.' },
    { id: 'p4', clientId: 'c3', service: 'Roteador Wi-Fi', username: 'admin', password: 'W1-Fi#BemViver', url: 'http://192.168.1.1', notes: 'Senha do Wi-Fi dos hóspedes: bemviver2024.' }
  ];

  const invoices = [
    {
      id: 'f1', clientId: 'c1', month: pm, number: '0042', status: 'pago', hours: 6, parts: 0, total: 750,
      sentAt: `${day(pm, 5)}T10:12:00.000Z`, createdAt: `${day(pm, 5)}T10:10:00.000Z`,
      items: [
        { date: day(pm, 8), desc: 'Formatação e instalação do Windows', hours: 3, rate: 125, value: 375 },
        { date: day(pm, 22), desc: 'Ajustes finais e testes', hours: 3, rate: 125, value: 375 }
      ],
      partItems: []
    },
    {
      id: 'f2', clientId: 'c2', month: pm, number: '0043', status: 'enviado', hours: 3, parts: 0, total: 1350,
      sentAt: `${day(pm, 5)}T10:14:00.000Z`, createdAt: `${day(pm, 5)}T10:11:00.000Z`,
      items: [{ date: day(pm, 14), desc: 'Manutenção do servidor e backup', hours: 3, rate: 450, value: 1350 }],
      partItems: []
    },
    {
      id: 'f3', clientId: 'c3', month: pm, number: '0044', status: 'pendente', hours: 4, parts: 0, total: 720,
      sentAt: null, createdAt: `${day(pm, 28)}T09:00:00.000Z`,
      items: [{ date: day(pm, 19), desc: 'Revisão dos equipamentos da clínica', hours: 4, rate: 180, value: 720 }],
      partItems: []
    }
  ];

  return {
    settings: {
      theme: 'light',
      autoSend: true,
      sendDay: 5,
      pin: '1234',
      nextInvoice: 45,
      tech: { name: 'Carlos Menezes', doc: '38.221.774/0001-19', email: 'carlos@techgestor.com.br', phone: '(11) 99000-1234' }
    },
    clients,
    entries,
    items,
    moves,
    creds,
    invoices
  };
}

function normalize(d) {
  d.settings = Object.assign({
    theme: 'light',
    autoSend: true,
    sendDay: 5,
    pin: '1234',
    nextInvoice: 45
  }, d.settings || {});
  d.settings.tech = Object.assign(
    { name: 'Carlos Menezes', doc: '38.221.774/0001-19', email: 'carlos@techgestor.com.br', phone: '(11) 99000-1234' },
    d.settings.tech || {}
  );
  d.clients = d.clients || [];
  d.entries = d.entries || [];
  d.items = d.items || [];
  d.moves = d.moves || [];
  d.creds = d.creds || [];
  d.invoices = d.invoices || [];
  return d;
}

function loadDB() {
  let raw = null;
  try { raw = localStorage.getItem(KEY); } catch (e) { raw = null; }
  if (raw) {
    try {
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.clients)) return normalize(parsed);
    } catch (e) { /* dados inválidos: recria */ }
  }
  const fresh = seed();
  try { localStorage.setItem(KEY, JSON.stringify(fresh)); } catch (e) { /* modo privado */ }
  return fresh;
}

DB = loadDB();

/* ---------------------- consultas ---------------------- */
const get = {
  client: id => DB.clients.find(c => c.id === id),
  item: id => DB.items.find(i => i.id === id),
  cred: id => DB.creds.find(c => c.id === id),
  invoice: id => DB.invoices.find(i => i.id === id)
};

function hoursOf(clientId, mk) {
  return sum(DB.entries.filter(e => e.clientId === clientId && e.date.startsWith(mk)), e => num(e.hours));
}
function partsOf(clientId, mk) {
  return sum(DB.moves.filter(m => m.type === 'out' && m.clientId === clientId && m.date.startsWith(mk)), m => {
    const it = get.item(m.itemId);
    return it ? it.salePrice * m.qty : 0;
  });
}
function totalFor(clientId, mk) {
  const c = get.client(clientId);
  if (!c) return 0;
  return hoursOf(clientId, mk) * c.rate + partsOf(clientId, mk);
}

function timerElapsed() {
  if (!S.timer) return 0;
  return S.timer.acc + (S.timer.running ? Date.now() - S.timer.startedAt : 0);
}
function fmtClock(ms) {
  const t = Math.max(0, Math.floor(ms / 1000));
  return `${pad(Math.floor(t / 3600))}:${pad(Math.floor((t % 3600) / 60))}:${pad(t % 60)}`;
}

function invoiceData(c, mk) {
  const entries = DB.entries
    .filter(e => e.clientId === c.id && e.date.startsWith(mk))
    .sort((a, b) => a.date.localeCompare(b.date));
  const moves = DB.moves
    .filter(m => m.type === 'out' && m.clientId === c.id && m.date.startsWith(mk))
    .sort((a, b) => a.date.localeCompare(b.date));
  const items = entries.map(e => ({ date: e.date, desc: e.description, hours: num(e.hours), rate: c.rate, value: num(e.hours) * c.rate }));
  const parts = moves.map(m => {
    const it = get.item(m.itemId);
    return { name: it ? it.name : 'Item removido', qty: m.qty, date: m.date, value: it ? it.salePrice * m.qty : 0 };
  });
  const hours = sum(items, i => i.hours);
  const partsTotal = sum(parts, p => p.value);
  return { items, parts, hours, partsTotal, total: hours * c.rate + partsTotal };
}

function peekNumber() {
  return String(DB.settings.nextInvoice || 45).padStart(4, '0');
}
function allocateNumber() {
  const n = DB.settings.nextInvoice || 45;
  DB.settings.nextInvoice = n + 1;
  return String(n).padStart(4, '0');
}

function buildInvoice(clientId, mk, opts) {
  opts = opts || {};
  const c = get.client(clientId);
  if (!c) return null;
  const data = invoiceData(c, mk);
  let inv = DB.invoices.find(i => i.clientId === clientId && i.month === mk);
  const number = opts.number || (inv && inv.number) || allocateNumber();
  const patch = {
    number,
    hours: data.hours,
    parts: data.partsTotal,
    total: data.total,
    items: data.items,
    partItems: data.parts
  };
  if (!inv) {
    inv = Object.assign({
      id: uid('inv'),
      clientId,
      month: mk,
      status: 'pendente',
      createdAt: nowISO(),
      sentAt: null
    }, patch);
    DB.invoices.push(inv);
  } else {
    Object.assign(inv, patch);
  }
  if (opts.send) {
    inv.sentAt = nowISO();
    if (inv.status !== 'pago') inv.status = 'enviado';
  }
  return inv;
}

/* ---------------------- blocos de interface ---------------------- */
const TABS = [
  ['inicio', 'Início', 'home'],
  ['clientes', 'Clientes', 'users'],
  ['estoque', 'Estoque', 'box'],
  ['senhas', 'Senhas', 'lock'],
  ['faturas', 'Faturas', 'receipt']
];

function themeBtn() {
  return `<button class="iconbtn" data-act="theme" aria-label="Alternar tema">${ico(DB.settings.theme === 'dark' ? 'sun' : 'moon')}</button>`;
}
function confBtn() {
  return `<button class="iconbtn" data-act="config" aria-label="Ajustes">${ico('settings')}</button>`;
}
function navBtn(tab, label, icon) {
  return `<button class="navbtn ${S.tab === tab ? 'on' : ''}" data-act="tab" data-tab="${tab}">${ico(icon, 'navico')}<span>${label}</span></button>`;
}
function bottomNav() {
  return `<nav class="nav">${TABS.map(t => navBtn(t[0], t[1], t[2])).join('')}</nav>`;
}
function shell(opts, content) {
  const back = !!opts.back;
  return `<header class="appbar">
      ${back
        ? `<button class="iconbtn" data-act="back" aria-label="Voltar">${ico('back')}</button>`
        : `<div class="brandmark">TG</div>`}
      <div class="appbar-titles">
        <h1>${esc(opts.title)}</h1>
        ${opts.subtitle ? `<p>${esc(opts.subtitle)}</p>` : ''}
      </div>
      <div class="appbar-actions">${opts.actions || ''}</div>
    </header>
    <main class="content">${content}</main>${bottomNav()}`;
}
function monthBar() {
  return `<div class="monthbar">
      <button class="iconbtn sm" data-act="month" data-delta="-1" aria-label="Mês anterior">${ico('left')}</button>
      <span>${monthLabel(S.month)}</span>
      <button class="iconbtn sm" data-act="month" data-delta="1" aria-label="Próximo mês">${ico('right')}</button>
    </div>`;
}
function emptyBox(title, text) {
  return `<div class="empty">${ico('search')}<strong>${esc(title || 'Nada por aqui')}</strong><span>${esc(text || '')}</span></div>`;
}
function statusBadge(status) {
  const map = {
    pago: ['Pago', 'ok'],
    enviado: ['Enviado', 'info'],
    pendente: ['Pendente', 'warn']
  };
  const item = map[status] || ['Pendente', 'warn'];
  return `<span class="badge ${item[1]}">${item[0]}</span>`;
}
function field(label, name, value, extra) {
  return `<label class="field"><span>${esc(label)}</span><input class="input" name="${name}" value="${esc(value)}" ${extra || ''}></label>`;
}
function clientOptions(selected, allowEmpty) {
  const opts = DB.clients.map(c => `<option value="${c.id}" ${selected === c.id ? 'selected' : ''}>${esc(c.name)}</option>`).join('');
  return (allowEmpty ? `<option value="" ${!selected ? 'selected' : ''}>Nenhum</option>` : '') + opts;
}
function toast(msg) {
  if (!toastsEl) return;
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = msg;
  toastsEl.appendChild(el);
  setTimeout(() => {
    el.style.transition = 'opacity .2s';
    el.style.opacity = '0';
    setTimeout(() => el.remove(), 220);
  }, 2300);
}
function copyText(text, label) {
  const done = () => toast(`${label || 'Texto'} copiado.`);
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(done).catch(() => fallbackCopy(text, done));
  } else {
    fallbackCopy(text, done);
  }
}
function fallbackCopy(text, done) {
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.style.position = 'fixed';
  ta.style.opacity = '0';
  document.body.appendChild(ta);
  ta.select();
  try { document.execCommand('copy'); done(); } catch (e) { toast('Não foi possível copiar.'); }
  ta.remove();
}
