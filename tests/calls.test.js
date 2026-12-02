/* Testes dos chamados, orçamento, vencimento, relatório e backup cifrado.
   Uso: node tests/calls.test.js  (ou bun tests/calls.test.js) */
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');
const { webcrypto } = require('crypto');

function makeSandbox() {
  const store = {};
  const sandbox = {
    console, Date, Math, JSON, Set, Map, Array, Object, String, Number, Boolean,
    isNaN, isFinite, parseInt, parseFloat, Error, RegExp,
    Uint8Array, Uint32Array, TextEncoder, TextDecoder,
    crypto: webcrypto, btoa, atob,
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
  return sandbox;
}

const ctx = makeSandbox();
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'techgestor', 'app.js'), 'utf8'), ctx, { filename: 'app.js' });
const run = code => vm.runInContext(code, ctx);

function seed(overrides) {
  return Object.assign({
    version: 5,
    onboarded: true,
    clients: [{ id: 'cl1', name: 'Ana', rate: 100 }],
    items: [{ id: 'it1', name: 'SSD', qty: 10, costPrice: 30, salePrice: 80, minQty: 1 }],
    calls: [],
    creds: [],
    moves: [],
    entries: [],
    invoices: [],
    settings: { nextInvoice: 1, nextCall: 1, dueDays: 7, tech: { name: 'T' }, pay: {} }
  }, overrides || {});
}
function load(raw) {
  run(`DB = normalize(${JSON.stringify(raw)})`);
}

let passed = 0;
const tests = [];
function test(name, fn) { tests.push([name, fn]); }

/* 1. Chamado antigo em texto vira entidade e o atendimento fica vinculado. */
test('migra o número do chamado digitado no atendimento', () => {
  load(seed({
    entries: [
      { id: 'e1', clientId: 'cl1', date: '2026-11-02', hours: 1, chamado: '2014785', description: 'Formatação' },
      { id: 'e2', clientId: 'cl1', date: '2026-11-03', hours: 1, chamado: '2014785', description: 'Limpeza' }
    ]
  }));
  const r = run(`({
    count: DB.calls.length,
    number: DB.calls[0].number,
    status: DB.calls[0].status,
    linked: DB.entries.every(e => e.callId === DB.calls[0].id)
  })`);
  assert.strictEqual(r.count, 1);
  assert.strictEqual(r.number, '2014785');
  assert.strictEqual(r.status, 'entregue');
  assert.strictEqual(r.linked, true);
});

/* 2. Numeração de chamado não repete. */
test('próximo chamado pula números já usados', () => {
  load(seed({ calls: [{ id: 'c1', number: '0001', clientId: 'cl1' }, { id: 'c2', number: '0003', clientId: 'cl1' }] }));
  const r = run(`(() => {
    const d = { ...DB, calls: DB.calls.map(c => ({ ...c })), settings: { ...DB.settings, nextCall: 1 } };
    const first = nextCallNumber(d);
    const second = nextCallNumber(d);
    return { first, second, next: d.settings.nextCall };
  })()`);
  assert.strictEqual(r.first, '0002');
  assert.strictEqual(r.second, '0004');
  assert.strictEqual(r.next, 5);
});

/* 3. Orçamento soma linhas com quantidade e preço congelados. */
test('total do orçamento soma serviços e peças', () => {
  load(seed({ calls: [{
    id: 'c1', number: '0001', clientId: 'cl1', status: 'orcamento',
    budget: { lines: [
      { id: 'l1', kind: 'service', desc: 'Formatação', qty: 1, price: 120 },
      { id: 'l2', kind: 'part', desc: 'SSD', qty: 2, price: 80.5 }
    ], status: 'pendente' }
  }] }));
  const r = run(`({
    total: budgetTotal(DB.calls[0].budget),
    lines: DB.calls[0].budget.lines.length,
    status: DB.calls[0].budget.status
  })`);
  assert.strictEqual(r.total, 281);
  assert.deepStrictEqual(Array.from([r.lines, r.status]), [2, 'pendente']);
});

/* 4. Vencimento padrão, atraso e baixa com pagamento. */
test('vencimento calcula atraso e some quando o comprovante é pago', () => {
  load(seed({ invoices: [
    { id: 'inv1', clientId: 'cl1', month: '2026-11', number: '0001', status: 'pendente', createdAt: '2026-11-01T10:00:00.000Z', total: 100, hoursValue: 100, hours: 1 },
    { id: 'inv2', clientId: 'cl1', month: '2026-11', number: '0002', status: 'pendente', createdAt: '2026-11-01T10:00:00.000Z', total: 50, hoursValue: 50, hours: 0.5 }
  ] }));
  const r = run(`(() => {
    const inv = DB.invoices[0];
    const before = { due: invoiceDueDate(inv), overdue: invoiceOverdue(inv), total: overdueTotal() };
    inv.payments = [{ id: 'p1', at: '2026-11-20T10:00:00.000Z', amount: 100, type: 'payment' }];
    return { before, after: invoiceOverdue(inv), due: invoiceDueDate(DB.invoices[1]) };
  })()`);
  assert.strictEqual(r.before.due, '2026-11-08');
  assert.strictEqual(r.before.overdue, true);
  assert.strictEqual(r.before.total, 150);
  assert.strictEqual(r.after, false);
  assert.strictEqual(r.due, '2026-11-08');
});

