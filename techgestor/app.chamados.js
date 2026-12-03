/* ---------------------- chamados: lista, ficha e orçamento ---------------------- */
function callClient(call) {
  return call ? get.client(call.clientId) : null;
}
function callStatusBadge(status) {
  return `<span class="badge ${CALL_TONE[status] || ''}">${esc(CALL_STATUS[status] || status || '—')}</span>`;
}
function callEquipment(call) {
  if (!call) return 'Equipamento';
  const model = [call.brand, call.model].filter(Boolean).join(' ');
  return call.equipment || model || 'Equipamento não informado';
}
function callTitle(call) {
  const model = [call.brand, call.model].filter(Boolean).join(' ');
  return [call.equipment, model].filter(Boolean).join(' · ') || 'Chamado ' + (call.number || '');
}
function callBudgetBadge(call) {
  if (!call || !call.budget) return '<span class="badge">Sem orçamento</span>';
  return `<span class="badge ${call.budget.status === 'aprovado' ? 'ok' : call.budget.status === 'recusado' ? 'danger' : 'warn'}">${esc(BUDGET_STATUS[call.budget.status] || 'Orçamento')}</span>`;
}
function callDaysOpen(call) {
  if (!callIsOpen(call)) return 0;
  return Math.max(0, daysBetween(call.openedAt, todayISO()));
}

function callRow(call) {
  const c = callClient(call);
  const parts = callParts(call).length;
  const services = callServices(call).length;
  return `<button class="li" data-act="open-call" data-id="${call.id}">
      <div class="avatar ${call.status === 'pronto' ? 'ok' : ''}">${ico('parts')}</div>
      <div class="li-main">
        <strong>${esc(c ? c.name : 'Cliente removido')} · ${esc(callEquipment(call))}</strong>
        <span>nº ${esc(call.number || '—')} · ${fmtDate(call.openedAt)}${services ? ' · ' + services + ' serviço(s)' : ''}${parts ? ' · ' + parts + ' peça(s)' : ''}</span>
      </div>
      <div class="li-end">
        ${callStatusBadge(call.status)}${callIsOpen(call) && call.dueDate && call.dueDate < todayISO() ? ' <span class="badge danger">Prazo vencido</span>' : ''}
        <span class="li-sub">${callIsOpen(call) ? callDaysOpen(call) + ' dia(s)' : fmtDate(call.deliveredAt || call.closedAt || call.openedAt)}</span>
      </div>
    </button>`;
}

function callsView() {
  const filter = S.q.callFilter || 'abertos';
  const q = (S.q.chamados || '').toLowerCase();
  const all = DB.calls.filter(call => {
    const c = callClient(call);
    const text = [call.number, c ? c.name : '', call.equipment, call.brand, call.model, call.serial, call.defect].join(' ').toLowerCase();
    return !q || text.includes(q);
  });
  const list = all
    .filter(call => filter === 'todos' ? true : filter === 'prontos' ? call.status === 'pronto' : filter === 'entregues' ? !callIsOpen(call) : callIsOpen(call))
    .sort((a, b) => String(b.openedAt).localeCompare(String(a.openedAt)) || String(b.number).localeCompare(String(a.number)));
  S.listRender = () => list.length ? list.map(callRow).join('') : emptyBox('Nenhum chamado aqui', 'Abra um chamado para registrar equipamento, orçamento e peças.');
  const open = openCalls();
  const waiting = open.filter(c => c.status === 'aguardando').length;
  const ready = open.filter(c => c.status === 'pronto').length;
  const content = `
    <div class="statgrid">
      <div class="card stat">
        <span class="stat-kicker">${ico('parts')} Em andamento</span>
        <strong>${open.length}</strong>
        <small>${waiting} aguardando peça</small>
      </div>
      <div class="card stat">
        <span class="stat-kicker">${ico('check')} Prontos</span>
        <strong>${ready}</strong>
        <small>esperando retirada</small>
      </div>
    </div>
    <div class="segmented" style="margin-bottom:8px">
      <button class="${filter === 'abertos' ? 'on' : ''}" data-act="call-filter" data-v="abertos">Abertos</button>
      <button class="${filter === 'prontos' ? 'on' : ''}" data-act="call-filter" data-v="prontos">Prontos</button>
      <button class="${filter === 'entregues' ? 'on' : ''}" data-act="call-filter" data-v="entregues">Fechados</button>
      <button class="${filter === 'todos' ? 'on' : ''}" data-act="call-filter" data-v="todos">Todos</button>
    </div>
    <div class="searchbar">
      ${ico('search')}
      <input id="searchInput" data-key="chamados" aria-label="Buscar chamado" placeholder="Buscar cliente, equipamento, série ou número" value="${esc(S.q.chamados || '')}" autocomplete="off">
    </div>
    <div class="list" id="listHost">${S.listRender()}</div>
    <button class="fab" data-act="new-call" aria-label="Novo chamado">${ico('plus')}</button>`;
  return shell({ title: 'Chamados', subtitle: `${open.length} em andamento · ${DB.calls.length} no total`, actions: themeBtn() + confBtn() }, content);
}

