/* ---------------------- tela: primeiro uso ---------------------- */
function onboardingView() {
  const tech = DB.settings.tech;
  const content = `
    <div class="vault-hero" style="padding:18px 8px 4px">
      <div class="brandmark" style="width:56px;height:56px;border-radius:18px;font-size:18px">TG</div>
      <h2>Bem-vindo ao TechGestor</h2>
      <p>Preencha seus dados uma vez. Eles aparecem nos comprovantes enviados aos seus clientes.</p>
    </div>
    <form class="form" data-form="onboarding">
      ${field('Seu nome ou empresa', 'name', tech.name, 'required placeholder="Ex.: Carlos Menezes — Assistência Técnica"')}
      <div class="formgrid">
        ${field('CNPJ / CPF', 'doc', tech.doc, 'placeholder="00.000.000/0000-00"')}
        ${field('Telefone', 'phone', tech.phone, 'inputmode="tel" placeholder="(11) 90000-0000"')}
      </div>
      ${field('E-mail para os comprovantes', 'email', tech.email, 'type="email" required placeholder="voce@email.com"')}
      ${field('Valor da hora padrão (R$)', 'rate', tech.rate ? tech.rate : '', 'type="number" step="0.01" min="0" inputmode="decimal" placeholder="120,00"')}
      <p class="hint">Usado como sugestão ao cadastrar um cliente; cada cliente pode ter seu próprio valor/hora.</p>

      <div class="card" style="padding:13px">
        <strong style="font-size:13.5px">PIN do cofre de senhas</strong>
        <p class="hint" style="margin:3px 0 9px">Quatro dígitos que cifram as senhas dos seus clientes. Sem ele, ninguém lê o cofre.</p>
        <div class="formgrid">
          ${field('PIN', 'pin', '', 'type="password" inputmode="numeric" maxlength="4" pattern="[0-9]{4}" required placeholder="••••"')}
          ${field('Repetir PIN', 'pin2', '', 'type="password" inputmode="numeric" maxlength="4" pattern="[0-9]{4}" required placeholder="••••"')}
        </div>
        <p class="hint" style="margin-top:8px">Não há como recuperar o PIN: sem ele, as senhas guardadas não podem ser lidas.</p>
      </div>

      <div class="form-actions">
        <button class="btn btn-primary btn-lg" type="submit">${ico('check')} Começar a usar</button>
      </div>
      <p class="hint center">Tudo fica salvo apenas neste aparelho. Nada é enviado para servidores.</p>
    </form>`;
  return shell({ title: 'Primeiros passos', subtitle: 'Configuração inicial', noNav: true }, content);
}

function payConfigured() {
  const pay = DB.settings.pay || {};
  return !!(pay.pix || pay.bank);
}
function reminderDue() {
  if (!DB.settings.autoSend) return false;
  const today = new Date();
  if (today.getDate() < Number(DB.settings.sendDay || 5)) return false;
  return pendingClients(prevMonth(curMonth())).length > 0;
}

/* ---------------------- tela: início ---------------------- */
function clientRow(c) {
  const h = hoursOf(c.id, S.month);
  const hoursValue = hoursValueOf(c.id, S.month);
  const parts = partsOf(c.id, S.month);
  return `<button class="li" data-act="open-client" data-id="${c.id}">
      <div class="avatar">${initials(c.name)}</div>
      <div class="li-main">
        <strong>${esc(c.name)}</strong>
        <span>${hnum(h)} h · ${money(c.rate)}/h${parts ? ` · peças ${money(parts)}` : ''}</span>
      </div>
      <div class="li-end">
        <strong>${money(hoursValue + parts)}</strong>
        <span class="li-sub">este mês</span>
      </div>
    </button>`;
}

