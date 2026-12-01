/* ---------------------- tela: estoque ---------------------- */
function itemRow(it) {
  const low = it.qty <= it.minQty;
  return `<button class="li" data-act="open-item" data-id="${it.id}">
      <div class="avatar ${low ? 'warn' : ''}">${ico('box')}</div>
      <div class="li-main">
        <strong>${esc(it.name)}</strong>
        <span>${esc(it.category)} · ${money(it.salePrice)}</span>
      </div>
      <div class="li-end">
        <strong>${it.qty} un</strong>
        ${low ? '<span class="badge danger">Baixo</span>' : `<span class="li-sub">mín. ${it.minQty}</span>`}
      </div>
    </button>`;
}

function stockView() {
  const showArch = !!S.q.archivedItems;
  S.listRender = () => {
    const q = (S.q.estoque || '').toLowerCase();
    const list = DB.items
      .filter(it => showArch ? it.archived : !it.archived)
      .filter(it => !q || [it.name, it.category].join(' ').toLowerCase().includes(q))
      .sort((a, b) => (a.qty <= a.minQty ? -1 : 0) - (b.qty <= b.minQty ? -1 : 0) || a.name.localeCompare(b.name));
    if (!list.length) return emptyBox(showArch ? 'Nenhum item arquivado' : 'Nenhum item encontrado', 'Toque no botão + para cadastrar uma peça ou componente.');
    return list.map(itemRow).join('');
  };
  const active = DB.items.filter(i => !i.archived);
  const low = active.filter(i => i.qty <= i.minQty).length;
  const stockValue = sum(active, i => i.qty * i.costPrice);
  const content = `
    <div class="btnrow" style="margin-bottom:8px">
      <button class="btn btn-sm ${showArch ? 'btn-soft' : 'btn-ghost'}" data-act="archive-items-view">${ico('box')} ${showArch ? 'Voltar aos ativos' : 'Ver arquivados'}</button>
    </div>
    <div class="statgrid">
      <div class="card stat">
        <span class="stat-kicker">${ico('box')} Itens</span>
        <strong>${active.length}</strong>
        <small>${sum(active, i => i.qty)} unidades</small>
      </div>
      <div class="card stat">
        <span class="stat-kicker">${ico('wallet')} Em estoque</span>
        <strong style="font-size:17px">${money(stockValue)}</strong>
        <small>a preço de custo</small>
      </div>
    </div>
    ${low ? `<div class="alert warn">${ico('alert')}<div><strong>${low} item${low === 1 ? '' : 's'} abaixo do mínimo</strong><span>Reponha para não ficar sem peças nos atendimentos.</span></div></div>` : ''}
    <div class="searchbar">
      ${ico('search')}
      <input id="searchInput" data-key="estoque" aria-label="Buscar item do estoque" placeholder="Buscar item ou categoria" value="${esc(S.q.estoque || '')}" autocomplete="off">
    </div>
    <div class="list" id="listHost">${S.listRender()}</div>
    <button class="fab" data-act="new-item" aria-label="Novo item">${ico('plus')}</button>`;
  return shell({ title: showArch ? 'Itens arquivados' : 'Estoque', subtitle: `${showArch ? DB.items.filter(i => i.archived).length + ' arquivado(s)' : active.length + ' itens cadastrados'}`, actions: themeBtn() + confBtn() }, content);
}

function itemView(id) {
  const it = get.item(id);
  if (!it) return shell({ title: 'Item', back: true }, emptyBox('Item não encontrado', ''));
  const low = it.qty <= it.minQty;
  const moves = DB.moves.filter(m => m.itemId === id).sort((a, b) => b.date.localeCompare(a.date) || String(b.id).localeCompare(String(a.id)));
  const content = `
    ${it.archived ? `<div class="alert warn">${ico('alert')}<div><strong>Item arquivado</strong><span>Ele não aparece no estoque nem nas listas de saída, mas todo o histórico continua acessível.</span></div></div>` : ''}
    <div class="card profile">
      <div class="avatar lg ${low ? 'warn' : ''}">${ico('box')}</div>
      <h2>${esc(it.name)}</h2>
      <span class="badge">${esc(it.category)}</span>
    </div>
    ${low ? `<div class="alert danger">${ico('alert')}<div><strong>Estoque abaixo do mínimo</strong><span>Restam ${it.qty} un — o mínimo configurado é ${it.minQty} un.</span></div></div>` : ''}
    <div class="card kpis">
      <div><span>Estoque</span><strong>${it.qty} un</strong></div>
      <div><span>Custo</span><strong>${money(it.costPrice)}</strong></div>
      <div><span>Venda</span><strong>${money(it.salePrice)}</strong></div>
    </div>
    <div class="btnrow">
      <button class="btn btn-primary" data-act="move" data-id="${it.id}" data-type="in">${ico('arrowUp')} Entrada</button>
      <button class="btn btn-soft" data-act="move" data-id="${it.id}" data-type="out">${ico('arrowDown')} Saída</button>
    </div>
    <div class="section-title"><h2>Movimentações</h2><button class="linkbtn" data-act="edit-item" data-id="${it.id}">editar item</button></div>
    <div class="list">
      ${moves.length ? moves.map(m => {
        const cli = m.clientId ? get.client(m.clientId) : null;
        const reversed = DB.moves.some(x => x.reverses === m.id);
        return `<div class="entry">
          <div class="avatar ${m.type === 'out' ? 'warn' : ''}" style="width:34px;height:34px;border-radius:10px">${ico(m.type === 'out' ? 'arrowDown' : 'arrowUp')}</div>
          <div class="entry-main">
            <strong>${m.type === 'out' ? 'Saída' : 'Entrada'} de ${m.qty} un${m.reverses ? ' <span class="badge">estorno</span>' : ''}${reversed ? ' <span class="badge warn">estornada</span>' : ''}</strong>
            <span>${fmtDate(m.date)}${cli ? ' · ' + esc(cli.name) : ''}${m.note ? ' · ' + esc(m.note) : ''}${m.salePrice != null ? ' · ' + money(m.salePrice) + '/un' : ''}</span>
          </div>
          ${m.reverses || reversed ? '' : `<button class="iconbtn sm" data-act="reverse-move" data-id="${m.id}" aria-label="Estornar movimentação">${ico('back')}</button>`}
        </div>`;
      }).join('') : emptyBox('Sem movimentações', 'Registre entradas e saídas deste item.')}
    </div>
    <div class="btnrow" style="margin-top:4px">
      ${it.archived
        ? `<button class="btn btn-primary" data-act="unarchive-item" data-id="${it.id}">${ico('check')} Reativar</button>`
        : `<button class="btn btn-soft" data-act="archive-item" data-id="${it.id}">${ico('box')} Arquivar</button>`}
      <button class="btn btn-danger-ghost" data-act="del-item" data-id="${it.id}">${ico('trash')} Excluir</button>
    </div>
    <p class="hint center">Itens com movimentações devem ser arquivados; a exclusão só vale para item sem histórico.</p>`;
  return shell({
    title: it.name,
    subtitle: `mínimo ${it.minQty} un`,
    back: true,
    actions: `<button class="iconbtn" data-act="edit-item" data-id="${it.id}" aria-label="Editar">${ico('edit')}</button>`
  }, content);
}