function callView(id) {
  const call = get.call(id);
  if (!call) return shell({ title: 'Chamado', back: true }, emptyBox('Chamado não encontrado', ''));
  const c = callClient(call);
  const services = callServices(call);
  const parts = callParts(call);
  const budget = call.budget;
  const bTotal = budgetTotal(budget);
  const lockedServices = services.filter(entryLocked);
  const flow = [];
  if (call.status === 'aberto') flow.push(['orcamento', 'Enviar para orçamento']);
  if (call.status === 'orcamento') {
    if (budget && budget.status === 'aprovado') flow.push(['aprovado', 'Iniciar execução']);
    else flow.push(['aprovado', 'Aprovar e iniciar']);
  }
  if (call.status === 'aprovado' || call.status === 'aguardando') {
    if (call.status !== 'aguardando') flow.push(['aguardando', 'Aguardando peça']);
    if (call.status === 'aguardando') flow.push(['aprovado', 'Peça chegou']);
    flow.push(['pronto', 'Marcar como pronto']);
  }
  if (call.status === 'pronto') flow.push(['entregue', 'Registrar entrega']);
  const nextButtons = flow.map(([status, label]) =>
    `<button class="btn btn-soft" data-act="call-status" data-id="${call.id}" data-status="${status}">${ico(status === 'entregue' ? 'check' : 'right')} ${label}</button>`).join('');
  const budgetLines = budget && budget.lines.length
    ? budget.lines.map(l => `<div class="inv-item">
        <div class="ii-main"><strong>${esc(l.desc)}</strong><span>${l.kind === 'part' ? 'peça' : 'serviço'} · ${l.qty} × ${money(l.price)}</span></div>
        <div class="ii-val">${money(lineAmount(l.price, l.qty))}</div>
      </div>`).join('')
    : '<p class="hint">Nenhum item no orçamento.</p>';
  const noteForm = `
    <form class="form" data-form="call-note" data-id="${call.id}">
      ${field('Anotação do chamado', 'text', '', 'required placeholder="Ex.: cliente avisado, peça pedida no fornecedor"')}
      <button class="btn btn-soft" type="submit">${ico('plus')} Adicionar anotação</button>
    </form>`;
  const content = `
    <div class="card">
      <div class="section-title"><h2>${esc(c ? c.name : 'Cliente removido')}</h2>${callStatusBadge(call.status)}</div>
      <p class="hint" style="margin-top:4px">${esc(callTitle(call))}${call.serial ? ' · série ' + esc(call.serial) : ''}</p>
      <div class="kpis">
        <div><span>Chamado</span><strong>${esc(call.number || '—')}</strong></div>
        <div><span>Entrada</span><strong>${fmtDate(call.openedAt)}</strong></div>
        <div><span>Prazo</span><strong>${call.dueDate ? fmtDate(call.dueDate) : '—'}</strong></div>
      </div>
      ${call.defect ? `<p class="hint" style="margin-top:8px"><strong>Relato:</strong> ${esc(call.defect)}</p>` : ''}
      ${call.diagnosis ? `<p class="hint"><strong>Diagnóstico:</strong> ${esc(call.diagnosis)}</p>` : ''}
      ${callIsOpen(call) && call.dueDate && call.dueDate < todayISO() ? `<div class="alert warn" style="margin-top:8px">${ico('alert')}<div><strong>Prazo vencido</strong><span>Combinado para ${fmtDate(call.dueDate)}.</span></div></div>` : ''}
    </div>

    <div class="card">
      <div class="section-title"><h2>Andamento</h2></div>
      <div class="stack" style="margin-top:8px">${nextButtons || '<p class="hint">Chamado encerrado.</p>'}</div>
      <div class="btnrow" style="margin-top:8px">
        <button class="btn btn-ghost" data-act="edit-call" data-id="${call.id}">${ico('edit')} Editar dados</button>
        ${callIsOpen(call) ? `<button class="btn btn-danger-ghost" data-act="call-status" data-id="${call.id}" data-status="cancelado">${ico('alert')} Cancelar</button>` : ''}
      </div>
    </div>

    <div class="card">
      <div class="section-title"><h2>Orçamento</h2>${callBudgetBadge(call)}</div>
      ${budget
        ? `<div style="margin-top:6px">${budgetLines}</div>
           <div class="kv"><span>Total do orçamento</span><strong>${money(bTotal)}</strong></div>
           ${budget.validUntil ? `<div class="kv"><span>Validade</span><strong>${fmtDate(budget.validUntil)}</strong></div>` : ''}
           ${budget.note ? `<p class="hint">${esc(budget.note)}</p>` : ''}
           <div class="btnrow" style="margin-top:8px">
             <button class="btn btn-soft btn-sm" data-act="budget-edit" data-id="${call.id}">${ico('edit')} Editar</button>
             <button class="btn btn-ghost btn-sm" data-act="budget-pdf" data-id="${call.id}">${ico('receipt')} PDF</button>
             <button class="btn btn-ghost btn-sm" data-act="copy-budget" data-id="${call.id}">${ico('copyText')} Copiar</button>
             ${budget.status === 'pendente' ? `<button class="btn btn-primary btn-sm" data-act="budget-decide" data-id="${call.id}" data-v="aprovado">${ico('check')} Aprovar</button>
               <button class="btn btn-danger-ghost btn-sm" data-act="budget-decide" data-id="${call.id}" data-v="recusado">${ico('delete')} Recusar</button>` : ''}
           </div>`
        : `<p class="hint" style="margin-top:6px">Monte o orçamento com serviços e peças e envie em PDF para o cliente aprovar.</p>
           <button class="btn btn-primary" style="margin-top:10px" data-act="budget-edit" data-id="${call.id}">${ico('plus')} Criar orçamento</button>`}
    </div>

    <div class="section-title"><h2>Serviços e horas</h2>
      <button class="linkbtn" data-act="call-hours" data-id="${call.id}">+ lançar horas</button>
    </div>
    <div class="list">
      ${services.length ? services.map(e => `
        <div class="entry">
          <div class="avatar" style="width:34px;height:34px;border-radius:10px">${ico('clock')}</div>
          <div class="entry-main">
            <strong>${esc(e.description || 'Serviço')}${entryLocked(e) ? ' <span class="badge ok">quitado</span>' : ''}</strong>
            <span>${fmtDate(e.date)} · ${fmtMinutes(billedMinutes(e))}${e.freeReason ? ' · ' + esc(FREE_REASONS[e.freeReason] || 'sem cobrança') : ''}</span>
          </div>
          <div class="entry-end"><strong>${money(entryValue(e))}</strong></div>
          ${entryLocked(e) ? '' : `<button class="iconbtn sm" data-act="edit-entry" data-id="${e.id}" aria-label="Editar">${ico('edit')}</button>`}
        </div>`).join('') : emptyBox('Sem horas neste chamado', 'Use o cronômetro no cliente ou lance as horas por aqui.')}
    </div>

    <div class="section-title"><h2>Peças usadas</h2>
      <button class="linkbtn" data-act="call-part" data-id="${call.id}">+ usar peça</button>
    </div>
    <div class="list">
      ${parts.length ? parts.map(m => `
        <div class="entry">
          <div class="avatar" style="width:34px;height:34px;border-radius:10px">${ico('box')}</div>
          <div class="entry-main">
            <strong>${esc(moveName(m))} · ${m.qty} un</strong>
            <span>${fmtDate(m.date)}${m.note ? ' · ' + esc(m.note) : ''} · ${money(lineAmount(movePrice(m), m.qty))}</span>
          </div>
          <button class="iconbtn sm" data-act="return-part" data-id="${m.id}" aria-label="Devolver peça ao estoque">${ico('back')}</button>
        </div>`).join('') : emptyBox('Sem peças lançadas', 'A peça usada dá baixa no estoque e entra no comprovante.')}
    </div>

    <div class="card">
      <div class="section-title"><h2>Histórico</h2><span class="badge">${call.notes.length}</span></div>
      ${call.notes.length ? `<div class="list" style="margin-top:6px">${call.notes.slice().reverse().map(n => `
        <div class="entry">
          <div class="entry-main"><strong>${fmtDateTime(n.at)}</strong><span>${esc(n.text)}</span></div>
        </div>`).join('')}</div>` : '<p class="hint">Sem anotações.</p>'}
      ${noteForm}
    </div>

    <div class="stack">
      <button class="btn btn-ghost" data-act="open-client" data-id="${call.clientId}">${ico('users')} Abrir ficha do cliente</button>
      ${!services.length && !parts.length ? `<button class="btn btn-danger-ghost" data-act="del-call" data-id="${call.id}">${ico('trash')} Excluir chamado vazio</button>` : ''}
    </div>
    <p class="hint center">${services.length && lockedServices.length === services.length ? 'Serviços já cobrados ficam bloqueados até o estorno do comprovante.' : 'Os valores do orçamento não viram cobrança sozinhos: lance as horas e as peças usadas.'}</p>`;
  return shell({
    title: 'Chamado ' + (call.number || ''),
    subtitle: c ? c.name : '',
    back: true,
    actions: `<button class="iconbtn" data-act="edit-call" data-id="${call.id}" aria-label="Editar chamado">${ico('edit')}</button>`
  }, content);
}

