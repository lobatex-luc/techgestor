/* ---------------------- renderização ---------------------- */
function view(sc) {
  switch (sc.name) {
    case 'inicio': return dashboardView();
    case 'clientes': return clientsView();
    case 'cliente': return clientView(sc.id);
    case 'clienteForm': return clientFormView(sc.id);
    case 'horasForm': return hoursFormView(sc.clientId);
    case 'estoque': return stockView();
    case 'item': return itemView(sc.id);
    case 'itemForm': return itemFormView(sc.id);
    case 'mov': return moveFormView(sc.id, sc.type);
    case 'senhas': return vaultView();
    case 'senha': return credView(sc.id);
    case 'senhaForm': return credFormView(sc.id);
    case 'faturas': return invoicesView();
    case 'preview': return invoicePreviewView(sc.clientId, sc.month);
    case 'fatura': return invoiceView(sc.id);
    case 'enviada': return sentView(sc.invoiceId);
    case 'config': return configView();
    default: return dashboardView();
  }
}

function render() {
  document.documentElement.dataset.theme = DB.settings.theme === 'dark' ? 'dark' : 'light';
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', DB.settings.theme === 'dark' ? '#0b1220' : '#f4f6fb');
  S.listRender = null;
  const sc = S.stack[S.stack.length - 1];
  appEl.innerHTML = view(sc);
  window.scrollTo(0, 0);
}

function go(tab) {
  S.tab = tab;
  S.stack = [{ name: tab }];
  render();
}
function push(sc) {
  S.stack.push(sc);
  render();
}
function backTo(tab) {
  S.tab = tab;
  S.stack = [{ name: tab }];
  render();
}

/* ---------------------- cronômetro ---------------------- */
function startTimer(clientId) {
  const c = get.client(clientId);
  const input = document.getElementById('timerDesc');
  const desc = (input && input.value.trim()) || 'Serviço técnico';
  if (S.timer && S.timer.clientId !== clientId) {
    S.timer = null;
    toast('O cronômetro anterior foi descartado.');
  }
  const acc = S.timer && S.timer.clientId === clientId ? S.timer.acc : 0;
  S.timer = { clientId, desc, acc, startedAt: Date.now(), running: true };
  render();
}
function pauseTimer() {
  if (!S.timer || !S.timer.running) return;
  S.timer.acc += Date.now() - S.timer.startedAt;
  S.timer.running = false;
  render();
}
function stopTimer(clientId) {
  if (!S.timer) return;
  if (S.timer.running) {
    S.timer.acc += Date.now() - S.timer.startedAt;
    S.timer.running = false;
  }
  const hours = Math.round((S.timer.acc / 3600000) * 100) / 100;
  if (hours < 0.01) {
    toast('Tempo muito curto para lançar.');
    return;
  }
  DB.entries.push({
    id: uid('entry'),
    clientId,
    date: todayISO(),
    hours,
    description: S.timer.desc || 'Serviço técnico',
    source: 'timer'
  });
  S.timer = null;
  persist();
  render();
  toast(`${hnum(hours)} h lançadas para ${get.client(clientId) ? get.client(clientId).name : 'o cliente'}.`);
}

