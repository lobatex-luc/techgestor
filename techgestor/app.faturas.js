/* ---------------------- tela: faturas ---------------------- */
function invoiceDoc(c, mk, data, number, status, sentAt) {
  const tech = DB.settings.tech;
  const services = data.items.length
    ? data.items.map(it => `<div class="inv-item">
        <div class="ii-main"><strong>${esc(it.desc)}</strong><span>${fmtDate(it.date)} · ${hnum(it.hours)} h × ${money(it.rate)}</span></div>
        <div class="ii-val">${money(it.value)}</div>
      </div>`).join('')
    : `<div class="inv-item"><div class="ii-main"><span>Nenhum serviço lançado neste mês.</span></div></div>`;
  const parts = data.parts.length
    ? `<div class="receipt-sub">Peças e materiais</div>` + data.parts.map(p => `<div class="inv-item">
        <div class="ii-main"><strong>${esc(p.name)}</strong><span>${p.qty} un · ${fmtDate(p.date)}</span></div>
        <div class="ii-val">${money(p.value)}</div>
      </div>`).join('')
    : '';
  return `<div class="receipt">
    <div class="receipt-head">
      <div>
        <span class="receipt-kicker">Recibo de serviços</span>
        <h2>${esc(tech.name)}</h2>
        <p class="receipt-period">CNPJ ${esc(tech.doc)}<br>${esc(tech.email)} · ${esc(tech.phone)}</p>
      </div>
      ${statusBadge(status)}
    </div>
    <div class="receipt-parties">
      <div class="rp"><em>Cliente</em><strong>${esc(c.name)}</strong><span>${esc(c.doc || '')}</span><span>${esc(c.address || '')}</span></div>
      <div class="rp"><em>Fatura</em><strong>Nº ${esc(number)} · ${monthLabel(mk)}</strong><span>${sentAt ? 'Enviada em ' + fmtDateTime(sentAt) : 'Documento gerado no protótipo'}</span></div>
    </div>
    <div class="receipt-sub">Serviços prestados</div>
    ${services}
    ${parts}
    <div class="receipt-totals">
      <div class="rt-row"><span>Total de horas</span><strong>${hnum(data.hours)} h</strong></div>
      <div class="rt-row"><span>Valor da hora</span><strong>${money(c.rate)}</strong></div>
      <div class="rt-row"><span>Serviços</span><strong>${money(data.hours * c.rate)}</strong></div>
      ${data.partsTotal ? `<div class="rt-row"><span>Peças e materiais</span><strong>${money(data.partsTotal)}</strong></div>` : ''}
      <div class="rt-row grand"><span>Total</span><span>${money(data.total)}</span></div>
    </div>
    <p class="receipt-foot">Recibo gerado por TechGestor<br>Pagamento via PIX para ${esc(tech.email)}</p>
  </div>`;
}