function callFormView(id) {
  const call = id ? get.call(id) : null;
  const selectedClient = call ? call.clientId : (S.q.callClient || '');
  const statusOptions = Object.keys(CALL_STATUS).map(s =>
    `<option value="${s}" ${call && call.status === s ? 'selected' : (!call && s === 'aberto' ? 'selected' : '')}>${esc(CALL_STATUS[s])}</option>`).join('');
  const content = `
    <form class="form" data-form="chamado" data-id="${call ? call.id : ''}">
      <label class="field"><span>Cliente</span><select class="input" name="clientId" required>${clientOptions(selectedClient, false)}</select></label>
      <p class="hint" style="margin-top:-4px">${call ? 'Chamado nº ' + esc(call.number) : 'O número do chamado é gerado automaticamente.'}</p>
      ${field('Equipamento', 'equipment', call ? call.equipment : '', 'placeholder="Ex.: Notebook, celular, impressora"')}
      <div class="formgrid">
        ${field('Marca', 'brand', call ? call.brand : '', 'placeholder="Ex.: Dell"')}
        ${field('Modelo', 'model', call ? call.model : '', 'placeholder="Ex.: Inspiron 15"')}
      </div>
      ${field('Nº de série / IMEI', 'serial', call ? call.serial : '', 'placeholder="Opcional"')}
      <label class="field"><span>Relato do cliente</span><textarea class="input" name="defect" placeholder="O que o cliente relatou">${esc(call ? call.defect : '')}</textarea></label>
      <label class="field"><span>Diagnóstico técnico</span><textarea class="input" name="diagnosis" placeholder="O que você encontrou">${esc(call ? call.diagnosis : '')}</textarea></label>
      <div class="formgrid">
        <label class="field"><span>Entrada</span><input class="input" type="date" name="openedAt" value="${call ? esc(call.openedAt) : todayISO()}" required></label>
        <label class="field"><span>Prazo combinado</span><input class="input" type="date" name="dueDate" value="${call ? esc(call.dueDate) : addDaysISO(todayISO(), 3)}"></label>
      </div>
      <label class="field"><span>Situação</span><select class="input" name="status">${statusOptions}</select></label>
      <div class="form-actions">
        <button class="btn btn-primary btn-lg" type="submit">${ico('check')} ${call ? 'Salvar chamado' : 'Abrir chamado'}</button>
      </div>
    </form>`;
  return shell({ title: call ? 'Editar chamado' : 'Novo chamado', subtitle: call ? 'nº ' + call.number : '', back: true }, content);
}

