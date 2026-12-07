/* ---------------------- relatórios ---------------------- */
/* Despesas do mês cadastradas em Despesas. Ficam fora do comprovante do
   cliente, mas entram no relatório e no CSV para o lucro ficar correto. */
function reportExpenses(mk) {
  const list = Array.isArray(DB.settings.expenses) ? DB.settings.expenses : [];
  return round2(sum(list.filter(e => String(e.date || '').slice(0, 7) === mk), e => num(e.amount)));
}
function reportSigned(v) {
  const n = round2(v);
  return n < 0 ? '− ' + money(Math.abs(n)) : money(n);
}

function csvCell(v) {
  const s = String(v == null ? '' : v);
  return /[";\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}
function reportCsv(mk) {
  const r = reportFor(mk);
  const rows = [];
  rows.push(['Relatório TechGestor', monthLabel(mk)]);
  rows.push(['Gerado em', fmtDateTime(new Date().toISOString())]);
  rows.push([]);
  rows.push(['Resumo', 'Valor']);
  rows.push(['Produzido (faturado + sem comprovante)', r.produced]);
  rows.push(['Faturado', r.billed]);
  rows.push(['Recebido no mês', r.received]);
  rows.push(['Sem comprovante', r.unbilled]);
  rows.push(['Serviços faturados', r.services]);
  rows.push(['Peças vendidas (valor)', r.partsRevenue]);
  rows.push(['Custo das peças', r.partsCost]);
  rows.push(['Margem bruta (produzido − custo das peças)', r.margin]);
  rows.push(['Despesas do mês', reportExpenses(mk)]);
  rows.push(['Lucro do mês (recebido − despesas)', round2(r.received - reportExpenses(mk))]);
  rows.push(['Minutos cobrados', r.minutes]);
  rows.push(['Comprovantes', r.invoiceCount]);
  rows.push(['Chamados abertos em ' + monthShort(mk), r.callsOpened]);
  rows.push(['Chamados entregues em ' + monthShort(mk), r.callsDelivered]);
  rows.push([]);
  rows.push(['Serviços', 'Data', 'Cliente', 'Descrição', 'Chamado', 'Minutos', 'Valor', 'Comprovante']);
  DB.entries
    .filter(e => e.date.slice(0, 7) === mk)
    .sort((a, b) => a.date.localeCompare(b.date))
    .forEach(e => {
      const c = get.client(e.clientId);
      const call = e.callId ? get.call(e.callId) : null;
      const inv = e.invoiceId ? get.invoice(e.invoiceId) : null;
      rows.push(['Serviço', fmtDate(e.date), c ? c.name : '', e.description || '', call ? call.number : e.chamado,
        billedMinutes(e), entryValue(e), inv ? inv.number : 'sem comprovante']);
    });
  rows.push([]);
  rows.push(['Peças', 'Data', 'Cliente', 'Item', 'Quantidade', 'Valor', 'Custo', 'Comprovante']);
  DB.moves
    .filter(m => m.type === 'out' && m.date.slice(0, 7) === mk && !DB.moves.some(x => x.reverses === m.id))
    .sort((a, b) => a.date.localeCompare(b.date))
    .forEach(m => {
      const c = m.clientId ? get.client(m.clientId) : null;
      const call = m.callId ? get.call(m.callId) : null;
      const inv = m.invoiceId ? get.invoice(m.invoiceId) : null;
      rows.push(['Peça', fmtDate(m.date), c ? c.name : '', moveName(m), m.qty,
        lineAmount(movePrice(m), m.qty),
        lineAmount(m.costPrice != null ? m.costPrice : (get.item(m.itemId) || {}).costPrice, m.qty),
        inv ? inv.number : (call ? 'chamado ' + call.number : 'sem comprovante')]);
    });
  rows.push([]);
  rows.push(['Despesas', 'Data', 'Categoria', 'Descrição', 'Valor']);
  (Array.isArray(DB.settings.expenses) ? DB.settings.expenses : [])
    .filter(e => String(e.date || '').slice(0, 7) === mk)
    .sort((a, b) => String(a.date).localeCompare(String(b.date)))
    .forEach(e => {
      rows.push(['Despesa', fmtDate(e.date), e.cat || '', e.name || '', num(e.amount)]);
    });
  rows.push([]);
  rows.push(['Comprovantes', 'Número', 'Cliente', 'Total', 'Recebido', 'Saldo', 'Vencimento', 'Situação']);
  DB.invoices
    .filter(i => i.month === mk && invoicePayStatus(i) !== 'cancelado')
    .sort((a, b) => String(a.number).localeCompare(String(b.number)))
    .forEach(i => {
      const c = invoiceClient(i);
      rows.push(['Comprovante', i.number, c ? c.name : '', i.total, invoiceReceived(i), invoiceBalance(i),
        fmtDate(invoiceDueDate(i)), PAY_LABEL[invoicePayStatus(i)] || '']);
    });
  return '\ufeff' + rows.map(row => row.map(csvCell).join(';')).join('\r\n');
}

function shareCsv(name, text, subject) {
  const bridge = window.AndroidShare;
  if (bridge && typeof bridge.shareFile === 'function') {
    try {
      const res = bridge.shareFile(bytesToB64(new TextEncoder().encode(text)), name, 'text/csv',
        subject || 'Relatório TechGestor', 'Relatório gerado pelo TechGestor.');
      if (res === 'ok') {
        toast('Escolha onde salvar ou enviar o CSV.');
        return;
      }
    } catch (e) {}
  }
  try {
    const blob = new Blob([text], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    a.rel = 'noopener';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 6000);
    toast('CSV gerado. Abra na planilha ou compartilhe.');
  } catch (e) {
    copyText(text, 'Relatório');
    toast('Não foi possível baixar o CSV; o conteúdo foi copiado.');
  }
}

function reportsView() {
     const mk = S.month;
   const r = reportFor(mk);
   const overdue = overdueInvoices();

   /* Gráfico de barras dos últimos 6 meses (produzido / faturado / recebido). */
   const chartMonths = [];
   let cm = mk;
   for (let i = 0; i < 6; i++) { chartMonths.unshift(cm); cm = prevMonth(cm); }
   const chartData = chartMonths.map(m => ({ m, r: reportFor(m) }));
   const chartMax = Math.max(1, ...chartData.map(d => Math.max(d.r.produced, d.r.billed, d.r.received)));
   const chartW = 320, chartH = 120, barW = 10, gap = 4, groupGap = 14;
   const groups = chartData.length;
   const groupW = 3 * barW + 2 * gap;
   const totalW = groups * (groupW + groupGap) - groupGap;
   const offsetX = (chartW - totalW) / 2;
   let bars = '';
   chartData.forEach((d, i) => {
     const x0 = offsetX + i * (groupW + groupGap);
     const vals = [d.r.produced, d.r.billed, d.r.received];
     const colors = ['#94a3b8', '#2563eb', '#16a34a'];
     vals.forEach((v, j) => {
       const h = Math.round((v / chartMax) * chartH);
       const x = x0 + j * (barW + gap);
       const y = chartH - h;
       bars += `<rect x="${x}" y="${y}" width="${barW}" height="${h}" rx="2" fill="${colors[j]}" />`;
     });
     bars += `<text x="${x0 + groupW / 2}" y="${chartH + 14}" text-anchor="middle" font-size="9" fill="currentColor" opacity="0.6">${esc(monthShort(d.m))}</text>`;
   });
   const chartSvg = `
     <svg viewBox="0 0 ${chartW} ${chartH + 22}" width="100%" height="auto" role="img" aria-label="Produção, faturamento e recebimento dos últimos 6 meses">
       <line x1="0" y1="${chartH}" x2="${chartW}" y2="${chartH}" stroke="currentColor" opacity="0.15" />
       ${bars}
     </svg>
     <div class="legend" style="display:flex;gap:12px;font-size:11px;opacity:0.7;margin-top:4px">
       <span><span style="display:inline-block;width:10px;height:10px;background:#94a3b8;border-radius:2px;margin-right:4px"></span>Produzido</span>
       <span><span style="display:inline-block;width:10px;height:10px;background:#2563eb;border-radius:2px;margin-right:4px"></span>Faturado</span>
       <span><span style="display:inline-block;width:10px;height:10px;background:#16a34a;border-radius:2px;margin-right:4px"></span>Recebido</span>
     </div>`;
  const prevMk = prevMonth(mk);
  const pr = reportFor(prevMk);
  /* Mesmo nome e mesmo cálculo do cartão de Despesas: um lucro só. */
  const expenses = reportExpenses(mk);
  const netProfit = round2(r.received - expenses);
  /* Variação percentual só faz sentido quando o mês anterior teve valor. */
  const variation = (now, before) => {
    if (before <= 0.005) return '';
    const pct = Math.round(((now - before) / before) * 100);
    if (!pct) return ' <span class="badge">igual</span>';
    return ` <span class="badge ${pct > 0 ? 'ok' : 'danger'}">${pct > 0 ? '+' : ''}${pct}%</span>`;
  };
  const clients = DB.clients.map(c => {
    const invs = DB.invoices.filter(i => i.clientId === c.id && i.month === mk && invoicePayStatus(i) !== 'cancelado');
    const billed = round2(sum(invs, i => num(i.total)));
    const received = round2(sum(invs, i => invoiceReceived(i)));
    const unbilled = unbilledTotal(c.id, mk);
    const parts = partsOf(c.id, mk);
    return { c, billed, received, unbilled, parts, hours: hoursOf(c.id, mk) };
  }).filter(x => x.billed > 0.005 || x.unbilled > 0.005 || x.parts > 0.005).sort((a, b) => (b.billed + b.unbilled) - (a.billed + a.unbilled));
  const content = `
    ${monthBar()}
    <section class="hero">
      <span class="hero-kicker">${ico('wallet')} Produzido no mês</span>
      <strong class="hero-value">${money(r.produced)}</strong>
      <div class="hero-foot"><span>faturado ${money(r.billed)}</span><span>recebido ${money(r.received)}</span></div>
    </section>
    ${overdue.length ? `<button class="alert danger" data-act="tab" data-tab="faturas" style="border:0;text-align:left;width:100%;cursor:pointer">
      ${ico('alert')}<div><strong>${overdue.length} comprovante(s) vencido(s)</strong><span>${money(overdueTotal())} em atraso em todos os meses. Toque para receber.</span></div>
    </button>` : ''}
    <div class="statgrid">
      <div class="card stat"><span class="stat-kicker">${ico('receipt')} Faturado</span><strong style="font-size:17px">${money(r.billed)}</strong><small>${r.invoiceCount} comprovante(s)</small></div>
      <div class="card stat"><span class="stat-kicker">${ico('clock')} Horas</span><strong>${fmtMinutes(r.minutes)}</strong><small>cobradas no mês</small></div>
    </div>
    <div class="card">
      <div class="section-title"><h2>Resultado</h2></div>
      <div class="kv"><span>Serviços faturados</span><strong>${money(r.services)}</strong></div>
      <div class="kv"><span>Peças vendidas</span><strong>${money(r.partsRevenue)}</strong></div>
      <div class="kv"><span>Custo das peças</span><strong>− ${money(r.partsCost)}</strong></div>
      <div class="kv"><span>Margem bruta (produzido − custo das peças)</span><strong>${money(r.margin)}</strong></div>
      <div class="kv"><span>Despesas do mês</span><strong>− ${money(expenses)}</strong></div>
      <div class="kv"><span>Lucro do mês (recebido − despesas)</span><strong>${reportSigned(netProfit)}</strong></div>
      <p class="hint">Produzido inclui ${money(r.unbilled)} ainda sem comprovante. A margem bruta desconta só o custo das peças; o lucro desconta as despesas de caixa do mês (combustível, ferramentas, internet…).</p>
    </div>
    <div class="card">
      <div class="section-title"><h2>Chamados</h2><span class="badge">${r.callsOpen} em andamento</span></div>
      <div class="kv"><span>Abertos em ${monthShort(mk)}</span><strong>${r.callsOpened}</strong></div>
      <div class="kv"><span>Entregues em ${monthShort(mk)}</span><strong>${r.callsDelivered}</strong></div>
      <button class="btn btn-ghost btn-sm" style="margin-top:8px" data-act="tab" data-tab="chamados">Ver chamados</button>
    </div>
    <div class="section-title"><h2>Clientes do mês</h2><span class="badge">${clients.length}</span></div>
    <div class="list">
      ${clients.length ? clients.map(x => `<div class="li">
        <div class="avatar">${initials(x.c.name)}</div>
        <div class="li-main"><strong>${esc(x.c.name)}</strong><span>${fmtMinutes(num(x.hours) * 60)} · peças ${money(x.parts)}${x.unbilled > 0.005 ? ' · sem comprovante ' + money(x.unbilled) : ''}</span></div>
        <div class="li-end"><strong>${money(x.billed + x.unbilled)}</strong><span class="li-sub">recebido ${money(x.received)}</span></div>
      </div>`).join('') : emptyBox('Sem movimento no mês', 'Lance horas, peças ou comprovantes para ver o relatório.')}
    </div>
    <div class="card">
      <div class="section-title"><h2>Comparado com ${monthShort(prevMk)}</h2></div>
      <div class="kv"><span>Produzido</span><strong>${money(r.produced)}${variation(r.produced, pr.produced)}</strong></div>
      <div class="kv"><span>Faturado</span><strong>${money(r.billed)}${variation(r.billed, pr.billed)}</strong></div>
      <div class="kv"><span>Recebido</span><strong>${money(r.received)}${variation(r.received, pr.received)}</strong></div>
      <p class="hint">${pr.produced > 0.005 ? 'Variação sobre ' + monthLabel(prevMk) + '.' : 'Sem produção em ' + monthLabel(prevMk) + ' para comparar.'}</p>
    </div>
    <div class="card">
      <div class="section-title"><h2>Últimos 6 meses</h2></div>
      ${chartSvg}
    </div>
    <div class="stack">
      <button class="btn btn-primary" data-act="export-csv">${ico('arrowUp')} Exportar CSV de ${monthShort(mk)}</button>
      <button class="btn btn-ghost" data-act="copy-report">${ico('copyText')} Copiar resumo em texto</button>
    </div>
    <p class="hint center">O CSV abre no Excel, Google Planilhas ou LibreOffice e inclui serviços, peças, despesas e comprovantes do mês.</p>`;
  return shell({ title: 'Relatórios', subtitle: 'Produção, recebimentos e margem', back: true, actions: themeBtn() + confBtn() }, content);
}
