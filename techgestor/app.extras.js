/* ============================================================
   Extras do TechGestor — despesas, agenda e fotos do chamado
   ------------------------------------------------------------
   Carregado depois de app.acoes.js (último script do index.html).

   Por que em um arquivo separado: as três funções são novas e não
   precisam mexer nas telas existentes. O arquivo:
     - acrescenta os dados em DB.settings (expenses, agenda, photos),
       que o normalize() e o backup já preservam;
     - registra as telas novas (xAgenda, xDespesas, xFoto…) envolvendo
       view();
     - injeta um cartão em Início, no chamado e em Relatórios, usando
       um marcador do HTML que já existe. Se o marcador sumir, a tela
       original é devolvida intacta;
     - trata os cliques cujas ações começam com "x-" (nomes que o app
       principal não usa), sem interferir em nenhuma ação dele.

   Fotos (v2.5.0): a imagem NÃO fica mais dentro do JSON do banco. O
   banco guarda só a ficha da foto (id, chamado, data e tamanho) e o
   arquivo vive no IndexedDB, carregado para a memória ao abrir o app.
   Antes as fotos em base64 ocupavam quase toda a cota de 5 MB do
   localStorage e cada gravação reescrevia o JSON inteiro.
   ============================================================ */

/* ---------------------- ícones só usados aqui ---------------------- */
ICONS.calendar = '<rect x="3.5" y="5" width="17" height="15.5" rx="2.6"/><path d="M3.5 9.8h17"/><path d="M8.2 3.4v3.3"/><path d="M15.8 3.4v3.3"/>';
ICONS.camera = '<path d="M4.2 8.4h3l1.6-2.4h6.4l1.6 2.4h3.2a1.7 1.7 0 0 1 1.7 1.7v7A1.7 1.7 0 0 1 20 18.8H4a1.7 1.7 0 0 1-1.7-1.7v-7A1.7 1.7 0 0 1 4.2 8.4Z"/><circle cx="12" cy="13.4" r="3.2"/>';

/* ---------------------- estilos das fotos ---------------------- */
(function extrasStyle() {
  if (document.getElementById('extras-style')) return;
  const st = document.createElement('style');
  st.id = 'extras-style';
  st.textContent = [
    '.xg{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin-top:8px}',
    '.xg-cell{position:relative;aspect-ratio:1;border-radius:12px;overflow:hidden;background:var(--surface-2);border:1px solid var(--border)}',
    '.xg-cell img{width:100%;height:100%;object-fit:cover;display:block;cursor:pointer}',
    '.xg-del{position:absolute;top:4px;right:4px;width:26px;height:26px;border-radius:999px;border:0;background:rgba(15,23,42,.62);color:#fff;display:grid;place-items:center;padding:0;cursor:pointer}',
    '.xg-del .ico{width:14px;height:14px}',
    '.xg-full{width:100%;border-radius:16px;display:block;background:var(--surface-2)}',
    '.xwhen{font-size:13px;flex:0 0 46px;color:var(--muted);font-variant-numeric:tabular-nums}'
  ].join('');
  document.head.appendChild(st);
})();

/* ---------------------- dados ---------------------- */
function extrasInit() {
  if (!Array.isArray(DB.settings.expenses)) DB.settings.expenses = [];
  if (!Array.isArray(DB.settings.agenda)) DB.settings.agenda = [];
  if (!Array.isArray(DB.settings.photos)) DB.settings.photos = [];

  DB.settings.expenses = DB.settings.expenses.filter(e => e && typeof e === 'object').map(e => ({
    id: str(e.id) || uid('xp'),
    date: str(e.date) || todayISO(),
    cat: str(e.cat) || 'Outros',
    name: str(e.name),
    amount: round2(num(e.amount)),
    note: str(e.note)
  }));

  DB.settings.agenda = DB.settings.agenda.filter(a => a && typeof a === 'object').map(a => ({
    id: str(a.id) || uid('xa'),
    date: str(a.date) || todayISO(),
    time: str(a.time),
    title: str(a.title),
    clientId: str(a.clientId),
    note: str(a.note),
    done: !!a.done
  }));

  /* Foto de chamado excluído não serve para nada: sai da base.
     Aceita a ficha nova (sem imagem) e a antiga (com a imagem embutida). */
  const callIds = {};
  DB.calls.forEach(c => { callIds[c.id] = true; });
  DB.settings.photos = DB.settings.photos
    .filter(p => p && typeof p === 'object' && callIds[p.callId]
      && (typeof p.data === 'string' || (p.id && Number(p.size) > 0)))
    .map(p => {
      const meta = {
        id: str(p.id) || uid('xp'),
        callId: str(p.callId),
        at: str(p.at),
        size: Math.max(0, Math.round(num(p.size)))
      };
      /* Versão anterior: a imagem vinha dentro do próprio banco. */
      if (typeof p.data === 'string' && p.data.indexOf('data:image/') === 0) {
        meta.data = p.data;
        meta.size = p.data.length;
      }
      return meta;
    });
}