/* Rascunho do orçamento: as linhas ficam em memória até salvar. */
function budgetDraft(call) {
  if (!S.budgetDraft || S.budgetDraft.callId !== call.id) {
    const b = call.budget;
    S.budgetDraft = {
      callId: call.id,
      lines: b ? b.lines.map(l => ({ ...l })) : [],
      validUntil: (b && b.validUntil) || addDaysISO(todayISO(), DB.settings.budgetValidDays),
      note: b ? b.note : ''
    };
  }
  return S.budgetDraft;
}

function budgetFormView(callId) {
  const call = get.call(callId);
  if (!call) return shell({ title: 'Orçamento', back: true }, emptyBox('Chamado não encontrado', ''));
  const d = budgetDraft(call);
  const total = round2(sum(d.lines, l => lineAmount(l.price, l.qty)));
  const items = DB.items.filter(i => !i.archived && i.qty > 0);
  const content = `
    <div class="card">
      <div class="section-title"><h2>${esc(callEquipment(call))}</h2><span class="badge">nº ${esc(call.number)}</span></div>
      <p class="hint" style="margin-top:4px">${esc(callClient(call) ? callClient(call).name : '')}${call.defect ? ' · ' + esc(call.defect) : ''}</p>
    </div>
    <div class="card">
      <div class="section-title"><h2>Itens</h2><strong>${money(total)}</strong></div>
      ${d.lines.length ? d.lines.map(l => `<div class="inv-item">
          <div class="ii-main"><strong>${esc(l.desc)}</strong><span>${l.kind === 'part' ? 'peça' : 'serviço'} · ${l.qty} × ${money(l.price)}</span></div>
          <div class="ii-val">${money(lineAmount(l.price, l.qty))}</div>
          <button class="iconbtn sm" data-act="budget-del" data-id="${l.id}" aria-label="Remover item">${ico('trash')}</button>
        </div>`).join('') : '<p class="hint">Adicione os serviços e as peças que farão parte do orçamento.</p>'}
    </div>
    <div class="card">
      <div class="section-title"><h2>Adicionar item</h2></div>
      <form class="form" data-form="budget-line" data-id="${call.id}" style="margin-top:8px">
        <label class="field"><span>Tipo</span><select class="input" name="kind">
          <option value="service">Serviço / mão de obra</option>
          <option value="part">Peça do estoque</option>
        </select></label>
        <label class="field"><span>Peça do estoque (opcional)</span><select class="input" name="itemId">
          <option value="">— digitar descrição —</option>
          ${items.map(i => `<option value="${i.id}">${esc(i.name)} · ${i.qty} un · ${money(i.salePrice)}</option>`).join('')}
        </select></label>
        ${field('Descrição', 'desc', '', 'placeholder="Ex.: troca de tela + formatação"')}
        <div class="formgrid">
          ${field('Quantidade', 'qty', '1', 'type="number" min="1" step="1" inputmode="numeric" required')}
          ${field('Valor unitário (R$)', 'price', '', 'type="number" min="0" step="0.01" inputmode="decimal"')}
        </div>
        <button class="btn btn-soft" type="submit">${ico('plus')} Adicionar ao orçamento</button>
      </form>
    </div>
    <div class="card">
      <div class="section-title"><h2>Condições</h2></div>
      <form class="form" data-form="budget-save" data-id="${call.id}" style="margin-top:8px">
        <label class="field"><span>Validade do orçamento</span><input class="input" type="date" name="validUntil" value="${esc(d.validUntil)}"></label>
        <label class="field"><span>Observação para o cliente</span><textarea class="input" name="note" placeholder="Ex.: prazo de 3 dias úteis; peça sob encomenda">${esc(d.note)}</textarea></label>
        <div class="form-actions">
          <button class="btn btn-primary btn-lg" type="submit">${ico('check')} Salvar orçamento</button>
        </div>
        <p class="hint center">O total do orçamento não vira cobrança automaticamente: as horas e peças usadas são lançadas no chamado.</p>
      </form>
    </div>`;
  return shell({ title: 'Orçamento', subtitle: 'Chamado ' + (call.number || ''), back: true }, content);
}

