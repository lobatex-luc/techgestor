/* ---------------------- tela: faturas ---------------------- */
/* Dados gravados no comprovante. Usado para exibir documento pago sem
   recalculá-lo com lançamentos posteriores. */
function invoiceSnapshot(inv) {
  const hoursValue = inv.hoursValue != null && num(inv.hoursValue) !== 0
    ? num(inv.hoursValue)
    : num(inv.total) - num(inv.parts);
  return {
    items: inv.items || [],
    parts: inv.partItems || [],
    hours: num(inv.hours),
    hoursValue,
    partsTotal: num(inv.parts),
    total: num(inv.total),
    rate: inv.rate == null ? null : num(inv.rate)
  };
}

function invoiceDoc(c, mk, data, number, status, saved) {
  const tech = (saved && saved.tech) || DB.settings.tech;
  const pay = (saved && saved.pay) || DB.settings.pay || {};
  const sentAt = saved && saved.sentAt;
  const services = data.items.length
    ? data.items.map(it => `<div class="inv-item">
        <div class="ii-main"><strong>${esc(it.desc)}</strong>${it.visit ? '<span>' + esc(it.visit) + '</span>' : ''}<span>${fmtDate(it.date)} · ${hnum(it.hours)} h × ${money(it.rate)}${it.chamado ? ' · chamado ' + esc(it.chamado) : ''}</span></div>
        <div class="ii-val">${money(it.value)}</div>
      </div>`).join('')
    : `<div class="inv-item"><div class="ii-main"><span>Nenhum serviço lançado neste mês.</span></div></div>`;
  const parts = data.parts.length
    ? `<div class="receipt-sub">Peças e materiais</div>` + data.parts.map(p => `<div class="inv-item">
        <div class="ii-main"><strong>${esc(p.name)}</strong><span>${p.qty} un · ${fmtDate(p.date)}</span></div>
        <div class="ii-val">${money(p.value)}</div>
      </div>`).join('')
    : '';
  const foot = [tech.email, pay.pix ? `PIX: ${pay.pix}` : '', pay.bank || ''].filter(Boolean).map(esc).join('<br>');
  return `<div class="receipt">
    <div class="receipt-head">
      <div>
        <span class="receipt-kicker">Comprovante de serviços</span>
        <h2>${esc(tech.name || 'Prestador de serviços')}</h2>
        <p class="receipt-period">${tech.doc ? 'CNPJ/CPF ' + esc(tech.doc) + '<br>' : ''}${esc(tech.email || '')}${tech.phone ? ' · ' + esc(tech.phone) : ''}</p>
      </div>
      ${statusBadge(status)}
    </div>
    <div class="receipt-parties">
      <div class="rp"><em>Cliente</em><strong>${esc(c.name)}</strong><span>${esc(c.doc || '')}</span><span>${esc(c.address || '')}</span></div>
      <div class="rp"><em>Referência</em><strong>Nº ${esc(number)} · ${monthLabel(mk)}</strong><span>${sentAt ? 'Enviado em ' + fmtDateTime(sentAt) : 'Documento ainda não enviado'}</span>${saved && invoiceDueDate(saved) ? `<span>Vencimento em ${fmtDate(invoiceDueDate(saved))}</span>` : ''}</div>
    </div>
    <div class="receipt-sub">Serviços prestados</div>
    ${services}
    ${parts}
    <div class="receipt-totals">
      <div class="rt-row"><span>Total de horas</span><strong>${hnum(data.hours)} h</strong></div>
      ${data.rate != null ? `<div class="rt-row"><span>Valor da hora</span><strong>${money(data.rate)}</strong></div>` : ''}
      <div class="rt-row"><span>Serviços</span><strong>${money(data.hoursValue)}</strong></div>
      ${data.partsTotal ? `<div class="rt-row"><span>Peças e materiais</span><strong>${money(data.partsTotal)}</strong></div>` : ''}
      <div class="rt-row grand"><span>Total</span><span>${money(data.total)}</span></div>
    </div>
    <p class="receipt-foot">Comprovante gerado com TechGestor${foot ? '<br>' + foot : ''}</p>
  </div>`;
}