const X_EXPENSE_CATS = ['Combustível', 'Peças e insumos', 'Ferramentas', 'Internet e telefone',
  'Software e assinaturas', 'Marketing', 'Impostos e taxas', 'Alimentação', 'Outros'];

const X_PHOTO_MAX = 6;              // fotos por chamado
const X_PHOTO_CHARS = 220000;       // ~165 KB por foto depois de comprimir
const X_PHOTO_TOTAL = 2400000;      // teto de todas as fotos juntas (~1,8 MB)
const X_PHOTO_BLANK = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';

function xMonthOf(iso) { return String(iso || '').slice(0, 7); }
/* Lucro negativo aparece como "− R$ 120,00", que se lê melhor que "R$ -120,00". */
function xMoneySigned(v) {
  const n = round2(v);
  return n < 0 ? '− ' + money(Math.abs(n)) : money(n);
}
function xExpenses(mk) {
  return DB.settings.expenses
    .filter(e => xMonthOf(e.date) === mk)
    .sort((a, b) => String(b.date).localeCompare(String(a.date)));
}
function xExpensesTotal(mk) { return round2(sum(xExpenses(mk), e => num(e.amount))); }

function xAgendaSort(a, b) {
  return (a.date + ' ' + (a.time || '99:99')).localeCompare(b.date + ' ' + (b.time || '99:99'));
}
function xClientName(id) {
  const c = id ? DB.clients.find(x => x.id === id) : null;
  return c ? c.name : '';
}
function xWeekday(iso) {
  const d = new Date(iso + 'T12:00:00');
  return ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'][d.getDay()] || '';
}
function xDayLabel(iso) {
  const today = todayISO();
  if (iso === today) return 'Hoje';
  if (iso === addDaysISO(today, 1)) return 'Amanhã';
  if (iso === addDaysISO(today, -1)) return 'Ontem';
  return fmtDate(iso) + ' · ' + xWeekday(iso);
}
function xAgendaAll() {
  return DB.settings.agenda.slice().sort(xAgendaSort);
}
function xAgendaOn(iso) {
  return DB.settings.agenda.filter(a => a.date === iso).sort(xAgendaSort);
}
function xAgendaNext() {
  const today = todayISO();
  return xAgendaAll().filter(a => !a.done && a.date > today)[0] || null;
}

/* ---------------------- fotos: armazenamento ---------------------- */
/* A imagem sai do JSON do banco e vai para o IndexedDB. `X_PHOTO_DATA`
   é a cópia em memória usada para desenhar as telas (o banco não a tem). */
const X_PHOTO_DATA = {};
const X_PHOTO_DB = 'techgestor-fotos';
const X_PHOTO_STORE = 'photos';
let xPhotoHandle = null;
let xPhotoOpening = null;
/* 'idb' = arquivos no IndexedDB; 'banco' = modo antigo (imagem no JSON),
   usado só quando o aparelho não oferece IndexedDB. */
let xPhotoMode = 'idb';

function xPhotosAvailable() {
  try {
    return !!(window.indexedDB && window.indexedDB.open);
  } catch (e) {
    return false;
  }
}