function callPartFormView(callId) {
  const call = get.call(callId);
  if (!call) return shell({ title: 'Usar peça', back: true }, emptyBox('Chamado não encontrado', ''));
  const items = DB.items.filter(i => !i.archived && i.qty > 0).sort((a, b) => a.name.localeCompare(b.name));
  const content = `
    <div class="card">
      <div class="kpis">
        <div><span>Chamado</span><strong style="font-size:14px">nº ${esc(call.number)}</strong></div>
        <div><span>Cliente</span><strong style="font-size:14px">${esc(callClient(call) ? callClient(call).name : '—')}</strong></div>
      </div>
    </div>
    ${items.length ? `<form class="form" data-form="call-part" data-id="${call.id}">
      <label class="field"><span>Peça</span><select class="input" name="itemId" required>
        ${items.map(i => `<option value="${i.id}">${esc(i.name)} · ${i.qty} un · ${money(i.salePrice)}</option>`).join('')}
      </select></label>
      ${field('Quantidade', 'qty', '1', 'type="number" min="1" step="1" inputmode="numeric" required')}
      <label class="field"><span>Data</span><input class="input" type="date" name="date" value="${todayISO()}" required></label>
      ${field('Observação', 'note', '', 'placeholder="Ex.: instalada no equipamento"')}
      <button class="btn btn-primary btn-lg" type="submit">${ico('box')} Dar baixa e lançar no chamado</button>
      <p class="hint center">A peça sai do estoque com o preço de venda atual e entra no comprovante do cliente.</p>
    </form>` : `<div class="card">${emptyBox('Sem peças em estoque', 'Cadastre um item com saldo no Estoque.')}</div>`}`;
  return shell({ title: 'Usar peça', subtitle: 'Chamado ' + (call.number || ''), back: true }, content);
}