function dashboardView() {
  const mk = S.month;
  const per = DB.clients.map(c => ({ c, h: hoursOf(c.id, mk), parts: partsOf(c.id, mk), total: totalFor(c.id, mk) }));
  const active = per.filter(x => x.total > 0);
  const hours = sum(active, x => x.h);
  const parts = sum(active, x => x.parts);
  const total = sum(active, x => x.total);
  const low = DB.items.filter(i => i.qty <= i.minQty);
  const first = DB.clients.length === 0;

  const setupAlert = !payConfigured() ? `<button class="alert info" data-act="config" style="border:0;text-align:left;width:100%;cursor:pointer">
      ${ico('wallet')}
      <div><strong>Configure como você recebe</strong><span>Adicione sua chave PIX ou dados bancários para aparecerem no comprovante.</span></div>
    </button>` : '';

  const reminder = reminderDue() ? `<button class="alert ok" data-act="tab" data-tab="faturas" style="border:0;text-align:left;width:100%;cursor:pointer">
      ${ico('mail')}
      <div><strong>Hora de faturar ${monthLabel(prevMonth(curMonth()))}</strong><span>${pendingClients(prevMonth(curMonth())).length} cliente(s) com serviços no mês passado. Revise e envie.</span></div>
    </button>` : '';

  const firstCard = first ? `<div class="card">
      <div class="section-title"><h2>Comece por aqui</h2></div>
      <p class="hint" style="margin-top:6px">Cadastre seu primeiro cliente, crie o cronômetro de horas e o TechGestor monta o comprovante do mês.</p>
      <div class="stack" style="margin-top:10px">
        <button class="btn btn-primary btn-lg" data-act="new-client">${ico('plus')} Cadastrar cliente</button>
        <button class="btn btn-ghost" data-act="config">${ico('settings')} Revisar meus dados</button>
      </div>
    </div>` : '';

  const content = `
    ${monthBar()}
    <section class="hero">
      <span class="hero-kicker">${ico('wallet')} Total a receber</span>
      <strong class="hero-value">${money(total)}</strong>
      <div class="hero-foot">
        <span>${monthLabel(mk)}</span>
        <span>${hnum(hours)} h · ${active.length} cliente${active.length === 1 ? '' : 's'}</span>
      </div>
    </section>
    ${reminder}
    ${setupAlert}
    <div class="statgrid">
      <div class="card stat">
        <span class="stat-kicker">${ico('clock')} Horas</span>
        <strong>${hnum(hours)} h</strong>
        <small>horas registradas no mês</small>
      </div>
      <div class="card stat">
        <span class="stat-kicker">${ico('parts')} Peças</span>
        <strong>${money(parts)}</strong>
        <small>somadas aos comprovantes</small>
      </div>
    </div>
    ${low.length ? `<button class="alert warn" data-act="tab" data-tab="estoque" style="border:0;text-align:left;width:100%;cursor:pointer">
        ${ico('alert')}
        <div><strong>${low.length} item${low.length === 1 ? '' : 's'} abaixo do mínimo</strong><span>${esc(low.slice(0, 2).map(i => i.name).join(', '))}${low.length > 2 ? '…' : ''}</span></div>
      </button>` : ''}
    ${firstCard}
    <div class="section-title"><h2>Clientes do mês</h2><button class="linkbtn" data-act="tab" data-tab="clientes">Ver todos</button></div>
    <div class="list">
      ${active.length ? active.map(x => clientRow(x.c)).join('') : emptyBox(first ? 'Nenhum cliente ainda' : 'Sem horas neste mês', first ? 'Cadastre um cliente para começar a lançar horas.' : 'Registre horas para ver o total a receber por cliente.')}
    </div>
    ${first ? '' : `<div class="section-title"><h2>Atalhos</h2></div>
    <div class="quick">
      <button class="btn btn-primary" data-act="tab" data-tab="clientes">${ico('plus')} Lançar horas</button>
      <button class="btn btn-soft" data-act="tab" data-tab="faturas">${ico('receipt')} Comprovantes</button>
    </div>`}`;

  return shell({ title: 'TechGestor', subtitle: DB.settings.tech.name || 'Serviços, horas e faturamento', actions: themeBtn() + confBtn() }, content);
}