/* ---------------------- ações ---------------------- */
document.addEventListener('click', ev => {
  const btn = ev.target.closest('[data-act]');
  if (!btn) return;
  const act = btn.dataset.act;
  const id = btn.dataset.id || '';

  switch (act) {
    case 'tab':
      go(btn.dataset.tab);
      break;
    case 'back':
      if (S.stack.length > 1) S.stack.pop(); else go(S.tab);
      render();
      break;
    case 'theme':
      DB.settings.theme = DB.settings.theme === 'dark' ? 'light' : 'dark';
      persist();
      render();
      break;
    case 'set-theme':
      DB.settings.theme = btn.dataset.v;
      persist();
      render();
      break;
    case 'month':
      S.month = addMonths(S.month, Number(btn.dataset.delta));
      render();
      break;
    case 'config':
      push({ name: 'config' });
      break;
    case 'open-client':
      push({ name: 'cliente', id });
      break;
    case 'new-client':
      push({ name: 'clienteForm', id: '' });
      break;
    case 'edit-client':
      push({ name: 'clienteForm', id });
      break;
    case 'del-client': {
      const c = get.client(id);
      if (!c || !confirm(`Excluir "${c.name}" e todos os registros ligados a ele?`)) break;
      DB.clients = DB.clients.filter(x => x.id !== id);
      DB.entries = DB.entries.filter(x => x.clientId !== id);
      DB.creds = DB.creds.filter(x => x.clientId !== id);
      DB.invoices = DB.invoices.filter(x => x.clientId !== id);
      DB.moves.forEach(m => { if (m.clientId === id) m.clientId = null; });
      if (S.timer && S.timer.clientId === id) S.timer = null;
      persist();
      backTo('clientes');
      toast('Cliente excluído.');
      break;
    }
    case 'new-hours':
      push({ name: 'horasForm', clientId: id });
      break;
    case 'del-entry': {
      const e = DB.entries.find(x => x.id === id);
      if (!e || !confirm('Excluir este lançamento de horas?')) break;
      DB.entries = DB.entries.filter(x => x.id !== id);
      persist();
      render();
      toast('Lançamento excluído.');
      break;
    }
    case 'timer-start':
      startTimer(id);
      break;
    case 'timer-pause':
      pauseTimer();
      break;
    case 'timer-stop':
      stopTimer(id);
      break;
    case 'new-item':
      push({ name: 'itemForm', id: '' });
      break;
    case 'open-item':
      push({ name: 'item', id });
      break;
    case 'edit-item':
      push({ name: 'itemForm', id });
      break;
    case 'del-item': {
      const it = get.item(id);
      if (!it || !confirm(`Excluir "${it.name}" do estoque?`)) break;
      DB.items = DB.items.filter(x => x.id !== id);
      DB.moves = DB.moves.filter(m => m.itemId !== id);
      persist();
      backTo('estoque');
      toast('Item excluído.');
      break;
    }
    case 'move':
      push({ name: 'mov', id, type: btn.dataset.type });
      break;
    case 'pin-key': {
      if (S.pin.length >= 4) break;
      S.pin += btn.dataset.k;
      if (S.pin.length === 4) {
        if (S.pin === DB.settings.pin) {
          S.vault = true;
          S.pin = '';
          render();
          toast('Cofre desbloqueado.');
        } else {
          S.pin = '';
          render();
          toast('PIN incorreto. Tente novamente.');
        }
      } else {
        render();
      }
      break;
    }
    case 'pin-del':
      S.pin = S.pin.slice(0, -1);
      render();
      break;
    case 'bio':
      S.vault = true;
      render();
      toast('Biometria reconhecida (simulação).');
      break;
    case 'lock':
      S.vault = false;
      S.pin = '';
      S.shown.clear();
      render();
      break;
    case 'new-cred':
      push({ name: 'senhaForm', id: '' });
      break;
    case 'open-cred':
      push({ name: 'senha', id });
      break;
    case 'edit-cred':
      push({ name: 'senhaForm', id });
      break;
    case 'del-cred': {
      const p = get.cred(id);
      if (!p || !confirm(`Excluir a credencial "${p.service}"?`)) break;
      DB.creds = DB.creds.filter(x => x.id !== id);
      persist();
      backTo('senhas');
      toast('Credencial excluída.');
      break;
    }
    case 'toggle-show':
      if (S.shown.has(id)) S.shown.delete(id); else S.shown.add(id);
      render();
      break;
    case 'copy-pass': {
      const p = get.cred(id);
      if (p) copyText(p.password, 'Senha');
      break;
    }
    case 'copy-text':
      copyText(btn.dataset.val || '', 'Valor');
      break;
    case 'gen-pass': {
      const f = document.getElementById('passField');
      const lenEl = document.getElementById('passLen');
      if (f) {
        f.value = genPassword(Number(lenEl ? lenEl.value : 16));
        f.focus();
        toast('Senha forte gerada.');
      }
      break;
    }
    case 'filter-cred':
      S.q.credClient = id;
      render();
      break;
    case 'preview':
      push({ name: 'preview', clientId: id, month: S.month });
      break;
    case 'view-invoice':
      push({ name: 'fatura', id });
      break;
    case 'save-invoice': {
      const numberEl = document.getElementById('invoiceNumber');
      const number = numberEl && numberEl.value.trim();
      const inv = buildInvoice(id, btn.dataset.month, { number });
      persist();
      render();
      toast(`Fatura ${inv.number} salva como pendente.`);
      break;
    }
    case 'send-invoice': {
      const numberEl = document.getElementById('invoiceNumber');
      const number = numberEl && numberEl.value.trim();
      const c = get.client(id);
      const mk = btn.dataset.month;
      if (!c) break;
      if (totalFor(id, mk) <= 0) {
        toast('Não há horas ou peças neste mês para faturar.');
        break;
      }
      const inv = buildInvoice(id, mk, { number, send: true });
      persist();
      push({ name: 'enviada', invoiceId: inv.id });
      break;
    }
    case 'pay-invoice': {
      const inv = get.invoice(id);
      if (!inv) break;
      inv.status = 'pago';
      persist();
      render();
      toast('Fatura marcada como paga.');
      break;
    }
    case 'del-invoice': {
      const inv = get.invoice(id);
      if (!inv || !confirm('Excluir esta fatura do histórico?')) break;
      DB.invoices = DB.invoices.filter(x => x.id !== id);
      persist();
      backTo('faturas');
      toast('Fatura excluída.');
      break;
    }
    case 'auto-send': {
      const target = prevMonth(curMonth());
      const pend = DB.clients.filter(c => totalFor(c.id, target) > 0 && !DB.invoices.some(i => i.clientId === c.id && i.month === target && (i.status === 'enviado' || i.status === 'pago')));
      if (!pend.length) {
        toast(`Nenhuma fatura pendente em ${monthLabel(target)}.`);
        break;
      }
      if (!confirm(`Enviar ${pend.length} fatura(s) de ${monthLabel(target)} por e-mail?`)) break;
      pend.forEach(c => buildInvoice(c.id, target, { send: true }));
      persist();
      S.batch = { count: pend.length, month: target, when: nowISO() };
      render();
      toast('Envio automático concluído (simulação).');
      break;
    }
    case 'toggle-auto':
      DB.settings.autoSend = !DB.settings.autoSend;
      persist();
      render();
      toast(DB.settings.autoSend ? 'Envio automático ativado.' : 'Envio automático desativado.');
      break;
    case 'reset-data':
      if (!confirm('Restaurar os dados de exemplo? Suas alterações serão perdidas.')) break;
      DB = seed();
      persist();
      S.timer = null;
      S.vault = false;
      S.pin = '';
      S.batch = null;
      S.q = {};
      backTo('inicio');
      toast('Dados de exemplo restaurados.');
      break;
    case 'conclude':
      backTo('faturas');
      break;
    default:
      break;
  }
});

