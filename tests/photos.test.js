/* Testes do armazenamento de fotos (v2.5.0).
   A imagem saiu do JSON do banco e foi para o IndexedDB; o banco guarda só
   a ficha (id, chamado, data, tamanho). Roda sem navegador, com um
   IndexedDB de mentira em memória.
   Uso: node tests/photos.test.js */

'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

/* ---------- IndexedDB falso, só com o que o app usa ---------- */
function fakeIndexedDB() {
  const stores = {};

  function request(fill) {
    const req = {};
    setTimeout(() => {
      try {
        const v = fill();
        req.result = v && v.result;
        if (req.onsuccess) req.onsuccess();
      } catch (e) {
        req.error = e;
        if (req.onerror) req.onerror();
      }
    }, 0);
    return req;
  }

  const db = {
    objectStoreNames: { contains: name => Object.prototype.hasOwnProperty.call(stores, name) },
    createObjectStore: name => { stores[name] = new Map(); },
    transaction(name) {
      const store = stores[name];
      const tx = {};
      tx.objectStore = () => ({
        put: row => request(() => { store.set(row.id, { id: row.id, data: row.data }); return { result: row.id }; }),
        delete: id => request(() => { store.delete(id); return { result: undefined }; }),
        getAll: () => request(() => ({ result: Array.from(store.values()) }))
      });
      /* O complete vem depois dos pedidos, como no navegador. */
      setTimeout(() => { if (tx.oncomplete) tx.oncomplete(); }, 15);
      return tx;
    }
  };

  return {
    stores: stores,
    api: {
      open() {
        const req = {};
        setTimeout(() => {
          req.result = db;
          if (req.onupgradeneeded) req.onupgradeneeded();
          if (req.onsuccess) req.onsuccess();
        }, 0);
        return req;
      }
    }
  };
}

/* ---------- ambiente mínimo para carregar app.extras.js ---------- */
function loadExtras(options) {
  const opts = options || {};
  const idb = fakeIndexedDB();
  const el = () => ({ style: {}, textContent: '', id: '', appendChild() {}, click() {}, remove() {} });
  const sandbox = {
    console, Date, Math, JSON, Set, Map, Array, Object, String, Number, Boolean,
    isNaN, isFinite, parseInt, parseFloat, Error, RegExp, Promise, setTimeout, clearTimeout,
    confirm: () => true,
    toast: () => {},
    document: {
      getElementById: () => null,
      querySelector: () => null,
      createElement: el,
      head: { appendChild() {} },
      body: { appendChild() {} },
      addEventListener() {}
    },
    navigator: {},
    ICONS: {},
    S: { month: '2026-12', stack: [{ name: 'inicio' }] },
    view: () => '',
    render: () => {},
    persist: () => true,
    /* utilidades do app.js que o extras usa */
    str: v => (typeof v === 'string' ? v : v == null ? '' : String(v)),
    num: v => { const n = parseFloat(String(v == null ? '' : v).replace(',', '.')); return isNaN(n) ? 0 : n; },
    round2: v => Math.round((Number(v) || 0) * 100) / 100,
    sum: (list, fn) => list.reduce((a, x) => a + (Number(fn(x)) || 0), 0),
    uid: p => p + '_' + Math.random().toString(36).slice(2, 8),
    todayISO: () => '2026-12-07',
    addDaysISO: () => '2026-12-07',
    money: v => 'R$ ' + Number(v || 0).toFixed(2),
    esc: v => String(v == null ? '' : v),
    fmtDate: v => String(v || ''),
    fmtDateTime: v => String(v || ''),
    monthLabel: () => 'dezembro de 2026',
    monthShort: () => 'dez/26',
    monthBar: () => '',
    monthFinance: () => ({ received: 1000 }),
    shell: (o, c) => c,
    ico: () => '',
    emptyBox: () => '',
    clientOptions: () => '',
    themeBtn: () => '',
    confBtn: () => '',
    currentScreen: () => ({ name: 'inicio' }),
    push: () => {},
    go: () => {}
  };
  sandbox.window = sandbox;
  if (opts.noIdb) sandbox.indexedDB = undefined;
  else sandbox.indexedDB = idb.api;

  sandbox.DB = {
    clients: [{ id: 'cl1', name: 'Ana' }],
    calls: [{ id: 'call1', number: '0001' }],
    settings: {
      photos: opts.photos ? opts.photos() : [],
      expenses: [],
      agenda: []
    }
  };

  vm.createContext(sandbox);
  vm.runInContext(
    fs.readFileSync(path.join(__dirname, '..', 'techgestor', 'app.extras.js'), 'utf8'),
    sandbox,
    { filename: 'app.extras.js' }
  );
  return { ctx: sandbox, idb: idb };
}