/* ---------------------- tela: clientes ---------------------- */
function clientsView() {
  S.listRender = () => {
    const q = (S.q.clientes || '').toLowerCase();
    const list = DB.clients.filter(c => !q || [c.name, c.email, c.phone, c.doc].join(' ').toLowerCase().includes(q));
    if (!list.length) return emptyBox('Nenhum cliente encontrado', 'Toque no botão + para cadastrar um novo cliente.');
    return list.map(c => clientRow(c)).join('');
  };
  const content = `
    <div class="searchbar">
      ${ico('search')}
      <input id="searchInput" data-key="clientes" aria-label="Buscar cliente" placeholder="Buscar por nome, e-mail ou CPF/CNPJ" value="${esc(S.q.clientes || '')}" autocomplete="off">
    </div>
    <div class="list" id="listHost">${S.listRender()}</div>
    <button class="fab" data-act="new-client" aria-label="Novo cliente">${ico('plus')}</button>`;
  return shell({ title: 'Clientes', subtitle: `${DB.clients.length} cadastrado${DB.clients.length === 1 ? '' : 's'}`, actions: themeBtn() + confBtn() }, content);
}

function clientView(id) {
  const c = get.client(id);
  if (!c) return shell({ title: 'Cliente', back: true }, emptyBox('Cliente não encontrado', ''));
  const mk = S.month;
  const entries = DB.entries
    .filter(e => e.clientId === id && e.date.startsWith(mk))
    .sort((a, b) => b.date.localeCompare(a.date));
  const moves = DB.moves
    .filter(m => m.type === 'out' && m.clientId === id && m.date.startsWith(mk))
    .sort((a, b) => b.date.localeCompare(a.date));
  const hours = sum(entries, e => num(e.hours));
  const hoursValue = hoursValueOf(id, mk);
  const parts = partsOf(id, mk);
  const total = hoursValue + parts;
  const mine = S.timer && S.timer.clientId === id ? S.timer : null;
  const clock = fmtClock(mine ? timerElapsed() : 0);
  const timerButtons = mine && mine.running
    ? `<button class="btn btn-soft" data-act="timer-pause">${ico('pause')} Pausar</button>
       <button class="btn btn-danger-ghost" data-act="timer-stop" data-id="${c.id}">${ico('stop')} Parar e lançar</button>`
    : mine && mine.acc > 0
      ? `<button class="btn btn-primary" data-act="timer-start" data-id="${c.id}">${ico('play')} Retomar</button>
         <button class="btn btn-danger-ghost" data-act="timer-stop" data-id="${c.id}">${ico('stop')} Parar e lançar</button>`
      : `<button class="btn btn-primary" data-act="timer-start" data-id="${c.id}">${ico('play')} Iniciar cronômetro</button>`;

  const content = `
    <div class="card profile">
      <div class="avatar lg">${initials(c.name)}</div>
      <h2>${esc(c.name)}</h2>
      <span class="badge">${esc(c.doc || 'Sem documento')}</span>
      <div class="contact">
        ${c.email ? `<a class="contact-row" href="mailto:${esc(c.email)}">${ico('mail')}<span>${esc(c.email)}</span></a>` : ''}
        ${c.phone ? `<a class="contact-row" href="tel:${esc((c.phone || '').replace(/\D/g, ''))}">${ico('phone')}<span>${esc(c.phone)}</span></a>` : ''}
        ${c.address ? `<div class="contact-row">${ico('home')}<span>${esc(c.address)}</span></div>` : ''}
        ${!c.email && !c.phone && !c.address ? `<div class="contact-row">${ico('edit')}<span>Sem contato cadastrado — use Editar</span></div>` : ''}
      </div>
    </div>

    ${monthBar()}

    <div class="card kpis">
      <div><span>Horas</span><strong>${hnum(hours)} h</strong></div>
      <div><span>Valor/hora</span><strong>${money(c.rate)}</strong></div>
      <div><span>Total</span><strong class="accent">${money(total)}</strong></div>
    </div>

    <div class="card">
      <div class="timer-head">
        <span class="kicker">${ico('clock')} Cronômetro</span>
        <strong id="timerClock">${clock}</strong>
      </div>
      <input class="input" id="timerDesc" placeholder="Descrição do serviço" value="${esc(mine ? mine.desc : '')}">
      <input class="input" id="timerChamado" style="margin-top:8px" placeholder="Nº do chamado (opcional)" value="${esc(mine ? mine.chamado || '' : '')}">
      <div class="timer-actions">${timerButtons}</div>
      <p class="hint" style="margin-top:8px">O cronômetro continua contando mesmo se o app for fechado.</p>
    </div>

    <div class="section-title">
      <h2>Horas e serviços</h2>
      <button class="linkbtn" data-act="new-hours" data-id="${c.id}">+ lançar manual</button>
    </div>
    <div class="list">
      ${entries.length ? entries.map(e => `
        <div class="entry visit-entry">
          <div class="avatar" style="width:34px;height:34px;border-radius:10px">${ico('clock')}</div>
          <div class="entry-main">
            <strong>${esc(e.description || 'Serviço')}</strong>
            <span>${fmtDate(e.date)} · ${e.source === 'timer' ? 'cronômetro' : 'lançamento manual'}${e.chamado ? ' · chamado ' + esc(e.chamado) : ''}</span>
            <span>${esc(visitSummary(e))}</span>
          </div>
          <div class="entry-end">
            <strong>${money(entryValue(e))}</strong>
            <span>${hnum(e.hours)} h</span>
          </div>
          <div class="visit-actions">
          <button class="btn btn-sm btn-ghost" data-act="edit-entry" data-id="${e.id}" aria-label="Editar lançamento">${ico('edit')} Editar</button>
          <button class="btn btn-sm btn-soft" data-act="return-entry" data-id="${esc(e.id)}">Duplicar para retorno</button>
          <button class="mini-del" data-act="del-entry" data-id="${e.id}" aria-label="Excluir lançamento">${ico('trash')}</button></div>
        </div>`).join('') : emptyBox('Nenhuma hora em ' + monthLabel(mk), 'Use o cronômetro ou lance as horas manualmente.')}
    </div>

    ${moves.length ? `
      <div class="section-title"><h2>Peças utilizadas</h2><button class="linkbtn" data-act="tab" data-tab="estoque">estoque</button></div>
      <div class="list">
        ${moves.map(m => {
          const it = get.item(m.itemId);
          const name = m.itemName || (it ? it.name : 'Item removido');
          return `<div class="entry">
            <div class="avatar" style="width:34px;height:34px;border-radius:10px">${ico('box')}</div>
            <div class="entry-main"><strong>${esc(name)}</strong><span>${fmtDate(m.date)} · ${m.qty} un</span></div>
            <div class="entry-end"><strong>${money(lineAmount(movePrice(m), m.qty))}</strong><span>no comprovante</span></div>
          </div>`;
        }).join('')}
      </div>` : ''}

    <div class="stack" style="margin-top:4px">
      <button class="btn btn-primary" data-act="preview" data-id="${c.id}">${ico('receipt')} Comprovante de ${monthShort(mk)}</button>
      <div class="btnrow">
        <button class="btn btn-ghost" data-act="edit-client" data-id="${c.id}">${ico('edit')} Editar</button>
        <button class="btn btn-danger-ghost" data-act="del-client" data-id="${c.id}">${ico('trash')} Excluir</button>
      </div>
    </div>`;

  return shell({
    title: c.name,
    subtitle: `${money(c.rate)} por hora`,
    back: true,
    actions: `<button class="iconbtn" data-act="edit-client" data-id="${c.id}" aria-label="Editar">${ico('edit')}</button>`
  }, content);
}