function xPhotosOpen() {
  if (xPhotoHandle) return Promise.resolve(xPhotoHandle);
  if (xPhotoOpening) return xPhotoOpening;
  xPhotoOpening = new Promise((resolve, reject) => {
    if (!xPhotosAvailable()) { reject(new Error('sem-indexeddb')); return; }
    let req;
    try {
      req = window.indexedDB.open(X_PHOTO_DB, 1);
    } catch (e) {
      reject(e);
      return;
    }
    req.onupgradeneeded = () => {
      const db = req.result;
      if (db && !db.objectStoreNames.contains(X_PHOTO_STORE)) {
        db.createObjectStore(X_PHOTO_STORE, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => {
      xPhotoHandle = req.result;
      resolve(xPhotoHandle);
    };
    req.onerror = () => reject(req.error || new Error('indexeddb'));
    req.onblocked = () => reject(new Error('indexeddb-bloqueado'));
  });
  xPhotoOpening.catch(() => { xPhotoOpening = null; });
  return xPhotoOpening;
}

function xPhotoTx(mode, run) {
  return xPhotosOpen().then(db => new Promise((resolve, reject) => {
    let tx;
    try {
      tx = db.transaction(X_PHOTO_STORE, mode);
    } catch (e) {
      reject(e);
      return;
    }
    const store = tx.objectStore(X_PHOTO_STORE);
    let out = null;
    try {
      out = run(store);
    } catch (e) {
      reject(e);
      return;
    }
    tx.oncomplete = () => resolve(out && out.result !== undefined ? out.result : true);
    tx.onerror = () => reject(tx.error || new Error('indexeddb'));
    tx.onabort = () => reject(tx.error || new Error('indexeddb'));
  }));
}

function xPhotoSave(id, data) {
  return xPhotoTx('readwrite', store => store.put({ id: id, data: data }));
}
function xPhotoForget(id) {
  return xPhotoTx('readwrite', store => store.delete(id));
}
function xPhotoLoadAll() {
  return xPhotoTx('readonly', store => {
    const req = store.getAll();
    req.onsuccess = () => {
      (req.result || []).forEach(row => {
        if (row && row.id && typeof row.data === 'string') X_PHOTO_DATA[row.id] = row.data;
      });
    };
    return { get result() { return true; } };
  });
}

/* Leva as fotos antigas (embutidas no JSON) para o IndexedDB e tira a
   imagem do banco. Se o IndexedDB não existir, nada é perdido: as fotos
   continuam no banco, como antes. */
function xPhotosMigrate() {
  const legacy = DB.settings.photos.filter(p => typeof p.data === 'string' && p.data);
  if (!legacy.length) return Promise.resolve(false);
  return Promise.all(legacy.map(p => xPhotoSave(p.id, p.data).catch(() => false)))
    .then(() => {
      let moved = 0;
      DB.settings.photos.forEach(p => {
        if (typeof p.data === 'string' && p.data) {
          if (X_PHOTO_DATA[p.id] || xPhotoMode === 'idb') {
            X_PHOTO_DATA[p.id] = p.data;
            p.size = p.data.length;
            delete p.data;
            moved += 1;
          }
        }
      });
      if (moved) persist();
      return moved > 0;
    });
}

/* Abre o armazenamento e deixa a memória pronta antes de desenhar. */
function xPhotosBoot() {
  return xPhotosOpen()
    .then(() => xPhotoMode = 'idb')
    .catch(() => { xPhotoMode = 'banco'; })
    .then(() => (xPhotoMode === 'idb' ? xPhotoLoadAll().catch(() => false) : false))
    .then(() => (xPhotoMode === 'idb' ? xPhotosMigrate().catch(() => false) : false))
    .then(() => true)
    .catch(() => true);
}

/* Imagem da foto: memória, ou o banco no modo antigo. */
function xPhotoSrc(p) {
  if (!p) return X_PHOTO_BLANK;
  return X_PHOTO_DATA[p.id] || (typeof p.data === 'string' ? p.data : '') || X_PHOTO_BLANK;
}

function xPhotosOf(callId) {
  return DB.settings.photos.filter(p => p.callId === callId);
}
function xPhotosChars() {
  return DB.settings.photos.reduce((n, p) => n + (p.size || (typeof p.data === 'string' ? p.data.length : 0)), 0);
}

/* Comprime a foto no próprio aparelho: nada sai daqui. */
function xCompress(file, cb) {
  const url = URL.createObjectURL(file);
  const img = new Image();
  img.onload = function () {
    try {
      const max = 1280;
      const scale = Math.min(1, max / Math.max(img.width || 1, img.height || 1));
      const w = Math.max(1, Math.round((img.width || max) * scale));
      const h = Math.max(1, Math.round((img.height || max) * scale));
      const cv = document.createElement('canvas');
      cv.width = w;
      cv.height = h;
      const ctx = cv.getContext('2d');
      if (!ctx) { URL.revokeObjectURL(url); cb(null); return; }
      ctx.drawImage(img, 0, 0, w, h);
      URL.revokeObjectURL(url);
      let q = 0.72;
      let data = cv.toDataURL('image/jpeg', q);
      while (data.length > X_PHOTO_CHARS && q > 0.36) {
        q = Math.round((q - 0.12) * 100) / 100;
        data = cv.toDataURL('image/jpeg', q);
      }
      cb(data.length > X_PHOTO_CHARS ? null : data);
    } catch (e) {
      URL.revokeObjectURL(url);
      cb(null);
    }
  };
  img.onerror = function () { URL.revokeObjectURL(url); cb(null); };
  img.src = url;
}

function xAddPhotos(callId, files) {
  const list = xPhotosOf(callId);
  const room = X_PHOTO_MAX - list.length;
  if (room <= 0) { toast('Este chamado já tem ' + X_PHOTO_MAX + ' fotos.'); return; }
  const queue = files.slice(0, room);
  let pending = queue.length;
  let saved = 0;
  let skipped = 0;

  const finish = () => {
    pending -= 1;
    if (pending > 0) return;
    if (saved) persist();
    render();
    if (saved && !skipped) toast(saved === 1 ? 'Foto salva.' : saved + ' fotos salvas.');
    else if (saved && skipped) toast(saved + ' foto(s) salva(s); ' + skipped + ' não coube(ram) no espaço livre.');
    else toast('Não foi possível guardar a foto. O espaço do aparelho pode estar cheio.');
  };

  queue.forEach(file => {
    xCompress(file, data => {
      if (!data) { skipped += 1; finish(); return; }
      if (xPhotosChars() + data.length > X_PHOTO_TOTAL) { skipped += 1; finish(); return; }
      const id = uid('xp');
      const meta = { id: id, callId: callId, at: new Date().toISOString(), size: data.length };
      const keepInBank = () => {
        meta.data = data;
      };
      const commit = () => {
        X_PHOTO_DATA[id] = data;
        DB.settings.photos.push(meta);
        saved += 1;
        finish();
      };
      if (xPhotoMode === 'idb') {
        xPhotoSave(id, data).then(commit).catch(() => {
          /* Sem IndexedDB: guarda no banco, como a versão anterior fazia. */
          xPhotoMode = 'banco';
          keepInBank();
          commit();
        });
      } else {
        keepInBank();
        commit();
      }
    });
  });
}

function xRemovePhoto(id) {
  const p = DB.settings.photos.find(x => x.id === id);
  if (!p) return Promise.resolve(false);
  const done = () => {
    delete X_PHOTO_DATA[id];
    DB.settings.photos = DB.settings.photos.filter(x => x.id !== id);
    persist();
    return true;
  };
  if (xPhotoMode === 'idb') return xPhotoForget(id).then(done).catch(done);
  return Promise.resolve(done());
}

/* ---------------------- telas: agenda ---------------------- */
function xAgendaRow(a) {
  const who = xClientName(a.clientId);
  const title = a.title || who || 'Compromisso';
  return `<div class="entry">
      <strong class="xwhen">${esc(a.time || '—')}</strong>
      <div class="entry-main">
        <strong>${esc(title)}${a.done ? ' <span class="badge ok">feito</span>' : ''}</strong>
        <span>${esc(xDayLabel(a.date))}${who && a.title ? ' · ' + esc(who) : ''}${a.note ? ' · ' + esc(a.note) : ''}</span>
      </div>
      <button class="iconbtn sm" data-act="x-agenda-done" data-id="${a.id}" aria-label="${a.done ? 'Marcar como pendente' : 'Marcar como feito'}">${ico(a.done ? 'back' : 'check')}</button>
      <button class="iconbtn sm" data-act="x-agenda-edit" data-id="${a.id}" aria-label="Editar">${ico('edit')}</button>
      <button class="iconbtn sm" data-act="x-agenda-del" data-id="${a.id}" aria-label="Excluir">${ico('trash')}</button>
    </div>`;
}

function xAgendaView() {
  const today = todayISO();
  const from = addDaysISO(today, -14);
  const to = addDaysISO(today, 120);
  const list = DB.settings.agenda
    .filter(a => a.date >= from && a.date <= to)
    .sort(xAgendaSort);
  const ahead = DB.settings.agenda.filter(a => !a.done && a.date >= today).length;

  const groups = [];
  list.forEach(a => {
    const last = groups[groups.length - 1];
    if (last && last.date === a.date) last.items.push(a);
    else groups.push({ date: a.date, items: [a] });
  });

  const content = `
    <button class="btn btn-primary btn-lg" data-act="x-agenda-add">${ico('calendar')} Novo compromisso</button>
    ${groups.length ? groups.map(g => `
      <div class="section-title"><h2>${esc(xDayLabel(g.date))}</h2><span class="badge">${g.items.length}</span></div>
      <div class="list">${g.items.map(xAgendaRow).join('')}</div>`).join('')
      : emptyBox('Agenda livre', 'Marque visitas, entregas e retiradas para não perder o horário.')}
    <p class="hint center">Os compromissos ficam neste aparelho e entram no backup, como o resto dos dados.</p>`;

  return shell({
    title: 'Agenda',
    subtitle: ahead ? ahead + ' pela frente' : 'Compromissos e visitas',
    back: true,
    actions: themeBtn() + confBtn()
  }, content);
}

function xAgendaFormView(id) {
  const a = id ? DB.settings.agenda.find(x => x.id === id) : null;
  const content = `
    <div class="card">
      <label class="field"><span>Dia</span>
        <input class="input" type="date" id="xa-date" value="${esc(a ? a.date : todayISO())}">
      </label>
      <label class="field"><span>Hora</span>
        <input class="input" type="time" id="xa-time" value="${esc(a && a.time ? a.time : '09:00')}">
      </label>
      <label class="field"><span>Cliente (opcional)</span>
        <select class="input" id="xa-client">${clientOptions(a ? a.clientId : '', true)}</select>
      </label>
      <label class="field"><span>Assunto</span>
        <input class="input" id="xa-title" value="${esc(a ? a.title : '')}" placeholder="Trocar tela, retirar notebook, visita técnica…">
      </label>
      <label class="field"><span>Observação (opcional)</span>
        <input class="input" id="xa-note" value="${esc(a ? a.note : '')}" placeholder="Endereço, combinado, o que levar">
      </label>
      <button class="btn btn-primary btn-lg" style="margin-top:12px" data-act="x-agenda-save" data-id="${a ? a.id : ''}">${ico('check')} Salvar compromisso</button>
    </div>
    <p class="hint center">O compromisso aparece na Agenda e no Início do dia marcado.</p>`;

  return shell({ title: a ? 'Editar compromisso' : 'Novo compromisso', back: true }, content);
}

/* ---------------------- telas: despesas ---------------------- */
function xDespesaRow(e) {
  return `<div class="entry">
      <div class="avatar" style="width:34px;height:34px;border-radius:10px">${ico('wallet')}</div>
      <div class="entry-main">
        <strong>${esc(e.name || e.cat)}</strong>
        <span>${esc(e.cat)} · ${fmtDate(e.date)}${e.note ? ' · ' + esc(e.note) : ''}</span>
      </div>
      <div class="entry-end"><strong>− ${money(e.amount)}</strong></div>
      <button class="iconbtn sm" data-act="x-despesa-edit" data-id="${e.id}" aria-label="Editar despesa">${ico('edit')}</button>
      <button class="iconbtn sm" data-act="x-despesa-del" data-id="${e.id}" aria-label="Excluir despesa">${ico('trash')}</button>
    </div>`;
}

function xDespesasView() {
  const mk = S.month;
  const list = xExpenses(mk);
  const total = round2(sum(list, e => num(e.amount)));
  const fin = monthFinance(mk);
  const lucro = round2(fin.received - total);

  const content = `
    ${monthBar()}
    <section class="hero">
      <span class="hero-kicker">${ico('wallet')} Despesas de ${esc(monthShort(mk))}</span>
      <strong class="hero-value">${money(total)}</strong>
      <div class="hero-foot">
        <span>recebido ${money(fin.received)}</span>
        <span>lucro ${xMoneySigned(lucro)}</span>
      </div>
    </section>
    <button class="btn btn-primary btn-lg" data-act="x-despesa-add">${ico('plus')} Nova despesa</button>
    ${list.length ? `<div class="list">${list.map(xDespesaRow).join('')}</div>`
      : emptyBox('Sem despesas em ' + monthLabel(mk), 'Cadastre combustível, ferramentas, internet e outras saídas do mês.')}
    <p class="hint center">Lucro = recebido no mês − despesas cadastradas aqui. As despesas não entram no comprovante do cliente.</p>`;

  return shell({
    title: 'Despesas',
    subtitle: 'Saídas do mês e lucro',
    back: true,
    actions: themeBtn() + confBtn()
  }, content);
}

function xDespesaFormView(id) {
  const e = id ? DB.settings.expenses.find(x => x.id === id) : null;
  const cat = e ? e.cat : X_EXPENSE_CATS[0];
  const value = e && e.amount ? String(e.amount).replace('.', ',') : '';
  const content = `
    <div class="card">
      <label class="field"><span>Descrição</span>
        <input class="input" id="xd-name" value="${esc(e ? e.name : '')}" placeholder="Gasolina, almoço, licença do programa…">
      </label>
      <label class="field"><span>Valor (R$)</span>
        <input class="input" id="xd-amount" inputmode="decimal" value="${esc(value)}" placeholder="0,00">
      </label>
      <label class="field"><span>Categoria</span>
        <select class="input" id="xd-cat">${X_EXPENSE_CATS.map(c => `<option value="${esc(c)}"${c === cat ? ' selected' : ''}>${esc(c)}</option>`).join('')}</select>
      </label>
      <label class="field"><span>Dia</span>
        <input class="input" type="date" id="xd-date" value="${esc(e ? e.date : todayISO())}">
      </label>
      <label class="field"><span>Observação (opcional)</span>
        <input class="input" id="xd-note" value="${esc(e ? e.note : '')}" placeholder="Posto, cliente, motivo…">
      </label>
      <button class="btn btn-primary btn-lg" style="margin-top:12px" data-act="x-despesa-save" data-id="${e ? e.id : ''}">${ico('check')} Salvar despesa</button>
    </div>`;

  return shell({ title: e ? 'Editar despesa' : 'Nova despesa', back: true }, content);
}

/* ---------------------- telas: foto do chamado ---------------------- */
function xFotoView(id) {
  const p = DB.settings.photos.find(x => x.id === id);
  if (!p) return shell({ title: 'Foto', back: true }, emptyBox('Foto não encontrada', ''));
  const call = DB.calls.find(c => c.id === p.callId);
  const content = `
    <img class="xg-full" src="${xPhotoSrc(p)}" alt="Foto do chamado ${esc(call ? call.number || '' : '')}">
    <p class="hint center">${fmtDateTime(p.at)} · guardada só neste aparelho</p>
    <div class="stack">
      <button class="btn btn-ghost" data-act="x-photo-del" data-id="${p.id}">${ico('trash')} Excluir foto</button>
      ${call ? `<button class="btn btn-ghost" data-act="open-call" data-id="${call.id}">${ico('parts')} Voltar ao chamado</button>` : ''}
    </div>`;
  return shell({ title: 'Foto', subtitle: call ? 'Chamado ' + (call.number || '') : '', back: true }, content);
}

/* ---------------------- blocos acrescentados nas telas ---- */
function xPhotosCard(callId) {
  const list = xPhotosOf(callId);
  return `<div class="card">
      <div class="section-title"><h2>Fotos</h2><span class="badge">${list.length}</span>
        <button class="linkbtn" data-act="x-photo-add" data-id="${callId}">+ adicionar</button>
      </div>
      ${list.length ? `<div class="xg">${list.map(p => `
        <div class="xg-cell">
          <img src="${xPhotoSrc(p)}" alt="Foto do chamado" data-act="x-photo-open" data-id="${p.id}">
          <button class="xg-del" data-act="x-photo-del" data-id="${p.id}" aria-label="Excluir foto">${ico('delete')}</button>
        </div>`).join('')}</div>`
        : `<p class="hint" style="margin-top:6px">Fotografe o equipamento, a etiqueta de série ou o defeito. Ficam só neste aparelho.</p>`}
      <button class="btn btn-soft btn-sm" style="margin-top:10px" data-act="x-photo-add" data-id="${callId}">${ico('camera')} Adicionar foto</button>
      <input type="file" id="xphoto-${callId}" data-call="${callId}" accept="image/*" multiple hidden>
      ${list.length >= X_PHOTO_MAX ? '<p class="hint">Limite de ' + X_PHOTO_MAX + ' fotos por chamado.</p>' : ''}
      ${list.length ? '<p class="hint">As imagens não entram no backup .json: para guardá-las fora do aparelho, use o compartilhamento da foto.</p>' : ''}
    </div>`;
}

function xInicioCard() {
  const today = todayISO();
  const items = xAgendaOn(today);
  const next = xAgendaNext();
  const chamadas = items.length ? items.map(a => `
      <div class="entry">
        <strong class="xwhen">${esc(a.time || '—')}</strong>
        <div class="entry-main">
          <strong>${esc(a.title || xClientName(a.clientId) || 'Compromisso')}</strong>
          <span>${a.done ? 'concluído' : 'hoje'}${a.title && xClientName(a.clientId) ? ' · ' + esc(xClientName(a.clientId)) : ''}</span>
        </div>
      </div>`).join('') : '';

  return `<div class="card">
      <div class="section-title"><h2>Agenda de hoje</h2><button class="linkbtn" data-act="x-agenda">Ver agenda</button></div>
      ${chamadas ? `<div class="list" style="margin-top:6px">${chamadas}</div>`
        : `<p class="hint" style="margin-top:6px">${next ? 'Nenhum compromisso hoje. Próximo: ' + esc(xDayLabel(next.date)) + (next.time ? ' às ' + esc(next.time) : '') + ' · ' + esc(next.title || xClientName(next.clientId) || 'compromisso') : 'Nenhum compromisso marcado.'}</p>`}
      <div class="btnrow" style="margin-top:10px">
        <button class="btn btn-soft btn-sm" data-act="x-agenda-add">${ico('calendar')} Agendar</button>
        <button class="btn btn-ghost btn-sm" data-act="x-despesas">${ico('wallet')} Despesas</button>
      </div>
    </div>`;
}

function xReportsCard(mk) {
  const total = xExpensesTotal(mk);
  const fin = monthFinance(mk);
  const lucro = round2(fin.received - total);
  return `<div class="card">
      <div class="section-title"><h2>Despesas do mês</h2><button class="linkbtn" data-act="x-despesas">Gerenciar</button></div>
      <div class="kv"><span>Despesas cadastradas</span><strong>− ${money(total)}</strong></div>
      <div class="kv"><span>Recebido no mês</span><strong>${money(fin.received)}</strong></div>
      <div class="kv"><span>Lucro (recebido − despesas)</span><strong>${xMoneySigned(lucro)}</strong></div>
      <p class="hint">As despesas são as que você cadastrou em Despesas; elas não entram no comprovante do cliente.</p>
    </div>`;
}

/* Insere um bloco antes de um marcador; devolve null quando não acha. */
function xBefore(html, marker, block) {
  const i = html.indexOf(marker);
  return i < 0 ? null : html.slice(0, i) + block + html.slice(i);
}
/* Insere antes do <div class="card"> que contém o marcador. */
function xBeforeCard(html, marker, block) {
  const i = html.indexOf(marker);
  if (i < 0) return null;
  const j = html.lastIndexOf('<div class="card">', i);
  return j < 0 ? null : html.slice(0, j) + block + html.slice(j);
}

/* ---------------------- telas novas entram no view() ---------------------- */
const xPreviousView = view;
view = function (sc) {
  const html = xPreviousView(sc);
  try {
    if (sc.name === 'xAgenda') return xAgendaView();
    if (sc.name === 'xAgendaForm') return xAgendaFormView(sc.id);
    if (sc.name === 'xDespesas') return xDespesasView();
    if (sc.name === 'xDespesaForm') return xDespesaFormView(sc.id);
    if (sc.name === 'xFoto') return xFotoView(sc.id);

    if (sc.name === 'inicio') {
      const block = xInicioCard();
      return xBefore(html, '<div class="section-title"><h2>Atalhos</h2></div>', block)
        || xBefore(html, '<div class="section-title"><h2>Clientes do mês</h2>', block)
        || html;
    }
    if (sc.name === 'chamado') {
      const block = xPhotosCard(sc.id);
      return xBeforeCard(html, '<h2>Histórico</h2>', block) || html;
    }
    if (sc.name === 'relatorios') {
      const block = xReportsCard(S.month);
      return xBefore(html, 'data-act="export-csv"', block) || html;
    }
  } catch (e) {
    if (window.console) console.error('extras:', e);
  }
  return html;
};

/* ---------------------- cliques ---------------------- */
document.addEventListener('click', ev => {
  const btn = ev.target.closest('[data-act]');
  if (!btn) return;
  const act = btn.dataset.act || '';
  if (act.slice(0, 2) !== 'x-') return;
  const id = btn.dataset.id || '';

  switch (act) {
    /* ---- agenda ---- */
    case 'x-agenda':
      push({ name: 'xAgenda' });
      break;
    case 'x-agenda-add':
      push({ name: 'xAgendaForm', id: '' });
      break;
    case 'x-agenda-edit':
      push({ name: 'xAgendaForm', id: id });
      break;
    case 'x-agenda-save': {
      const date = (document.getElementById('xa-date') || {}).value || '';
      const time = (document.getElementById('xa-time') || {}).value || '';
      const clientId = (document.getElementById('xa-client') || {}).value || '';
      const title = ((document.getElementById('xa-title') || {}).value || '').trim();
      const note = ((document.getElementById('xa-note') || {}).value || '').trim();
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) { toast('Informe o dia do compromisso.'); break; }
      if (!title && !clientId) { toast('Escreva o assunto ou escolha um cliente.'); break; }
      const item = { id: id || uid('xa'), date: date, time: time, title: title, clientId: clientId, note: note, done: false };
      const current = id ? DB.settings.agenda.find(a => a.id === id) : null;
      if (current) Object.assign(current, item, { done: current.done });
      else DB.settings.agenda.push(item);
      persist();
      if (S.stack.length > 1) S.stack.pop(); else go('inicio');
      render();
      toast(id ? 'Compromisso atualizado.' : 'Compromisso marcado.');
      break;
    }
    case 'x-agenda-done': {
      const a = DB.settings.agenda.find(x => x.id === id);
      if (!a) break;
      a.done = !a.done;
      persist();
      render();
      break;
    }
    case 'x-agenda-del': {
      const a = DB.settings.agenda.find(x => x.id === id);
      if (!a) break;
      if (!confirm('Excluir o compromisso "' + (a.title || xClientName(a.clientId) || 'sem título') + '"?')) break;
      DB.settings.agenda = DB.settings.agenda.filter(x => x.id !== id);
      persist();
      if (currentScreen().name === 'xAgendaForm') S.stack.pop();
      render();
      toast('Compromisso excluído.');
      break;
    }

    /* ---- despesas ---- */
    case 'x-despesas':
      push({ name: 'xDespesas' });
      break;
    case 'x-despesa-add':
      push({ name: 'xDespesaForm', id: '' });
      break;
    case 'x-despesa-edit':
      push({ name: 'xDespesaForm', id: id });
      break;
    case 'x-despesa-save': {
      const name = ((document.getElementById('xd-name') || {}).value || '').trim();
      const amount = num((document.getElementById('xd-amount') || {}).value || '');
      const cat = (document.getElementById('xd-cat') || {}).value || 'Outros';
      const date = (document.getElementById('xd-date') || {}).value || todayISO();
      const note = ((document.getElementById('xd-note') || {}).value || '').trim();
      if (!name) { toast('Escreva a descrição da despesa.'); break; }
      if (amount <= 0) { toast('Informe um valor maior que zero.'); break; }
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) { toast('Informe o dia da despesa.'); break; }
      if (id) {
        const e = DB.settings.expenses.find(x => x.id === id);
        if (e) Object.assign(e, { name: name, amount: round2(amount), cat: cat, date: date, note: note });
      } else {
        DB.settings.expenses.push({ id: uid('xp'), name: name, amount: round2(amount), cat: cat, date: date, note: note });
      }
      S.month = xMonthOf(date) || S.month;
      persist();
      if (S.stack.length > 1) S.stack.pop(); else go('inicio');
      render();
      toast(id ? 'Despesa atualizada.' : 'Despesa lançada.');
      break;
    }
    case 'x-despesa-del': {
      const e = DB.settings.expenses.find(x => x.id === id);
      if (!e) break;
      if (!confirm('Excluir a despesa "' + (e.name || e.cat) + '" de ' + money(e.amount) + '?')) break;
      DB.settings.expenses = DB.settings.expenses.filter(x => x.id !== id);
      persist();
      if (currentScreen().name === 'xDespesaForm') S.stack.pop();
      render();
      toast('Despesa excluída.');
      break;
    }

    /* ---- fotos ---- */
    case 'x-photo-add': {
      const input = document.getElementById('xphoto-' + id);
      if (input) input.click();
      break;
    }
    case 'x-photo-open':
      push({ name: 'xFoto', id: id });
      break;
    case 'x-photo-del': {
      const p = DB.settings.photos.find(x => x.id === id);
      if (!p) break;
      if (!confirm('Excluir esta foto?')) break;
      xRemovePhoto(id).then(() => {
        if (currentScreen().name === 'xFoto') S.stack.pop();
        render();
        toast('Foto excluída.');
      });
      break;
    }
  }
});

/* A foto escolhida no aparelho é comprimida e guardada no chamado. */
document.addEventListener('change', ev => {
  const el = ev.target;
  if (!el || !el.id || el.id.indexOf('xphoto-') !== 0) return;
  const callId = el.dataset.call || '';
  const files = Array.prototype.slice.call(el.files || []);
  el.value = '';
  if (!callId || !files.length) return;
  xAddPhotos(callId, files);
});

extrasInit();

/* A primeira tela é desenhada antes deste arquivo carregar: redesenha uma vez
   para os cartões novos aparecerem já na abertura. */
if (typeof render === 'function') render();

/* As fotos são carregadas do IndexedDB e a tela é redesenhada quando a
   memória estiver pronta (antes disso só as miniaturas ficam em branco). */
xPhotosBoot().then(() => {
  if (typeof render === 'function') render();
});