document.addEventListener('change', ev => {
  const el = ev.target;
  if (!el || !el.dataset) return;
  if (el.dataset.act === 'send-day') {
    DB.settings.sendDay = Number(el.value);
    persist();
    render();
    toast(`Envio automático configurado para o dia ${DB.settings.sendDay}.`);
  }
  if (el.dataset.act === 'filter-inv') {
    S.q.invClient = el.value;
    render();
  }
});

document.addEventListener('input', ev => {
  const el = ev.target;
  if (el && el.id === 'searchInput') {
    S.q[el.dataset.key || 'default'] = el.value;
    const host = document.getElementById('listHost');
    if (host && typeof S.listRender === 'function') host.innerHTML = S.listRender();
  }
});

document.addEventListener('submit', ev => {
  const form = ev.target.closest('form[data-form]');
  if (!form) return;
  ev.preventDefault();
  const data = Object.fromEntries(new FormData(form).entries());
  const kind = form.dataset.form;
  const id = form.dataset.id || '';
  const text = v => String(v == null ? '' : v).trim();

  if (kind === 'cliente') {
    const name = text(data.name);
    if (!name) return toast('Informe o nome do cliente.');
    const payload = {
      name,
      email: text(data.email),
      phone: text(data.phone),
      doc: text(data.doc),
      address: text(data.address),
      rate: num(data.rate),
      notes: text(data.notes)
    };
    if (id) {
      const c = get.client(id);
      if (c) Object.assign(c, payload);
    } else {
      DB.clients.push(Object.assign({ id: uid('cl') }, payload));
    }
    persist();
    S.stack.pop();
    render();
    toast('Cliente salvo.');
    return;
  }

  if (kind === 'horas') {
    const hours = num(data.hours);
    if (!id || hours <= 0) return toast('Informe as horas trabalhadas.');
    DB.entries.push({
      id: uid('entry'),
      clientId: id,
      date: text(data.date) || todayISO(),
      hours,
      description: text(data.description) || 'Serviço técnico',
      source: 'manual'
    });
    persist();
    S.stack.pop();
    render();
    toast(`${hnum(hours)} h lançadas.`);
    return;
  }

  if (kind === 'item') {
    const name = text(data.name);
    if (!name) return toast('Informe o nome do item.');
    const payload = {
      name,
      category: text(data.category) || 'Geral',
      qty: Math.max(0, Math.round(num(data.qty))),
      costPrice: num(data.costPrice),
      salePrice: num(data.salePrice),
      minQty: Math.max(0, Math.round(num(data.minQty)))
    };
    if (id) {
      const it = get.item(id);
      if (it) Object.assign(it, payload);
    } else {
      DB.items.push(Object.assign({ id: uid('it') }, payload));
    }
    persist();
    S.stack.pop();
    render();
    toast('Item salvo.');
    return;
  }

  if (kind === 'mov') {
    const it = get.item(id);
    const type = form.dataset.type === 'out' ? 'out' : 'in';
    const qty = Math.round(num(data.qty));
    if (!it || qty <= 0) return toast('Informe uma quantidade válida.');
    if (type === 'out' && qty > it.qty) return toast(`Só há ${it.qty} un em estoque.`);
    it.qty += type === 'in' ? qty : -qty;
    DB.moves.push({
      id: uid('mv'),
      itemId: it.id,
      type,
      qty,
      clientId: type === 'out' ? (text(data.clientId) || null) : null,
      date: text(data.date) || todayISO(),
      note: text(data.note)
    });
    persist();
    S.stack.pop();
    render();
    toast(`${type === 'out' ? 'Saída' : 'Entrada'} de ${qty} un registrada.`);
    return;
  }

  if (kind === 'cred') {
    const service = text(data.service);
    if (!service) return toast('Informe o serviço.');
    const payload = {
      clientId: text(data.clientId) || (DB.clients[0] ? DB.clients[0].id : ''),
      service,
      username: text(data.username),
      password: text(data.password),
      url: text(data.url),
      notes: text(data.notes)
    };
    if (id) {
      const p = get.cred(id);
      if (p) Object.assign(p, payload);
    } else {
      DB.creds.push(Object.assign({ id: uid('cr') }, payload));
    }
    persist();
    S.stack.pop();
    render();
    toast('Credencial salva no cofre.');
    return;
  }

  if (kind === 'tech') {
    DB.settings.tech = {
      name: text(data.name) || 'Técnico',
      doc: text(data.doc),
      email: text(data.email),
      phone: text(data.phone)
    };
    persist();
    render();
    toast('Dados do prestador atualizados.');
    return;
  }

  if (kind === 'pin') {
    const pin = text(data.pin);
    if (!/^\d{4}$/.test(pin)) return toast('O PIN precisa ter 4 dígitos.');
    DB.settings.pin = pin;
    persist();
    render();
    toast('PIN atualizado.');
  }
});

/* relógio do cronômetro */
setInterval(() => {
  const el = document.getElementById('timerClock');
  if (el) el.textContent = fmtClock(timerElapsed());
}, 500);

render();