function clientFormView(id) {
  const c = id ? get.client(id) : null;
  const defaultRate = DB.settings.tech.rate ? DB.settings.tech.rate : '';
  const content = `
    <form class="form" data-form="cliente" data-id="${c ? c.id : ''}">
      ${field('Nome completo / empresa', 'name', c ? c.name : '', 'required placeholder="Ex.: Ana Paula Ribeiro"')}
      ${field('E-mail', 'email', c ? c.email : '', 'type="email" placeholder="cliente@email.com"')}
      ${field('Telefone', 'phone', c ? c.phone : '', 'inputmode="tel" placeholder="(11) 90000-0000"')}
      ${field('CPF / CNPJ', 'doc', c ? c.doc : '', 'placeholder="000.000.000-00"')}
      ${field('Endereço', 'address', c ? c.address : '', 'placeholder="Rua, número – cidade/UF"')}
      ${field('Valor da hora (R$)', 'rate', c ? c.rate : defaultRate, 'type="number" step="0.01" min="0" inputmode="decimal" required placeholder="125,00"')}
      <label class="field"><span>Observações</span><textarea class="input" name="notes" placeholder="Equipamentos, combinados, preferências...">${esc(c ? c.notes : '')}</textarea></label>
      <div class="form-actions">
        <button class="btn btn-primary btn-lg" type="submit">${ico('check')} ${c ? 'Salvar alterações' : 'Cadastrar cliente'}</button>
      </div>
      <p class="hint center">O valor da hora vale para os próximos lançamentos; os já feitos guardam o valor da época.</p>
    </form>`;
  return shell({ title: c ? 'Editar cliente' : 'Novo cliente', back: true }, content);
}

