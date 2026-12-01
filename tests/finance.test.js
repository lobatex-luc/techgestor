/* Testes do núcleo financeiro do TechGestor.
   Rodam sem navegador: app.js é avaliado em um contexto com localStorage falso.
   Uso: node tests/finance.test.js  (ou bun tests/finance.test.js) */
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

function loadApp() {
  const store = {};
  const sandbox = {
    console, Date, Math, JSON, Set, Map, Array, Object, String, Number, Boolean,
    isNaN, isFinite, parseInt, parseFloat, Error, RegExp, Uint8Array, Uint32Array,
    setTimeout: () => 0,
    clearTimeout: () => {},
    setInterval: () => 0,
    localStorage: {
      getItem: k => (Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null),
      setItem: (k, v) => { store[k] = String(v); },
      removeItem: k => { delete store[k]; }
    },
    document: {
      getElementById: () => ({}),
      querySelector: () => null,
      createElement: () => ({ style: {}, classList: { add() {} }, appendChild() {}, remove() {} })
    },
    navigator: {}
  };
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(
    fs.readFileSync(path.join(__dirname, '..', 'techgestor', 'app.js'), 'utf8'),
    sandbox,
    { filename: 'app.js' }
  );
  return sandbox;
}

const ctx = loadApp();
const run = code => vm.runInContext(code, ctx);

function seed(overrides) {
  return Object.assign({
    version: 3,
    onboarded: true,
    clients: [{ id: 'cl1', name: 'Ana', rate: 100 }, { id: 'cl2', name: 'Bruno', rate: 80 }],
    items: [],
    creds: [],
    moves: [],
    entries: [
      { id: 'e1', clientId: 'cl1', date: '2026-11-01', hours: 1, workedMinutes: 60, billedMinutes: 60, rate: 100, description: 'A', source: 'manual' },
      { id: 'e2', clientId: 'cl1', date: '2026-11-05', hours: 0.5, workedMinutes: 30, billedMinutes: 30, rate: 100, description: 'B', source: 'manual' }
    ],
    invoices: [{
      id: 'inv1', clientId: 'cl1', month: '2026-11', number: '0001', status: 'pago',
      createdAt: '2026-11-02T10:00:00.000Z', total: 100, hours: 1, hoursValue: 100, parts: 0,
      items: [{ desc: 'A', value: 100 }]
    }],
    settings: { nextInvoice: 2, tech: { name: 'T' }, pay: {} }
  }, overrides || {});
}

function load(raw) {
  run(`DB = normalize(${JSON.stringify(raw)})`);
}

const DRAFT = `(() => ({ ...DB,
  clients: DB.clients.map(c => ({ ...c })),
  items: DB.items.map(i => ({ ...i })),
  entries: DB.entries.map(e => ({ ...e })),
  moves: DB.moves.map(m => ({ ...m })),
  invoices: DB.invoices.map(i => ({ ...i, entryIds: [...i.entryIds], moveIds: [...i.moveIds], payments: [...i.payments] })),
  settings: { ...DB.settings } }))()`;

let passed = 0;
function test(name, fn) {
  try {
    fn();
    passed += 1;
    console.log('ok - ' + name);
  } catch (e) {
    console.error('FALHOU - ' + name);
    console.error(e && e.stack ? e.stack : e);
    process.exit(1);
  }
}

/* 1. Comprovante pago antigo adota só os lançamentos até a emissão. */
test('migração não engole atendimento novo em comprovante pago', () => {
  load(seed());
  const r = run(`({
    linked: DB.invoices[0].entryIds.slice(),
    e1: DB.entries[0].invoiceId,
    e2: DB.entries[1].invoiceId,
    received: invoiceReceived(DB.invoices[0]),
    status: invoicePayStatus(DB.invoices[0]),
    locked: entryLocked(DB.entries[0]),
    newLocked: entryLocked(DB.entries[1])
  })`);
  assert.deepStrictEqual(Array.from(r.linked), ['e1']);
  assert.strictEqual(r.e1, 'inv1');
  assert.strictEqual(r.e2, null);
  assert.strictEqual(r.received, 100);
  assert.strictEqual(r.status, 'pago');
  assert.strictEqual(r.locked, true);
  assert.strictEqual(r.newLocked, false);
});

/* 2. Atendimento novo depois do pagamento gera comprovante complementar. */
test('novo atendimento vira comprovante complementar', () => {
  load(seed());
  const r = run(`(() => {
    const d = ${DRAFT};
    const inv = buildInvoice(d, 'cl1', '2026-11', {});
    return {
      number: inv.number,
      ids: inv.entryIds.slice(),
      total: inv.total,
      count: d.invoices.length,
      newId: inv.id,
      oldTotal: d.invoices[0].total,
      oldIds: d.invoices[0].entryIds.slice(),
      entryLink: d.entries[1].invoiceId
    };
  })()`);
  assert.strictEqual(r.count, 2);
  assert.strictEqual(r.number, '0002');
  assert.deepStrictEqual(Array.from(r.ids), ['e2']);
  assert.strictEqual(r.total, 50);
  assert.strictEqual(r.oldTotal, 100);
  assert.deepStrictEqual(Array.from(r.oldIds), ['e1']);
  assert.strictEqual(r.entryLink, r.newId);
});