function itemFormView(id) {
  const it = id ? get.item(id) : null;
  const qtyBlock = it
    ? `<label class="field"><span>Quantidade em estoque</span><input class="input" value="${it.qty}" readonly></label>
       <p class="hint">A quantidade só muda por entrada/saída, para o histórico ficar correto.</p>`
    : field('Quantidade', 'qty', '', 'type="number" min="0" step="1" inputmode="numeric" required');
  const content = `
    <form class="form" data-form="item" data-id="${it ? it.id : ''}">
      ${field('Nome do item', 'name', it ? it.name : '', 'required placeholder="Ex.: SSD Kingston A400 480GB"')}
      ${field('Categoria', 'category', it ? it.category : '', 'placeholder="Peças, cabos, componentes..." list="cats"')}
      <datalist id="cats">
        <option value="Componentes"></option><option value="Armazenamento"></option><option value="Cabos"></option><option value="Insumos"></option><option value="Periféricos"></option>
      </datalist>
      <div class="formgrid">
        ${qtyBlock}
        ${field('Estoque mínimo', 'minQty', it ? it.minQty : '1', 'type="number" min="0" step="1" inputmode="numeric" required')}
      </div>
      <div class="formgrid">
        ${field('Preço de custo (R$)', 'costPrice', it ? it.costPrice : '', 'type="number" step="0.01" min="0" inputmode="decimal" required')}
        ${field('Preço de venda (R$)', 'salePrice', it ? it.salePrice : '', 'type="number" step="0.01" min="0" inputmode="decimal" required')}
      </div>
      <div class="form-actions">
        <button class="btn btn-primary btn-lg" type="submit">${ico('check')} ${it ? 'Salvar alterações' : 'Cadastrar item'}</button>
      </div>
      ${it ? '<p class="hint center">O preço de venda novo vale para as próximas saídas; as já lançadas guardam o preço da época.</p>' : ''}
    </form>`;
  return shell({ title: it ? 'Editar item' : 'Novo item', back: true }, content);
}

function moveFormView(itemId, type) {
  const it = get.item(itemId);
  if (!it) return shell({ title: 'Movimentação', back: true }, emptyBox('Item não encontrado', ''));
  const isOut = type === 'out';
  const content = `
    <div class="card">
      <div class="kpis">
        <div><span>Item</span><strong style="font-size:14px">${esc(it.name)}</strong></div>
        <div><span>Em estoque</span><strong>${it.qty} un</strong></div>
      </div>
    </div>
    <form class="form" data-form="mov" data-id="${it.id}" data-type="${type}">
      ${field(isOut ? 'Quantidade de saída' : 'Quantidade de entrada', 'qty', '1', 'type="number" min="1" step="1" inputmode="numeric" required')}
      <label class="field"><span>Data</span><input class="input" type="date" name="date" value="${todayISO()}" required></label>
      ${isOut ? `<label class="field"><span>Vincular ao cliente (opcional)</span><select class="input" name="clientId">${clientOptions('', true)}</select></label>
        <p class="hint">A saída vinculada soma o valor de venda da peça na fatura do mês do cliente.</p>` : ''}
      <label class="field"><span>Observação</span><input class="input" name="note" placeholder="Ex.: compra no fornecedor"></label>
      <div class="form-actions">
        <button class="btn ${isOut ? 'btn-soft' : 'btn-primary'} btn-lg" type="submit">${ico(isOut ? 'arrowDown' : 'arrowUp')} Confirmar ${isOut ? 'saída' : 'entrada'}</button>
      </div>
    </form>`;
  return shell({ title: isOut ? 'Registrar saída' : 'Registrar entrada', subtitle: it.name, back: true }, content);
}