function hoursFormView(clientId, entryId, copyId) {
  const c = get.client(clientId);
  if (!c) return shell({ title: 'Lançar horas', back: true }, emptyBox('Cliente não encontrado', ''));
  const e = entryId ? DB.entries.find(x => x.id === entryId && x.clientId === clientId) : null;
  const original = copyId ? DB.entries.find(x => x.id === copyId && x.clientId === clientId) : null;
  const template = e || original;
  const minutes = 'type="number" min="0.01" step="0.01" required inputmode="decimal"';
  const content = `
    <div class="card">
      <div class="kpis">
        <div><span>Cliente</span><strong style="font-size:14px">${esc(c.name)}</strong></div>
        <div><span>Valor/hora</span><strong>${money(e ? entryRate(e) : c.rate)}</strong></div>
      </div>
    </div>
    <form class="form" data-form="horas" data-manual-bill="${e && e.workedMinutes != null && e.workedMinutes !== billedMinutes(e) ? '1' : ''}" data-id="${c.id}" data-entry="${e ? e.id : ''}">
      <label class="field"><span>Data do serviço</span><input class="input" type="date" name="date" value="${e ? esc(e.date) : todayISO()}" required></label>
      <div class="formgrid">
        ${field('Chegada', 'arrival', e && e.arrival, 'type="time"')}
        ${field('Saída', 'departure', e && e.departure, 'type="time"')}
      </div>
      <p class="hint">Os horários calculam os minutos trabalhados. Uma saída anterior à chegada conta como dia seguinte.</p>
      <div class="formgrid">
        ${field('Tempo trabalhado (min)', 'workedMinutes', e ? (e.workedMinutes ?? billedMinutes(e)) : '', minutes)}
        ${field('Tempo cobrado (min)', 'billedMinutes', e ? billedMinutes(e) : '', minutes)}
      </div>
      <p class="hint">Para cobrar o mínimo combinado, ajuste o tempo cobrado. Exemplo: 20 minutos trabalhados e 30 cobrados.</p>
      <label class="field"><span>Descrição do serviço</span><textarea class="input" name="description" placeholder="Ex.: troca de SSD e migração de dados" required>${esc(template ? template.description : '')}</textarea></label>
      ${field('Nº do chamado (opcional)', 'chamado', template ? template.chamado : '', 'placeholder="Ex.: 2014785"')}
      <p class="hint" style="margin-top:-4px">${original ? 'Retorno vinculado à visita de ' + fmtDate(original.returnDate || original.date) + '.' : 'O número do chamado aparece no comprovante.'}</p>
      ${e && e.workedMinutes == null ? '<p class="hint">Este registro antigo guardava apenas as horas cobradas. Confira o tempo trabalhado antes de salvar.</p>' : ''}
      <div class="form-actions">
        <button class="btn btn-primary btn-lg" type="submit">${ico('check')} ${e ? 'Salvar alteração' : 'Lançar horas'}</button>
      </div>
      <p class="hint center">O valor é calculado com o valor/hora do cliente no momento do lançamento.</p>
    </form>`;
  return shell({ title: e ? 'Editar lançamento' : original ? 'Registrar retorno' : 'Lançar horas', subtitle: c.name, back: true }, content);
}