/* 3. Pagamento parcial deixa saldo e situação corretos. */
test('pagamento parcial calcula saldo e situação', () => {
  load(seed());
  const r = run(`(() => {
    const inv = DB.invoices[0];
    inv.payments = [
      { id: 'p1', at: '2026-11-20T10:00:00.000Z', amount: 40, method: 'PIX', note: '', type: 'payment' },
      { id: 'p2', at: '2026-11-21T10:00:00.000Z', amount: 10, method: 'Dinheiro', note: '', type: 'payment' }
    ];
    inv.status = 'parcial';
    return { received: invoiceReceived(inv), balance: invoiceBalance(inv), status: invoicePayStatus(inv), locked: invoiceLocked(inv) };
  })()`);
  assert.strictEqual(r.received, 50);
  assert.strictEqual(r.balance, 50);
  assert.strictEqual(r.status, 'parcial');
  assert.strictEqual(r.locked, true);
});

/* 4. Estorno zera o recebido e reabre o comprovante. */
test('estorno reabre o comprovante e preserva o histórico', () => {
  load(seed());
  const r = run(`(() => {
    const inv = DB.invoices[0];
    inv.payments = [
      { id: 'p1', at: '2026-11-20T10:00:00.000Z', amount: 100, method: 'PIX', note: '', type: 'payment' },
      { id: 'p2', at: '2026-11-22T10:00:00.000Z', amount: 100, method: '', note: 'erro', type: 'refund' }
    ];
    return { received: invoiceReceived(inv), balance: invoiceBalance(inv), status: invoicePayStatus(inv), locked: invoiceLocked(inv) };
  })()`);
  assert.strictEqual(r.received, 0);
  assert.strictEqual(r.balance, 100);
  assert.strictEqual(r.status, 'pendente');
  assert.strictEqual(r.locked, false);
});

/* 5. Numeração nunca repete, inclusive em dados antigos. */
test('numeração duplicada é corrigida', () => {
  const raw = seed();
  raw.invoices.push({
    id: 'inv2', clientId: 'cl2', month: '2026-11', number: '0001', status: 'pendente',
    createdAt: '2026-11-03T10:00:00.000Z', total: 10, items: []
  });
  load(raw);
  const numbers = Array.from(run(`DB.invoices.map(i => i.number)`));
  assert.strictEqual(new Set(numbers).size, numbers.length);
  assert.deepStrictEqual(numbers, ['0001', '0002']);
});

/* 6. Atendimento gratuito entra no comprovante com valor zero. */
test('retorno gratuito gera comprovante com serviço e valor zero', () => {
  const raw = seed();
  raw.entries[1].billedMinutes = 0;
  raw.entries[1].hours = 0;
  raw.entries[1].freeReason = 'garantia';
  load(raw);
  const r = run(`(() => {
    const d = ${DRAFT};
    const inv = buildInvoice(d, 'cl1', '2026-11', {});
    return { total: inv.total, items: inv.items.length, desc: inv.items[0].desc, free: inv.items[0].value };
  })()`);
  assert.strictEqual(r.total, 0);
  assert.strictEqual(r.items, 1);
  assert.strictEqual(r.free, 0);
});

/* 7. Painel desconta o recebido e separa o que está sem comprovante. */
test('monthFinance separa faturado, recebido e pendente', () => {
  load(seed());
  const r = run(`(() => {
    const inv = DB.invoices[0];
    inv.payments = [{ id: 'p1', at: '2026-11-20T10:00:00.000Z', amount: 40, method: 'PIX', note: '', type: 'payment' }];
    inv.status = 'parcial';
    return monthFinance('2026-11');
  })()`);
  assert.strictEqual(r.billed, 100);
  assert.strictEqual(r.received, 40);
  assert.strictEqual(r.unbilled, 50);
  assert.strictEqual(r.pending, 110);
});

/* 8. Tempo mínimo: a cobrança usa o mínimo, o trabalhado fica intacto. */
test('minutos cobrados respeitam o mínimo sem perder o trabalhado', () => {
  load(seed({ settings: { nextInvoice: 2, minMinutes: 30, tech: { name: 'T' }, pay: {} } }));
  const r = run(`(() => {
    const e = { clientId: 'cl1', workedMinutes: 20, billedMinutes: Math.max(20, minMinutesFor('cl1')), hours: Math.max(20, minMinutesFor('cl1')) / 60, rate: 100 };
    return { worked: e.workedMinutes, billed: e.billedMinutes, value: entryValue(e) };
  })()`);
  assert.strictEqual(r.worked, 20);
  assert.strictEqual(r.billed, 30);
  assert.strictEqual(r.value, 50);
});

console.log('\n' + passed + ' testes passaram.');