function invoicesView() {
  const mk = S.month;
  const fin = monthFinance(mk);
  const rows = DB.clients.map(c => {
    const invs = DB.invoices
      .filter(i => i.clientId === c.id && i.month === mk && invoicePayStatus(i) !== 'cancelado')
      .sort((a, b) => String(a.createdAt || '').localeCompare(String(b.createdAt || '')));
    const billed = round2(sum(invs, i => num(i.total)));
    const received = round2(sum(invs, i => invoiceReceived(i)));
    const unbilled = unbilledTotal(c.id, mk);
    return {
      c,
      hours: hoursOf(c.id, mk),
      billed,
      received,
      unbilled,
      open: round2(Math.max(0, billed - received) + unbilled),
      inv: invs.length ? invs[invs.length - 1] : null,
      count: invs.length
    };
  }).filter(r => (r.count > 0 || !r.c.archived) && (r.open > 0.005 || r.billed > 0.005 || r.count > 0));
  const filter = S.q.invClient || '';
  const target = prevMonth(curMonth());
  const pending = pendingClients(target);
  const missing = missingInvoices(target);
  const history = DB.invoices
    .filter(i => !filter || i.clientId === filter)
    .slice()
    .sort((a, b) => (b.month || '').localeCompare(a.month || '') || String(b.createdAt || '').localeCompare(String(a.createdAt || '')));

  const overdue = overdueInvoices();
  const overdueCard = overdue.length ? `<div class="card">
      <div class="section-title"><h2>Comprovantes vencidos</h2><span class="badge danger">${money(overdueTotal())}</span></div>
      <p class="hint" style="margin-top:4px">Saldo em atraso de todos os meses. Toque para abrir e receber.</p>
      <div class="list" style="margin-top:6px">
        ${overdue.slice(0, 6).map(inv => {
          const cli = invoiceClient(inv);
          const days = Math.max(1, daysBetween(invoiceDueDate(inv), todayISO()));
          return `<button class="li" data-act="view-invoice" data-id="${inv.id}">
            <div class="avatar warn">${ico('alert')}</div>
            <div class="li-main"><strong>${esc(cli ? cli.name : 'Cliente removido')}</strong><span>nº ${esc(inv.number)} · venceu ${fmtDate(invoiceDueDate(inv))} · ${days} dia(s)</span></div>
            <div class="li-end"><strong>${money(invoiceBalance(inv))}</strong><span class="badge danger">Vencido</span></div>
          </button>`;
        }).join('')}
      </div>
      ${overdue.length > 6 ? `<p class="hint">e mais ${overdue.length - 6} comprovante(s).</p>` : ''}
    </div>` : '';

  const reminder = reminderDue() ? `<div class="alert ok">
      ${ico('mail')}
      <div><strong>Dia ${DB.settings.sendDay}: hora de faturar ${monthLabel(target)}</strong>
      <span>${pending.length} cliente(s) com serviços sem comprovante ou pagamento em aberto.</span></div>
    </div>
    ${missing.length ? `<button class="btn btn-primary btn-lg" data-act="gen-batch">${ico('receipt')} Gerar ${missing.length} comprovante(s) de ${monthShort(target)}</button>` : `<p class="hint center">Nenhum comprovante novo a gerar em ${monthShort(target)}. Abra os pendentes para receber ou envie os já gerados.</p>`}` : '';

  const content = `
    ${monthBar()}
    ${reminder}
    ${overdueCard}

    <div class="card">
      <div class="section-title"><h2>Comprovantes de ${monthLabel(mk)}</h2><span class="badge info">${rows.length} cliente${rows.length === 1 ? '' : 's'}</span></div>
      <p class="hint" style="margin-top:4px">A receber no mês: <strong style="color:var(--text)">${money(fin.pending)}</strong></p>
      <p class="hint">Faturado ${money(fin.billed)} · recebido ${money(fin.received)} · sem comprovante ${money(fin.unbilled)}</p>
      <div style="margin-top:6px">
        ${rows.length ? rows.map(r => `
          <div class="invrow">
            <div class="invrow-main">
              <strong>${esc(r.c.name)}</strong>
              <span>${fmtMinutes(num(r.hours) * 60)} · faturado ${money(r.billed)} · recebido ${money(r.received)}</span>
            </div>
            <div class="invrow-end">
              <strong>${money(r.open)}</strong>
              ${r.inv ? statusBadge(invoicePayStatus(r.inv)) : '<span class="badge">Não gerado</span>'}${r.count > 1 ? ` <span class="badge">${r.count} docs</span>` : ''}
            </div>
            <button class="btn btn-sm btn-soft" data-act="preview" data-id="${r.c.id}">Abrir</button>
          </div>`).join('') : `<p class="hint">Nenhuma hora ou peça lançada em ${monthLabel(mk)}.${DB.clients.length ? '' : ' Cadastre um cliente para começar.'}</p>`}
      </div>
    </div>

    <div class="card">
      <div class="section-title"><h2>Envio por e-mail</h2>
        <button class="switch ${DB.settings.autoSend ? 'on' : ''}" data-act="toggle-auto" aria-label="Ativar lembrete de envio"></button>
      </div>
      <div class="setting-row" style="margin-top:6px">
        <div class="sr-main"><strong>Dia do lembrete</strong><span>O app avisa no Início a partir deste dia</span></div>
        <select class="input" data-act="send-day" aria-label="Dia do lembrete" style="width:88px;height:40px">
          ${Array.from({ length: 28 }, (_, i) => i + 1).map(d => `<option value="${d}" ${Number(DB.settings.sendDay) === d ? 'selected' : ''}>dia ${d}</option>`).join('')}
        </select>
      </div>
      <p class="hint" style="margin-top:8px">O TechGestor não envia e-mail sozinho: ele abre o compartilhamento com o PDF pronto ou o seu app de e-mail com o texto no corpo.</p>
    </div>

    <div class="section-title"><h2>Histórico</h2><span class="badge">${history.length}</span></div>
    <select class="input" data-act="filter-inv" aria-label="Filtrar histórico por cliente">
      <option value="">Todos os clientes</option>
      ${DB.clients.map(c => `<option value="${c.id}" ${filter === c.id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}
    </select>
    <div class="list">
      ${history.length ? history.map(inv => {
        const cli = invoiceClient(inv);
        return `<button class="li" data-act="view-invoice" data-id="${inv.id}">
          <div class="avatar">${ico('receipt')}</div>
          <div class="li-main">
            <strong>${esc(cli ? cli.name : 'Cliente removido')}</strong>
            <span>${monthLabel(inv.month)} · nº ${esc(inv.number || '—')}${inv.sentAt ? ' · enviado ' + fmtDate(inv.sentAt.slice(0, 10)) : ''}${invoicePayStatus(inv) === 'parcial' ? ' · recebido ' + money(invoiceReceived(inv)) : ''}</span>
          </div>
          <div class="li-end"><strong>${money(inv.total)}</strong>${statusBadge(invoicePayStatus(inv))}${invoicePayStatus(inv) === 'parcial' ? `<span class="li-sub">falta ${money(invoiceBalance(inv))}</span>` : ''}</div>
        </button>`;
      }).join('') : emptyBox('Nenhum comprovante ainda', 'Abra o comprovante de um mês e envie para gerar o histórico.')}
    </div>`;
  return shell({ title: 'Comprovantes', subtitle: 'Envio e histórico mensal', actions: themeBtn() + confBtn() }, content);
}

/* Prévia: itens já vinculados ao comprovante aberto + os ainda sem documento. */
function previewData(inv, c, mk) {
  const ids = new Set(inv.entryIds || []);
  const mids = new Set(inv.moveIds || []);
  const reversed = reversedIds(DB.moves);
  return invoiceDataFrom(
    DB.entries.filter(e => ids.has(e.id) || (!e.invoiceId && e.clientId === c.id && e.date.slice(0, 7) === mk)),
    DB.moves.filter(m => mids.has(m.id) || (m.type === 'out' && !m.invoiceId && !reversed.has(m.id)
      && m.clientId === c.id && m.date.slice(0, 7) === mk)),
    c,
    DB.items
  );
}

function paymentsCard(inv) {
  if (!inv) return '';
  if (!inv.payments.length && !inv.cancelledAt && num(inv.total) === 0) return '';
  const ps = invoicePayStatus(inv);
  return `<div class="card">
    <div class="section-title"><h2>Pagamentos</h2>${statusBadge(ps)}</div>
    <div class="kv"><span>Total do comprovante</span><strong>${money(inv.total)}</strong></div>
    <div class="kv"><span>Recebido</span><strong>${money(invoiceReceived(inv))}</strong></div>
    <div class="kv"><span>Saldo a receber</span><strong>${money(invoiceBalance(inv))}</strong></div>
    ${inv.cancelledAt ? `<div class="kv"><span>Cancelado em</span><strong>${fmtDateTime(inv.cancelledAt)}</strong></div>` : ''}
    ${inv.cancelReason ? `<p class="hint">${esc(inv.cancelReason)}</p>` : ''}
    ${(inv.payments || []).map(p => `<div class="kv"><span>${p.type === 'refund' ? 'Estorno' : (p.method || 'Pagamento')} · ${fmtDateTime(p.at)}</span><strong>${money(p.type === 'refund' ? -num(p.amount) : num(p.amount))}</strong></div>${p.note ? `<p class="hint">${esc(p.note)}</p>` : ''}`).join('')}
  </div>`;
}

function invoicePreviewView(clientId, mk) {
  const c = get.client(clientId);
  if (!c) return shell({ title: 'Comprovante', back: true }, emptyBox('Cliente não encontrado', ''));
  const invs = DB.invoices
    .filter(i => i.clientId === clientId && i.month === mk && invoicePayStatus(i) !== 'cancelado')
    .sort((a, b) => String(a.createdAt || '').localeCompare(String(b.createdAt || '')));
  const open = invs.find(i => ['pendente', 'enviado'].indexOf(invoicePayStatus(i)) >= 0) || null;
  const inv = open || invs[invs.length - 1] || null;
  const ps = inv ? invoicePayStatus(inv) : 'pendente';
  const paid = ps === 'pago';
  const partial = ps === 'parcial';
  const data = open ? previewData(open, c, mk) : (inv ? invoiceSnapshot(inv) : invoiceData(c, mk));
  const number = inv ? inv.number : peekNumber();
  const unbilled = unbilledTotal(clientId, mk);
  const hasItems = data.items.length > 0 || data.parts.length > 0;
  const canSend = hasItems;
  const shareLabel = paid || partial ? 'Compartilhar comprovante' : open ? 'Atualizar e enviar' : 'Enviar comprovante';
  const canEditNumber = !inv || ['pendente', 'enviado'].indexOf(ps) >= 0;
  const content = `
    ${invoiceDoc(inv ? invoiceClient(inv) : c, mk, data, number, ps, inv)}
    ${paid ? `<div class="alert ok">${ico('check')}<div><strong>Comprovante pago</strong><span>Recebido ${money(invoiceReceived(inv))}. Este documento está fechado: novos atendimentos geram um comprovante complementar.</span></div></div>` : ''}
    ${partial ? `<div class="alert info">${ico('wallet')}<div><strong>Parcialmente pago</strong><span>Recebido ${money(invoiceReceived(inv))} · falta ${money(invoiceBalance(inv))}.</span></div></div>` : ''}
    ${unbilled > 0 && !open ? `<div class="alert warn">${ico('alert')}<div><strong>${money(unbilled)} ainda sem comprovante</strong><span>Há atendimentos ou peças novas neste mês. Gere um comprovante complementar.</span></div></div>` : ''}
    <div class="card">
      ${canEditNumber ? `<label class="field"><span>Número do comprovante (opcional)</span>
        <input class="input" id="invoiceNumber" value="${esc(number)}" placeholder="Ex.: 0045">
      </label>` : ''}
      <p class="hint" style="margin-top:8px">O envio abre o compartilhamento com o PDF e o texto pronto.${c.email ? ' Destinatário: ' + esc(c.email) + '.' : ' Este cliente não tem e-mail cadastrado — escolha o destinatário ao compartilhar.'}</p>
      ${open ? '<p class="hint">Atualizar e enviar inclui os lançamentos novos do mês e usa os valores atuais.</p>' : ''}
    </div>
    ${paymentsCard(inv)}
    ${inv
      ? (typeof sigCard === 'function' ? sigCard(inv) : '')
      : (canSend && typeof sigCardPendente === 'function' ? sigCardPendente(c, mk) : '')}
    <div class="stack">
      <button class="btn btn-primary btn-lg" data-act="send-invoice" data-id="${c.id}" data-month="${mk}" ${canSend ? '' : 'disabled'}>${ico('mail')} ${shareLabel}</button>
      ${canSend ? '' : '<p class="hint center">Não há horas ou peças neste mês para enviar.</p>'}
      ${unbilled > 0 && !open ? `<button class="btn btn-soft" data-act="save-invoice" data-id="${c.id}" data-month="${mk}">${ico('receipt')} Gerar comprovante complementar</button>` : ''}
      ${!inv && canSend ? `<button class="btn btn-soft" data-act="save-invoice" data-id="${c.id}" data-month="${mk}">Salvar como pendente</button>` : ''}
      ${inv && !paid && !inv.cancelledAt ? `<button class="btn btn-soft" data-act="pay-invoice" data-id="${inv.id}">${ico('wallet')} Registrar recebimento</button>` : ''}
      ${inv && invoiceReceived(inv) > 0.005 ? `<button class="btn btn-ghost" data-act="refund-invoice" data-id="${inv.id}">${ico('back')} Estornar pagamento</button>` : ''}
      ${inv && !inv.cancelledAt && invoiceReceived(inv) <= 0.005 ? `<button class="btn btn-ghost" data-act="cancel-invoice" data-id="${inv.id}">${ico('alert')} Cancelar comprovante</button>` : ''}
      ${inv && !inv.payments.length && !inv.cancelledAt ? `<button class="btn btn-danger-ghost" data-act="del-invoice" data-id="${inv.id}">${ico('trash')} Excluir comprovante</button>` : ''}
      ${inv ? `<button class="btn btn-ghost" data-act="copy-receipt" data-id="${inv.id}">${ico('copyText')} Copiar comprovante em texto</button>` : ''}
    </div>
    <p class="hint center">Referência: ${monthLabel(mk)} · os valores ficam gravados no comprovante.</p>`;
  return shell({ title: 'Comprovante', subtitle: `${c.name} · ${monthShort(mk)}`, back: true }, content);
}

function invoiceView(id) {
  const inv = get.invoice(id);
  if (!inv) return shell({ title: 'Comprovante', back: true }, emptyBox('Comprovante não encontrado', ''));
  const c = invoiceClient(inv);
  if (!c) return shell({ title: 'Comprovante', back: true }, emptyBox('Cliente removido', ''));
  const data = invoiceSnapshot(inv);
  const ps = invoicePayStatus(inv);
  const content = `
    ${invoiceDoc(c, inv.month, data, inv.number, ps, inv)}
    ${paymentsCard(inv)}
    ${typeof sigCard === 'function' ? sigCard(inv) : ''}
    <div class="card">
      <div class="kv"><span>Status</span><strong>${statusBadge(ps)}</strong></div>
      <div class="kv"><span>Vencimento</span><strong>${invoiceOverdue(inv) ? '<span class="badge danger">Vencido em ' + fmtDate(invoiceDueDate(inv)) + '</span>' : fmtDate(invoiceDueDate(inv))}</strong></div>
      <div class="kv"><span>E-mail do cliente</span><strong>${esc((get.client(inv.clientId) || {}).email || 'não cadastrado')}</strong></div>
      <div class="kv"><span>Último envio</span><strong>${fmtDateTime(inv.sentAt)}</strong></div>
      ${ps !== 'cancelado' ? `<form class="form" data-form="due" data-id="${inv.id}" style="margin-top:8px">
        <label class="field"><span>Vencimento do comprovante</span><input class="input" type="date" name="dueDate" value="${esc(invoiceDueDate(inv))}"></label>
        <button class="btn btn-ghost btn-sm" type="submit">${ico('check')} Salvar vencimento</button>
      </form>` : ''}
    </div>
    <div class="stack">
      <button class="btn btn-primary" data-act="open-mail" data-id="${inv.id}">${ico('mail')} Abrir comprovante em PDF</button>
      <button class="btn btn-ghost" data-act="copy-receipt" data-id="${inv.id}">${ico('copyText')} Copiar comprovante em texto</button>
      ${ps !== 'pago' && ps !== 'cancelado' && invoiceBalance(inv) > 0 ? `<button class="btn btn-soft" data-act="pay-invoice" data-id="${inv.id}">${ico('wallet')} Registrar recebimento</button>` : ''}
      ${invoiceReceived(inv) > 0.005 ? `<button class="btn btn-ghost" data-act="refund-invoice" data-id="${inv.id}">${ico('back')} Estornar pagamento</button>` : ''}
      ${ps !== 'cancelado' && invoiceReceived(inv) <= 0.005 ? `<button class="btn btn-ghost" data-act="cancel-invoice" data-id="${inv.id}">${ico('alert')} Cancelar comprovante</button>` : ''}
      ${!inv.payments.length && !inv.cancelledAt ? `<button class="btn btn-danger-ghost" data-act="del-invoice" data-id="${inv.id}">${ico('trash')} Excluir comprovante sem pagamento</button>` : ''}
      <button class="btn btn-ghost" data-act="preview" data-id="${inv.clientId}" data-month="${inv.month}">Ver comprovante do cliente</button>
    </div>`;
  return shell({ title: 'Comprovante ' + (inv.number || ''), subtitle: `${c.name} · ${monthLabel(inv.month)}`, back: true }, content);
}

function paymentFormView(invId) {
  const inv = get.invoice(invId);
  if (!inv) return shell({ title: 'Recebimento', back: true }, emptyBox('Comprovante não encontrado', ''));
  const c = invoiceClient(inv);
  const balance = invoiceBalance(inv);
  const unbilled = unbilledTotal(inv.clientId, inv.month);
  const now = new Date();
  const local = todayISO(now) + 'T' + pad(now.getHours()) + ':' + pad(now.getMinutes());
  const content = `
    <div class="card">
      <div class="kpis">
        <div><span>Total</span><strong>${money(inv.total)}</strong></div>
        <div><span>Já recebido</span><strong>${money(invoiceReceived(inv))}</strong></div>
        <div><span>Saldo</span><strong class="accent">${money(balance)}</strong></div>
      </div>
    </div>
    ${invoiceOverdue(inv) ? `<div class="alert danger">${ico('alert')}<div><strong>Comprovante vencido</strong><span>Venceu em ${fmtDate(invoiceDueDate(inv))} (${Math.max(1, daysBetween(invoiceDueDate(inv), todayISO()))} dia(s)). Receba o saldo ou ajuste o vencimento.</span></div></div>` : ''}
    ${unbilled > 0 ? `<div class="alert warn">${ico('alert')}<div><strong>${money(unbilled)} sem comprovante</strong><span>Há atendimentos novos neste mês que não fazem parte deste documento. Gere um comprovante complementar depois do recebimento.</span></div></div>` : ''}
    <div class="card">
      <div class="section-title"><h2>Serviços deste comprovante</h2></div>
      ${(inv.items || []).map(i => `<div class="inv-item"><div class="ii-main"><strong>${esc(i.desc)}</strong><span>${fmtDate(i.date)} · ${fmtMinutes(num(i.minutes != null ? i.minutes : num(i.hours) * 60))}</span></div><div class="ii-val">${money(i.value)}</div></div>`).join('')}
      ${(inv.partItems || []).map(p => `<div class="inv-item"><div class="ii-main"><strong>${esc(p.name)}</strong><span>${p.qty} un · ${fmtDate(p.date)}</span></div><div class="ii-val">${money(p.value)}</div></div>`).join('')}
    </div>
    <form class="form" data-form="pagamento" data-id="${inv.id}">
      ${field('Valor recebido (R$)', 'amount', balance, `type="number" min="0.01" max="${balance}" step="0.01" inputmode="decimal" required`)}
      <label class="field"><span>Data e hora do recebimento</span><input class="input" type="datetime-local" name="at" value="${local}" required></label>
      <label class="field"><span>Forma de pagamento</span><select class="input" name="method">
        <option>PIX</option><option>Dinheiro</option><option>Cartão</option><option>Transferência</option><option>Outro</option>
      </select></label>
      ${field('Observação (opcional)', 'note', '', 'placeholder="Ex.: entrada de 50%"')}
      <button class="btn btn-primary btn-lg" type="submit">${ico('check')} Registrar recebimento</button>
      <p class="hint center">Pode receber em partes: o saldo restante continua em aberto.</p>
    </form>`;
  return shell({ title: 'Registrar recebimento', subtitle: `${c ? c.name : ''} · nº ${inv.number}`, back: true }, content);
}

function refundFormView(invId) {
  const inv = get.invoice(invId);
  if (!inv) return shell({ title: 'Estorno', back: true }, emptyBox('Comprovante não encontrado', ''));
  const c = invoiceClient(inv);
  const content = `
    <div class="card">
      <div class="kpis">
        <div><span>Total</span><strong>${money(inv.total)}</strong></div>
        <div><span>Recebido</span><strong>${money(invoiceReceived(inv))}</strong></div>
        <div><span>Saldo</span><strong>${money(invoiceBalance(inv))}</strong></div>
      </div>
    </div>
    <div class="alert warn">${ico('alert')}<div><strong>Estorno total</strong><span>O valor recebido será estornado, o comprovante volta a ficar em aberto e os atendimentos voltam a poder ser corrigidos. O histórico é preservado.</span></div></div>
    <form class="form" data-form="estorno" data-id="${inv.id}">
      ${field('Motivo do estorno', 'reason', '', 'required placeholder="Ex.: pagamento lançado no comprovante errado"')}
      <button class="btn btn-danger-ghost btn-lg" type="submit">${ico('back')} Estornar ${money(invoiceReceived(inv))}</button>
    </form>`;
  return shell({ title: 'Estornar pagamento', subtitle: `${c ? c.name : ''} · nº ${inv.number}`, back: true }, content);
}

function sentView(invoiceId) {
  const inv = get.invoice(invoiceId);
  if (!inv) return shell({ title: 'Envio', back: true }, emptyBox('Comprovante não encontrado', ''));
  const c = get.client(inv.clientId);
  const content = `
    <div class="sent">
      <div class="sent-ico">${ico('mail')}</div>
      <h2>Comprovante preparado</h2>
      <p>${inv.status === 'pendente'
        ? 'Envie o comprovante pelo aplicativo de sua escolha. Depois, volte ao TechGestor para registrar o envio.'
        : 'Compartilhe o comprovante pelo aplicativo de sua escolha.'}</p>
    </div>
    <div class="card">
      <div class="kv"><span>Destinatário</span><strong>${esc(c && c.email ? c.email : '—')}</strong></div>
      <div class="kv"><span>Assunto</span><strong>Comprovante de serviços — ${monthLabel(inv.month)}</strong></div>
      <div class="kv"><span>Total</span><strong>${money(inv.total)}</strong></div>
      <div class="kv"><span>Referência</span><strong>nº ${esc(inv.number || '—')}</strong></div>
      <div class="kv"><span>Status</span><strong>${statusBadge(inv.status)}</strong></div>
    </div>
    <div class="alert info">${ico('alert')}<div><strong>Se o compartilhamento não abriu</strong><span>Copie o comprovante em texto e cole na conversa ou no e-mail que preferir.</span></div></div>
    <div class="stack">
      ${inv.status === 'pendente' ? `<button class="btn btn-primary btn-lg" data-act="mark-sent" data-id="${inv.id}">${ico('check')} Marcar como enviado</button>` : ''}
      <button class="btn ${inv.status === 'pendente' ? 'btn-ghost' : 'btn-primary'} btn-lg" data-act="tab" data-tab="faturas">${inv.status === 'pendente' ? 'Voltar aos comprovantes' : 'Concluir'}</button>
      <button class="btn btn-ghost" data-act="copy-receipt" data-id="${inv.id}">${ico('copyText')} Copiar comprovante</button>
      <button class="btn btn-ghost" data-act="view-invoice" data-id="${inv.id}">Ver comprovante</button>
    </div>`;
  return shell({ title: 'Envio preparado', back: true }, content);
}

/* ---------------------- tela: ajustes ---------------------- */
function configView() {
  const st = DB.settings;
  const encrypted = !!st.vault;
  let hasPreimport = false;
  try {
    hasPreimport = !!localStorage.getItem(PREIMPORT_KEY);
  } catch (e) {}
  const bridgeOn = !!backupBridge();
  const autoOn = st.autoBackup !== false;
  const backups = bridgeOn ? backupList() : [];
  const securityState = encrypted
    ? 'PIN definido · senhas cifradas (PBKDF2 + AES-GCM)'
    : st.pin
      ? 'PIN antigo sem criptografia · será cifrado no próximo desbloqueio'
      : 'Nenhum PIN definido';
  const content = `
    <div class="card">
      <div class="section-title"><h2>Aparência</h2></div>
      <div class="segmented" style="margin-top:8px">
        <button class="${st.theme === 'light' ? 'on' : ''}" data-act="set-theme" data-v="light">${ico('sun')} Claro</button>
        <button class="${st.theme === 'dark' ? 'on' : ''}" data-act="set-theme" data-v="dark">${ico('moon')} Escuro</button>
        <button class="${st.theme === 'auto' ? 'on' : ''}" data-act="set-theme" data-v="auto">${ico('settings')} Auto</button>
      </div>
    </div>

    <div class="card">
      <div class="section-title"><h2>Seus dados</h2></div>
      <form class="form" data-form="tech" style="margin-top:10px">
        ${field('Nome / empresa', 'name', st.tech.name, 'required placeholder="Ex.: Carlos Menezes"')}
        ${field('CNPJ / CPF', 'doc', st.tech.doc, 'placeholder="00.000.000/0000-00"')}
        ${field('E-mail dos comprovantes', 'email', st.tech.email, 'type="email" placeholder="voce@email.com"')}
        ${field('Telefone', 'phone', st.tech.phone, 'inputmode="tel"')}
        ${field('Valor da hora padrão (R$)', 'rate', st.tech.rate ? st.tech.rate : '', 'type="number" step="0.01" min="0" inputmode="decimal"')}
        <button class="btn btn-primary" type="submit">${ico('check')} Salvar dados</button>
      </form>
    </div>

    <div class="card">
      <div class="section-title"><h2>Pagamento</h2></div>
      <form class="form" data-form="pay" style="margin-top:10px">
        ${field('Chave PIX', 'pix', st.pay.pix, 'placeholder="CPF, e-mail, telefone ou chave aleatória"')}
        ${field('Dados bancários', 'bank', st.pay.bank, 'placeholder="Banco 000 · Ag 0000 · CC 00000-0"')}
        <button class="btn btn-primary" type="submit">${ico('check')} Salvar pagamento</button>
      </form>
      <p class="hint" style="margin-top:8px">Aparece no rodapé do comprovante enviado ao cliente.</p>
    </div>

    <div class="card">
      <div class="section-title"><h2>Faturamento</h2></div>
      <div class="setting-row">
        <div class="sr-main"><strong>Lembrete de envio</strong><span>Avisa no Início a partir do dia ${esc(st.sendDay)}</span></div>
        <button class="switch ${st.autoSend ? 'on' : ''}" data-act="toggle-auto" aria-label="Ativar lembrete"></button>
      </div>
      <div class="setting-row">
        <div class="sr-main"><strong>Dia do lembrete</strong><span>Usado no aviso de faturamento</span></div>
        <select class="input" data-act="send-day" aria-label="Dia do lembrete" style="width:96px;height:40px">
          ${Array.from({ length: 28 }, (_, i) => i + 1).map(d => `<option value="${d}" ${Number(st.sendDay) === d ? 'selected' : ''}>dia ${d}</option>`).join('')}
        </select>
      </div>
      <form class="form" data-form="faturamento" style="margin-top:10px">
        <div class="formgrid">
          ${field('Tempo mínimo cobrado (min)', 'minMinutes', st.minMinutes || '', 'type="number" min="0" step="1" inputmode="numeric" placeholder="0 = sem mínimo"')}
          ${field('Vencimento padrão (dias)', 'dueDays', st.dueDays, 'type="number" min="0" step="1" inputmode="numeric"')}
          <div class="field"><span>Como funciona</span><p class="hint" style="margin-top:10px">Ex.: 20 min trabalhados com mínimo de 30 viram 30 min cobrados; os 20 min trabalhados ficam registrados.</p></div>
        </div>
        <button class="btn btn-soft" type="submit">${ico('check')} Salvar faturamento</button>
      <p class="hint">O vencimento entra no comprovante novo e pode ser ajustado em cada documento. Use 0 para vencer no mesmo dia.</p>
      </form>
      <div class="setting-row">
        <div class="sr-main"><strong>Próximo número</strong><span>Sequência dos comprovantes</span></div>
        <strong>${String(st.nextInvoice).padStart(4, '0')}</strong>
      </div>
    </div>

    <div class="card">
      <div class="section-title"><h2>Relatórios</h2></div>
      <p class="hint" style="margin-top:6px">Produção, recebimentos, custo de peças e margem do mês, com exportação em CSV.</p>
      <button class="btn btn-soft" style="margin-top:10px" data-act="open-reports">${ico('wallet')} Abrir relatórios</button>
    </div>

    <div class="card">
      <div class="section-title"><h2>Segurança do cofre</h2></div>
      <div class="setting-row">
        <div class="sr-main"><strong>${encrypted ? 'Cofre cifrado' : (st.pin ? 'Cofre sem criptografia' : 'Cofre desativado')}</strong><span>${securityState}</span></div>
      </div>
      <p class="hint" style="margin-top:8px">O cofre se bloqueia sozinho ao sair do app e após 3 minutos sem uso. Depois de 5 PINs errados, o teclado espera antes de aceitar outra tentativa.</p>
      ${S.vault && bioSupported() ? (DB.settings.vaultBio
        ? `<button class="btn btn-soft" style="width:100%;margin-top:10px" data-act="bio-disable">${ico('finger')} Desativar biometria</button>`
        : `<button class="btn btn-soft" style="width:100%;margin-top:10px" data-act="bio-enable">${ico('finger')} Ativar biometria</button>`) : ''}
      ${bioSupported() ? '<p class="hint">A biometria guarda a chave do cofre no Keystore do aparelho (Android 9+). O PIN continua valendo como reserva.</p>' : ''}
      ${S.vault
        ? `<form class="form" data-form="pin" style="margin-top:10px">
            <div class="formgrid">
              ${field('Novo PIN', 'pin', '', 'type="password" inputmode="numeric" maxlength="4" pattern="[0-9]{4}" required placeholder="••••"')}
              ${field('Repetir PIN', 'pin2', '', 'type="password" inputmode="numeric" maxlength="4" pattern="[0-9]{4}" required placeholder="••••"')}
            </div>
            <button class="btn btn-primary" type="submit">${ico('lock')} Atualizar PIN</button>
          </form>
          <p class="hint" style="margin-top:8px">Trocar o PIN recifra todas as senhas. A biometria não é usada: o cofre abre só com o PIN.</p>`
        : `<p class="hint" style="margin-top:8px">Desbloqueie o cofre em <strong>Senhas</strong> para trocar o PIN. Anote o PIN: sem ele as senhas não podem ser lidas.</p>`}
    </div>

    <div class="card">
      <div class="section-title"><h2>Backup automático no celular</h2></div>
      ${bridgeOn ? `<div class="alert warn">${ico('alert')}<div><strong>As cópias do aparelho não são cifradas</strong><span>Elas contêm CPF/CNPJ, endereços e valores dos seus clientes, e ficam em ${esc(backupFolder())}. Qualquer app com acesso aos arquivos do celular consegue ler. Para uma cópia protegida, use "Exportar backup protegido" abaixo.</span></div></div>` : ''}
      <div class="setting-row">
        <div class="sr-main"><strong>Guardar cópias no aparelho</strong><span>Uma cópia por dia, mantendo as 5 últimas</span></div>
        <button class="switch ${autoOn ? 'on' : ''}" data-act="toggle-autobackup" aria-label="Ligar backup automático"${bridgeOn ? '' : ' disabled'}></button>
      </div>
      <p class="hint" style="margin-top:8px">${bridgeOn
        ? `As cópias ficam em <strong>${esc(backupFolder())}</strong>, na memória do aparelho, e as mais antigas são apagadas. ${S.backupDurable === false
          ? 'Neste aparelho a pasta pública não está liberada: a cópia fica na área do app e some se ele for desinstalado. Toque em "Salvar cópia agora" e permita o acesso aos arquivos.'
          : 'A pasta é do celular, não do app: as cópias continuam lá mesmo se o TechGestor for desinstalado. Depois de reinstalar, use "Importar backup" e escolha a cópia mais recente.'} Elas não saem do celular: para guardar uma cópia fora dele, use "Exportar backup" abaixo.`
        : 'O backup automático existe só no aplicativo Android. Aqui no navegador, use "Exportar backup".'}</p>
      ${bridgeOn ? `<div class="stack" style="margin-top:10px">
        <button class="btn btn-primary" data-act="backup-now">${ico('arrowDown')} Salvar cópia agora</button>
      </div>` : ''}
      ${bridgeOn && backups.length
        ? `<div class="list" style="margin-top:12px">${backups.map(b => `<div class="li">
            <div class="avatar">${ico('arrowDown')}</div>
            <div class="li-main"><strong>${esc(fmtStamp(b.savedAt))}</strong><span>${esc(backupSizeLabel(b.size))}</span></div>
            <button class="iconbtn sm" data-act="restore-backup" data-id="${esc(b.name)}" aria-label="Restaurar cópia de ${esc(fmtStamp(b.savedAt))}">${ico('back')}</button>
            <button class="iconbtn sm" data-act="del-backup" data-id="${esc(b.name)}" aria-label="Excluir cópia de ${esc(fmtStamp(b.savedAt))}">${ico('trash')}</button>
          </div>`).join('')}</div>`
        : (bridgeOn ? `<p class="hint" style="margin-top:8px">${autoOn ? 'Nenhuma cópia guardada ainda. A primeira sai sozinha quando o app abrir com dados.' : 'Backup automático desligado.'}</p>` : '')}
      <p class="hint" style="margin-top:8px">As senhas do cofre continuam cifradas nas cópias, com o seu PIN.</p>
    </div>

    <div class="card">
      <div class="section-title"><h2>Backup manual</h2></div>
      <p class="hint" style="margin-top:6px">Gere um arquivo e guarde fora do aparelho (nuvem, computador, e-mail). Para restaurar, importe o mesmo arquivo.</p>
      <form class="form" data-form="export-enc" style="margin-top:10px">
        ${field('Senha do arquivo (opcional)', 'password', '', 'type="password" autocomplete="new-password" placeholder="Deixe vazio para exportar sem senha"')}
        ${field('Repetir a senha', 'password2', '', 'type="password" autocomplete="new-password" placeholder="Repita a senha"')}
        <button class="btn btn-soft" type="submit">${ico('lock')} Exportar backup protegido</button>
      </form>
      <p class="hint">Com senha, o arquivo só abre com ela (PBKDF2 + AES-GCM); o TechGestor não guarda essa senha. As cópias automáticas do aparelho continuam sem senha.</p>
      <div class="stack" style="margin-top:10px">
        <button class="btn btn-primary" data-act="export-data">${ico('arrowUp')} Exportar backup (.json)</button>
        <label class="btn btn-ghost" style="cursor:pointer">${ico('arrowDown')} Importar backup
          <input id="importFile" type="file" accept="application/json,.json" hidden>
        </label>
        ${hasPreimport ? `<button class="btn btn-ghost" data-act="undo-import">${ico('back')} Desfazer última importação</button>` : ''}
      </div>
      <p class="hint" style="margin-top:8px">No backup, as senhas do cofre seguem cifradas: para lê-las depois é preciso o mesmo PIN. A importação guarda uma cópia dos dados anteriores para desfazer.</p>
    </div>

    <div class="card">
      <div class="section-title"><h2>Dados do aplicativo</h2></div>
      <p class="hint" style="margin-top:6px">Apagar remove clientes, horas, estoque, senhas e comprovantes — não há como recuperar sem um backup.</p>
      <button class="btn btn-danger-ghost" data-act="wipe-data" style="margin-top:10px;width:100%">${ico('trash')} Apagar todos os dados</button>
    </div>

    <p class="hint center">TechGestor · versão ${esc(APP_VERSION)}<br>Gestão de clientes, horas, estoque e senhas</p>`;
  return shell({ title: 'Ajustes', back: true }, content);
}