function invoicesView() {
  const mk = S.month;
  const rows = DB.clients.map(c => {
    const inv = DB.invoices.find(i => i.clientId === c.id && i.month === mk);
    return { c, hours: hoursOf(c.id, mk), parts: partsOf(c.id, mk), total: totalFor(c.id, mk), inv };
  }).filter(r => r.total > 0 || r.inv);
  const monthTotal = sum(rows, r => r.total);
  const filter = S.q.invClient || '';
  const history = DB.invoices
    .filter(i => !filter || i.clientId === filter)
    .slice()
    .sort((a, b) => (b.month || '').localeCompare(a.month || '') || String(b.createdAt || '').localeCompare(String(a.createdAt || '')));

  const content = `
    ${monthBar()}
    <div class="card">
      <div class="section-title"><h2>Faturas de ${monthLabel(mk)}</h2><span class="badge info">${rows.length} cliente${rows.length === 1 ? '' : 's'}</span></div>
      <p class="hint" style="margin-top:4px">Previsto no mês: <strong style="color:var(--text)">${money(monthTotal)}</strong></p>
      <div style="margin-top:6px">
        ${rows.length ? rows.map(r => `
          <div class="invrow">
            <div class="invrow-main">
              <strong>${esc(r.c.name)}</strong>
              <span>${hnum(r.hours)} h${r.parts ? ` · peças ${money(r.parts)}` : ''}</span>
            </div>
            <div class="invrow-end">
              <strong>${money(r.total)}</strong>
              ${r.inv ? statusBadge(r.inv.status) : '<span class="badge">Não gerada</span>'}
            </div>
            <button class="btn btn-sm btn-soft" data-act="preview" data-id="${r.c.id}">Pré-visualizar</button>
          </div>`).join('') : `<p class="hint">Nenhuma hora ou peça lançada em ${monthLabel(mk)}.</p>`}
      </div>
    </div>

    ${S.batch ? `<div class="alert ok">${ico('check')}<div>
        <strong>Envio automático concluído (simulação)</strong>
        <span>${S.batch.count} fatura${S.batch.count === 1 ? '' : 's'} de ${monthLabel(S.batch.month)} enviada${S.batch.count === 1 ? '' : 's'} em ${fmtDateTime(S.batch.when)}.</span>
      </div></div>` : ''}

    <div class="card">
      <div class="section-title"><h2>Envio automático</h2>
        <button class="switch ${DB.settings.autoSend ? 'on' : ''}" data-act="toggle-auto" aria-label="Ativar envio automático"></button>
      </div>
      <div class="setting-row" style="margin-top:6px">
        <div class="sr-main"><strong>Dia do envio</strong><span>Uma vez por mês, para todos os clientes</span></div>
        <select class="input" data-act="send-day" style="width:88px;height:40px">
          ${Array.from({ length: 28 }, (_, i) => i + 1).map(d => `<option value="${d}" ${Number(DB.settings.sendDay) === d ? 'selected' : ''}>dia ${d}</option>`).join('')}
        </select>
      </div>
      <div class="setting-row">
        <div class="sr-main"><strong>Simulação</strong><span>O envio é registrado no histórico e exibido na tela de confirmação.</span></div>
      </div>
      <button class="btn btn-soft btn-lg" data-act="auto-send" style="margin-top:10px">${ico('mail')} Simular envio automático agora</button>
      <p class="hint" style="margin-top:8px">Gera e envia as faturas do mês anterior que ainda não foram enviadas.</p>
    </div>

    <div class="section-title"><h2>Histórico</h2><span class="badge">${history.length}</span></div>
    <select class="input" data-act="filter-inv">
      <option value="">Todos os clientes</option>
      ${DB.clients.map(c => `<option value="${c.id}" ${filter === c.id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}
    </select>
    <div class="list">
      ${history.length ? history.map(inv => {
        const cli = get.client(inv.clientId);
        return `<button class="li" data-act="view-invoice" data-id="${inv.id}">
          <div class="avatar">${ico('receipt')}</div>
          <div class="li-main">
            <strong>${esc(cli ? cli.name : 'Cliente removido')}</strong>
            <span>${monthLabel(inv.month)} · NF ${esc(inv.number || '—')}${inv.sentAt ? ' · ' + fmtDate(inv.sentAt.slice(0, 10)) : ''}</span>
          </div>
          <div class="li-end"><strong>${money(inv.total)}</strong>${statusBadge(inv.status)}</div>
        </button>`;
      }).join('') : emptyBox('Nenhuma fatura ainda', 'Gere a fatura de um mês para começar o histórico.')}
    </div>`;
  return shell({ title: 'Faturas', subtitle: 'Envio e histórico mensal', actions: themeBtn() + confBtn() }, content);
}

function invoicePreviewView(clientId, mk) {
  const c = get.client(clientId);
  if (!c) return shell({ title: 'Fatura', back: true }, emptyBox('Cliente não encontrado', ''));
  const inv = DB.invoices.find(i => i.clientId === clientId && i.month === mk);
  const data = invoiceData(c, mk);
  const number = inv ? inv.number : peekNumber();
  const status = inv ? inv.status : 'pendente';
  const content = `
    ${invoiceDoc(c, mk, data, number, status, inv ? inv.sentAt : null)}
    <div class="card">
      <label class="field"><span>Número da nota fiscal (opcional)</span>
        <input class="input" id="invoiceNumber" value="${esc(number)}" placeholder="Ex.: 0045">
      </label>
      <label class="checkline"><input type="checkbox" checked> <span>Enviar cópia para ${esc(DB.settings.tech.email)}</span></label>
    </div>
    <div class="stack">
      <button class="btn btn-primary btn-lg" data-act="send-invoice" data-id="${c.id}" data-month="${mk}">${ico('mail')} Enviar por e-mail agora</button>
      ${inv ? '' : `<button class="btn btn-soft" data-act="save-invoice" data-id="${c.id}" data-month="${mk}">Salvar como pendente</button>`}
      ${inv && inv.status !== 'pago' ? `<button class="btn btn-soft" data-act="pay-invoice" data-id="${inv.id}">${ico('check')} Marcar como pago</button>` : ''}
      ${inv ? `<button class="btn btn-danger-ghost" data-act="del-invoice" data-id="${inv.id}">${ico('trash')} Excluir fatura</button>` : ''}
    </div>
    <p class="hint center">Pré-visualização de ${monthLabel(mk)} — nada é enviado de verdade neste protótipo.</p>`;
  return shell({ title: 'Pré-visualizar fatura', subtitle: c.name, back: true }, content);
}

function invoiceView(id) {
  const inv = get.invoice(id);
  if (!inv) return shell({ title: 'Fatura', back: true }, emptyBox('Fatura não encontrada', ''));
  const c = get.client(inv.clientId);
  if (!c) return shell({ title: 'Fatura', back: true }, emptyBox('Cliente removido', ''));
  const data = {
    items: inv.items || [],
    parts: inv.partItems || [],
    hours: num(inv.hours),
    partsTotal: num(inv.parts),
    total: num(inv.total)
  };
  const content = `
    ${invoiceDoc(c, inv.month, data, inv.number, inv.status, inv.sentAt)}
    <div class="card">
      <div class="kv"><span>Status</span><strong>${statusBadge(inv.status)}</strong></div>
      <div class="kv"><span>Enviada em</span><strong>${fmtDateTime(inv.sentAt)}</strong></div>
      <div class="kv"><span>E-mail</span><strong>${esc(c.email)}</strong></div>
    </div>
    <div class="stack">
      <button class="btn btn-primary" data-act="send-invoice" data-id="${c.id}" data-month="${inv.month}" data-inv="${inv.id}">${ico('mail')} Enviar novamente</button>
      ${inv.status !== 'pago' ? `<button class="btn btn-soft" data-act="pay-invoice" data-id="${inv.id}">${ico('check')} Marcar como pago</button>` : ''}
      <button class="btn btn-danger-ghost" data-act="del-invoice" data-id="${inv.id}">${ico('trash')} Excluir fatura</button>
    </div>`;
  return shell({ title: 'Fatura ' + (inv.number || ''), subtitle: `${c.name} · ${monthLabel(inv.month)}`, back: true }, content);
}

function sentView(invoiceId) {
  const inv = get.invoice(invoiceId);
  if (!inv) return shell({ title: 'Envio', back: true }, emptyBox('Fatura não encontrada', ''));
  const c = get.client(inv.clientId);
  const content = `
    <div class="sent">
      <div class="sent-ico">${ico('check')}</div>
      <h2>Fatura enviada!</h2>
      <p>O e-mail com o recibo de ${monthLabel(inv.month)} foi enviado para ${esc(c ? c.email : 'o cliente')}.</p>
    </div>
    <div class="card">
      <div class="kv"><span>Destinatário</span><strong>${esc(c ? c.email : '—')}</strong></div>
      <div class="kv"><span>Assunto</span><strong>Fatura ${esc(inv.number)} · ${monthLabel(inv.month)}</strong></div>
      <div class="kv"><span>Total</span><strong>${money(inv.total)}</strong></div>
      <div class="kv"><span>Horas</span><strong>${hnum(inv.hours)} h</strong></div>
      <div class="kv"><span>Status</span><strong>${statusBadge(inv.status)}</strong></div>
      <div class="kv"><span>Enviada em</span><strong>${fmtDateTime(inv.sentAt)}</strong></div>
    </div>
    <div class="alert info">${ico('mail')}<div><strong>Simulação</strong><span>Nenhum e-mail real foi disparado. No app final, o envio usaria o servidor de e-mail configurado.</span></div></div>
    <div class="stack">
      <button class="btn btn-primary btn-lg" data-act="conclude">Concluir</button>
      <button class="btn btn-ghost" data-act="view-invoice" data-id="${inv.id}">Ver fatura</button>
    </div>`;
  return shell({ title: 'Confirmação de envio', back: true }, content);
}

/* ---------------------- tela: ajustes ---------------------- */
function configView() {
  const st = DB.settings;
  const content = `
    <div class="card">
      <div class="section-title"><h2>Aparência</h2></div>
      <div class="segmented" style="margin-top:8px">
        <button class="${st.theme === 'light' ? 'on' : ''}" data-act="set-theme" data-v="light">${ico('sun')} Claro</button>
        <button class="${st.theme === 'dark' ? 'on' : ''}" data-act="set-theme" data-v="dark">${ico('moon')} Escuro</button>
      </div>
    </div>

    <div class="card">
      <div class="section-title"><h2>Seus dados (fatura)</h2></div>
      <form class="form" data-form="tech" style="margin-top:10px">
        ${field('Nome / empresa', 'name', st.tech.name, 'required')}
        ${field('CNPJ / CPF', 'doc', st.tech.doc, '')}
        ${field('E-mail', 'email', st.tech.email, 'type="email"')}
        ${field('Telefone', 'phone', st.tech.phone, '')}
        <button class="btn btn-primary" type="submit">${ico('check')} Salvar dados</button>
      </form>
    </div>

    <div class="card">
      <div class="section-title"><h2>Faturamento</h2></div>
      <div class="setting-row">
        <div class="sr-main"><strong>Envio automático</strong><span>Todo dia ${esc(st.sendDay)} de cada mês</span></div>
        <button class="switch ${st.autoSend ? 'on' : ''}" data-act="toggle-auto" aria-label="Ativar envio automático"></button>
      </div>
      <div class="setting-row">
        <div class="sr-main"><strong>Dia do envio</strong><span>Usado pelo envio automático</span></div>
        <select class="input" data-act="send-day" style="width:96px;height:40px">
          ${Array.from({ length: 28 }, (_, i) => i + 1).map(d => `<option value="${d}" ${Number(st.sendDay) === d ? 'selected' : ''}>dia ${d}</option>`).join('')}
        </select>
      </div>
      <div class="setting-row">
        <div class="sr-main"><strong>Próxima nota fiscal</strong><span>Número sequencial das faturas</span></div>
        <strong>${String(st.nextInvoice).padStart(4, '0')}</strong>
      </div>
    </div>

    <div class="card">
      <div class="section-title"><h2>Segurança do cofre</h2></div>
      <form class="form" data-form="pin" style="margin-top:10px">
        ${field('PIN de 4 dígitos', 'pin', st.pin, 'inputmode="numeric" maxlength="4" pattern="[0-9]{4}" required')}
        <button class="btn btn-primary" type="submit">${ico('lock')} Atualizar PIN</button>
      </form>
      <p class="hint" style="margin-top:8px">A biometria é simulada no protótipo e libera o cofre com um toque.</p>
    </div>

    <div class="card">
      <div class="section-title"><h2>Dados do protótipo</h2></div>
      <p class="hint" style="margin-top:6px">Tudo é salvo no navegador deste aparelho (localStorage). Restaurar os dados de exemplo apaga suas alterações.</p>
      <button class="btn btn-danger-ghost" data-act="reset-data" style="margin-top:10px;width:100%">${ico('trash')} Restaurar dados de exemplo</button>
    </div>

    <p class="hint center">TechGestor · protótipo v1.0<br>Feito para técnicos de informática autônomos</p>`;
  return shell({ title: 'Ajustes', back: true }, content);
}