function wait(ms) { return new Promise(resolve => setTimeout(resolve, ms || 60)); }

let passed = 0;
const tests = [];
function test(name, fn) {
  tests.push({ name, fn });
}

/* 1. Ficha nova (sem imagem) sobrevive ao normalize do extras. */
test('ficha de foto sem imagem é preservada e o órfão é descartado', () => {
  const { ctx } = loadExtras({
    photos: () => [
      { id: 'p1', callId: 'call1', at: '2026-12-01T10:00:00.000Z', size: 1234 },
      { id: 'p2', callId: 'callApagado', at: '2026-12-01T10:00:00.000Z', size: 99 }
    ]
  });
  const ids = Array.from(ctx.DB.settings.photos.map(p => p.id));
  assert.deepStrictEqual(ids, ['p1']);
  assert.strictEqual(ctx.DB.settings.photos[0].size, 1234);
  assert.strictEqual(ctx.DB.settings.photos[0].data, undefined, 'a imagem não pode voltar para o banco');
});

/* 2. Foto antiga (com data:) é migrada para o IndexedDB e sai do banco. */
test('foto antiga migra para o IndexedDB e o banco fica só com a ficha', async () => {
  const legacy = 'data:image/jpeg;base64,AAAA';
  const { ctx, idb } = loadExtras({
    photos: () => [{ id: 'p1', callId: 'call1', at: '2026-12-01T10:00:00.000Z', data: legacy }]
  });
  await wait(120);
  const photo = ctx.DB.settings.photos[0];
  assert.strictEqual(photo.data, undefined, 'imagem removida do banco');
  assert.strictEqual(photo.size, legacy.length, 'tamanho vira metadado');
  assert.strictEqual(idb.stores.photos.get('p1').data, legacy, 'imagem guardada no IndexedDB');
  assert.strictEqual(ctx.xPhotoSrc(photo), legacy, 'a tela lê a imagem da memória');
});

/* 3. Sem IndexedDB, nada é perdido: a foto continua no banco. */
test('sem IndexedDB a foto antiga continua no banco, sem perder nada', async () => {
  const legacy = 'data:image/jpeg;base64,BBBB';
  const { ctx } = loadExtras({
    noIdb: true,
    photos: () => [{ id: 'p1', callId: 'call1', at: '2026-12-01T10:00:00.000Z', data: legacy }]
  });
  await wait(120);
  const photo = ctx.DB.settings.photos[0];
  assert.strictEqual(photo.data, legacy, 'modo antigo preservado');
  assert.strictEqual(ctx.xPhotoSrc(photo), legacy);
});

/* 4. Excluir apaga o banco e o arquivo. */
test('excluir foto apaga a ficha e o arquivo', async () => {
  const legacy = 'data:image/jpeg;base64,CCCC';
  const { ctx, idb } = loadExtras({
    photos: () => [{ id: 'p1', callId: 'call1', at: '2026-12-01T10:00:00.000Z', data: legacy }]
  });
  await wait(120);
  assert.strictEqual(ctx.DB.settings.photos.length, 1);
  await ctx.xRemovePhoto('p1');
  assert.strictEqual(ctx.DB.settings.photos.length, 0, 'ficha removida');
  assert.strictEqual(idb.stores.photos.has('p1'), false, 'imagem removida do IndexedDB');
});

/* 5. O banco salvo não carrega mais base64 de imagem. */
test('o JSON do banco não tem mais imagem embutida', async () => {
  const legacy = 'data:image/jpeg;base64,' + 'A'.repeat(5000);
  const { ctx } = loadExtras({
    photos: () => [{ id: 'p1', callId: 'call1', at: '2026-12-01T10:00:00.000Z', data: legacy }]
  });
  await wait(120);
  const json = JSON.stringify(ctx.DB);
  assert.strictEqual(json.indexOf('data:image'), -1, 'nenhuma imagem no JSON do banco');
  assert.ok(json.length < 1000, 'banco continua pequeno com fotos guardadas');
});

(async () => {
  for (const t of tests) {
    try {
      await t.fn();
      passed += 1;
      console.log('ok - ' + t.name);
    } catch (e) {
      console.error('FALHOU - ' + t.name);
      console.error(e && e.stack ? e.stack : e);
      process.exit(1);
    }
  }
  console.log('\n' + passed + ' testes passaram.');
})();