function budgetText(call) {
  if (!call || !call.budget) return '';
  const c = callClient(call);
  const tech = DB.settings.tech || {};
  const lines = [];
  lines.push('ORÇAMENTO Nº ' + (call.number || '—'));
  lines.push(tech.name || 'Prestador de serviços');
  if (tech.doc) lines.push('CNPJ/CPF: ' + tech.doc);
  if (tech.phone) lines.push('Telefone: ' + tech.phone);
  lines.push('');
  lines.push('Cliente: ' + (c ? c.name : '—'));
  if (c && c.phone) lines.push('Telefone: ' + c.phone);
  lines.push('Equipamento: ' + callTitle(call) + (call.serial ? ' · série ' + call.serial : ''));
  if (call.defect) lines.push('Relato: ' + call.defect);
  lines.push('');
  call.budget.lines.forEach(l => {
    lines.push('- ' + l.desc + ' · ' + l.qty + ' × ' + money(l.price) + ' = ' + money(lineAmount(l.price, l.qty)));
  });
  lines.push('');
  lines.push('TOTAL: ' + money(budgetTotal(call.budget)));
  if (call.budget.validUntil) lines.push('Válido até: ' + fmtDate(call.budget.validUntil));
  if (call.budget.note) lines.push('Observação: ' + call.budget.note);
  const pay = DB.settings.pay || {};
  if (pay.pix) lines.push('PIX: ' + pay.pix);
  if (pay.bank) lines.push('Banco: ' + pay.bank);
  lines.push('');
  lines.push('Orçamento gerado com TechGestor.');
  return lines.join('\n');
}