/* 5. Relatório separa produção, recebido no mês e custo de peças. */
test('relatório do mês calcula produção, recebimento e margem', () => {
  load(seed({
    entries: [
      { id: 'e1', clientId: 'cl1', date: '2026-11-02', hours: 2, workedMinutes: 120, billedMinutes: 120, rate: 100, description: 'A', invoiceId: 'inv1' },
      { id: 'e2', clientId: 'cl1', date: '2026-11-05', hours: 1, workedMinutes: 60, billedMinutes: 60, rate: 100, description: 'B' }
    ],
    moves: [{ id: 'm1', itemId: 'it1', type: 'out', qty: 1, clientId: 'cl1', date: '2026-11-06', salePrice: 80, costPrice: 30, itemName: 'SSD' }],
    invoices: [{
      id: 'inv1', clientId: 'cl1', month: '2026-11', number: '0001', status: 'parcial',
      createdAt: '2026-11-02T10:00:00.000Z', total: 200, hoursValue: 200, hours: 2, parts: 0,
      entryIds: ['e1'], moveIds: [],
      payments: [{ id: 'p1', at: '2026-11-20T10:00:00.000Z', amount: 50, type: 'payment' }]
    }]
  }));
  const r = run(`reportFor('2026-11')`);
  assert.strictEqual(r.billed, 200);
  assert.strictEqual(r.received, 50);
  assert.strictEqual(r.unbilled, 180);
  assert.strictEqual(r.partsRevenue, 80);
  assert.strictEqual(r.partsCost, 30);
  assert.strictEqual(r.produced, 380);
  assert.strictEqual(r.margin, 350);
  assert.strictEqual(r.minutes, 180);
});

/* 6. Peça devolvida (estorno) deixa de contar como usada no chamado. */
test('devolução tira a peça da lista do chamado sem apagar o histórico', () => {
  load(seed({
    calls: [{ id: 'c1', number: '0001', clientId: 'cl1', status: 'aprovado' }],
    moves: [
      { id: 'm1', itemId: 'it1', type: 'out', qty: 2, clientId: 'cl1', callId: 'c1', date: '2026-11-02', salePrice: 80, costPrice: 30 },
      { id: 'm2', itemId: 'it1', type: 'in', qty: 2, clientId: 'cl1', callId: 'c1', date: '2026-11-03', reverses: 'm1' }
    ]
  }));
  const r = run(`({ parts: callParts(DB.calls[0]).length, moves: DB.moves.length })`);
  assert.strictEqual(r.parts, 0);
  assert.strictEqual(r.moves, 2);
});

/* 7. Peça devolvida não entra no comprovante nem no total do mês. */
test('peça devolvida fica fora da cobrança', () => {
  load(seed({
    entries: [{ id: 'e1', clientId: 'cl1', date: '2026-11-02', hours: 1, workedMinutes: 60, billedMinutes: 60, rate: 100, description: 'Reparo' }],
    moves: [
      { id: 'm1', itemId: 'it1', type: 'out', qty: 2, clientId: 'cl1', date: '2026-11-03', salePrice: 80, costPrice: 30 },
      { id: 'm2', itemId: 'it1', type: 'in', qty: 2, clientId: 'cl1', date: '2026-11-04', reverses: 'm1' }
    ]
  }));
  const r = run(`(() => {
    const d = { ...DB, clients: DB.clients.map(c => ({ ...c })), items: DB.items.map(i => ({ ...i })),
      entries: DB.entries.map(e => ({ ...e })), moves: DB.moves.map(m => ({ ...m })),
      invoices: DB.invoices.map(i => ({ ...i, entryIds: [...i.entryIds], moveIds: [...i.moveIds], payments: [...i.payments] })),
      settings: { ...DB.settings } };
    const inv = buildInvoice(d, 'cl1', '2026-11', {});
    return { partsOf: partsOf('cl1', '2026-11'), unbilled: unbilledTotal('cl1', '2026-11'),
      total: inv.total, parts: inv.parts, moves: inv.moveIds.length };
  })()`);
  assert.strictEqual(r.partsOf, 0);
  assert.strictEqual(r.unbilled, 100);
  assert.strictEqual(r.total, 100);
  assert.strictEqual(r.parts, 0);
  assert.strictEqual(r.moves, 0);
});

/* 8. Backup cifrado: abre com a senha certa e falha com a errada. */
test('backup cifrado faz ida e volta e recusa senha errada', async () => {
  const bctx = makeSandbox();
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'techgestor', 'app.cripto.js'), 'utf8'), bctx, { filename: 'app.cripto.js' });
  const env = await vm.runInContext(`encryptBackup('{"ola":"mundo"}', 'senha-forte')`, bctx);
  assert.ok(env.ct && env.salt && env.iv);
  assert.strictEqual(env.enc, 1);
  const plain = await vm.runInContext(`decryptBackup(${JSON.stringify(env)}, 'senha-forte')`, bctx);
  assert.strictEqual(plain, '{"ola":"mundo"}');
  await assert.rejects(vm.runInContext(`decryptBackup(${JSON.stringify(env)}, 'senha-errada')`, bctx));
});

(async () => {
  for (const [name, fn] of tests) {
    try {
      await fn();
      passed += 1;
      console.log('ok - ' + name);
    } catch (e) {
      console.error('FALHOU - ' + name);
      console.error(e && e.stack ? e.stack : e);
      process.exit(1);
    }
  }
  console.log('\n' + passed + ' testes passaram.');
})();
