/* ============================================================
   Assinatura do cliente no comprovante
   ------------------------------------------------------------
   A assinatura é opcional: o comprovante pode sair sem ela. Quando o
   cliente está presente, ele assina com o dedo na tela e a assinatura
   entra no PDF.

   Registro de assinatura: junto com os traços, o app guarda um retrato
   (snapshot) do conteúdo assinado — número, mês, cliente, serviços,
   peças e valores — e um código curto calculado a partir dele. Se
   qualquer um desses dados mudar depois, o retrato não bate mais e a
   assinatura deixa de valer: ela some da tela e do PDF, e só volta com
   uma nova assinatura.

   Carregado depois de app.extras.js (último script do index.html).
   ============================================================ */

/* ---------------------- estilos ---------------------- */
(function sigStyle() {
  if (document.getElementById('sig-style')) return;
  const st = document.createElement('style');
  st.id = 'sig-style';
  st.textContent = [
    '.sig-pad-wrap{position:relative;margin-top:12px;border:1px dashed var(--border);border-radius:14px;background:var(--surface-2);overflow:hidden}',
    '.sig-pad{display:block;width:100%;height:190px;touch-action:none;cursor:crosshair}',
    '.sig-pad-hint{position:absolute;left:0;right:0;top:50%;transform:translateY(-50%);text-align:center;color:var(--muted);font-size:13px;pointer-events:none}',
    '.sig-line{height:1px;background:var(--border);margin-top:4px}',
    '.sig-box{border:1px solid var(--border);border-radius:12px;background:var(--surface-2);padding:6px;margin-top:8px}',
    '.sig-svg{width:100%;height:92px;display:block;color:var(--text)}',
    '.sig-svg path{fill:none;stroke:currentColor;stroke-width:2.4;stroke-linecap:round;stroke-linejoin:round}'
  ].join('');
  document.head.appendChild(st);
})();

/* ---------------------- o que o cliente assinou ---------------------- */

/* Só entra no retrato o que muda o documento. Pagamento, vencimento e
   data de envio ficam de fora: receber não altera o serviço assinado. */
function sigSnapshot(inv) {
  const c = typeof invoiceClient === 'function' ? invoiceClient(inv) : null;
  const d = typeof invoiceSnapshot === 'function' ? invoiceSnapshot(inv) : { hours: 0, hoursValue: 0, partsTotal: 0, total: 0 };
  return JSON.stringify({
    n: String(inv.number || ''),
    m: String(inv.month || ''),
    c: c ? String(c.name || '') + '|' + String(c.doc || '') : '',
    it: (inv.items || []).map(i => [String(i.desc || ''), String(i.date || ''),
      Math.round(num(i.minutes != null ? i.minutes : num(i.hours) * 60)), round2(num(i.value))]),
    pt: (inv.partItems || []).map(p => [String(p.name || ''), num(p.qty), round2(num(p.value))]),
    t: [round2(num(d.hours)), round2(num(d.hoursValue)), round2(num(d.partsTotal)), round2(num(d.total))]
  });
}

/* Código curto (FNV-1a) para o cliente conferir no papel. Não é senha:
   serve para mostrar que o documento mudou. */
function sigCode(texto) {
  let h = 0x811c9dc5;
  const s = String(texto || '');
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = (h + ((h << 1) + (h << 4) + (h << 7) + (h << 8) + (h << 24))) >>> 0;
  }
  return h.toString(16).toUpperCase().padStart(8, '0');
}

function sigExiste(inv) {
  return !!(inv && inv.signature && Array.isArray(inv.signature.strokes) && inv.signature.strokes.length);
}

/* true = assinatura registrada e ainda correspondente ao conteúdo atual. */
function sigValida(inv) {
  if (!sigExiste(inv)) return false;
  return inv.signature.snapshot === sigSnapshot(inv);
}

function sigDesatualizada(inv) {
  return sigExiste(inv) && !sigValida(inv);
}

function sigSvg(sig) {
  const d = sig.strokes.map(st => st.map((p, i) =>
    (i ? 'L' : 'M') + (p[0] * 1000).toFixed(1) + ' ' + (p[1] * 400).toFixed(1)).join(' ')).join(' ');
  return `<svg class="sig-svg" viewBox="0 0 1000 400" preserveAspectRatio="none" role="img" aria-label="Assinatura do cliente"><path d="${d}"/></svg>`;
}

/* ---------------------- cartão na tela do comprovante ---------------------- */
function sigCard(inv) {
  if (typeof sigValida === 'function' && sigValida(inv)) {
    const sig = inv.signature;
    return `
    <div class="card">
      <div class="section-title"><h2>Assinatura do cliente</h2></div>
      <div class="sig-box">${sigSvg(sig)}</div>
      <div class="sig-line"></div>
      <p class="hint" style="margin-top:6px">Assinado em ${fmtDateTime(sig.at)} · código ${esc(sig.code || sigCode(sig.snapshot))}</p>
      <div class="stack" style="margin-top:8px">
        <button class="btn btn-ghost" data-act="x-sig-open" data-id="${esc(inv.id)}">${ico('edit')} Assinar novamente</button>
        <button class="btn btn-ghost" data-act="x-sig-del" data-id="${esc(inv.id)}">${ico('trash')} Remover assinatura</button>
      </div>
    </div>`;
  }
  const velha = sigDesatualizada(inv);
  return `
    <div class="card">
      <div class="section-title"><h2>Assinatura do cliente</h2></div>
      ${velha
        ? `<div class="alert warn">${ico('alert')}<div><strong>Assinatura anterior não vale mais</strong><span>O comprovante mudou depois que o cliente assinou (valor, serviço ou peça). Peça a assinatura de novo para o documento voltar a valer.</span></div></div>`
        : `<p class="hint" style="margin-top:6px">Opcional. Se o cliente estiver presente, ele assina na tela e a assinatura entra no PDF. Se não estiver, é só sair: o comprovante segue sem assinatura.</p>`}
      <button class="btn btn-soft" style="margin-top:10px;width:100%" data-act="x-sig-open" data-id="${esc(inv.id)}">${ico('edit')} ${velha ? 'Assinar de novo' : 'Cliente assinou agora'}</button>
    </div>`;
}

/* Comprovante ainda não salvo: a prévia não tem documento para assinar.
   Este cartão salva o comprovante como pendente e abre a tela de assinatura. */
function sigCardPendente(c, mk) {
  return `
    <div class="card">
      <div class="section-title"><h2>Assinatura do cliente</h2></div>
      <p class="hint" style="margin-top:6px">Opcional. Se o cliente estiver presente, ele assina com o dedo na tela e a assinatura entra no PDF. Se não estiver, é só sair: o comprovante segue sem assinatura.</p>
      <button class="btn btn-soft" style="margin-top:10px;width:100%" data-act="x-sig-save-first" data-id="${esc(c.id)}" data-month="${esc(mk)}">${ico('edit')} Cliente assinou agora</button>
    </div>`;
}

/* ---------------------- tela de captura ---------------------- */
let sigStrokes = [];
let sigDrawing = false;

function sigView(invId) {
  const inv = get.invoice(invId);
  if (!inv) return shell({ title: 'Assinatura', back: true }, emptyBox('Comprovante não encontrado', ''));
  const c = (typeof invoiceClient === 'function' ? invoiceClient(inv) : null) || { name: '' };
  const tech = (DB.settings.tech || {}).name || 'Prestador de serviços';
  const content = `
    <div class="card">
      <div class="kv"><span>Comprovante</span><strong>Nº ${esc(inv.number || '—')} · ${monthLabel(inv.month)}</strong></div>
      <div class="kv"><span>Cliente</span><strong>${esc(c.name || '—')}</strong></div>
      <div class="kv"><span>Total</span><strong>${money(num(inv.total))}</strong></div>
      <p class="hint" style="margin-top:10px">Peça para o cliente assinar com o dedo. A assinatura vale para estes serviços e este valor: se algo mudar depois, ela é cancelada e precisa ser refeita.</p>
      <div class="sig-pad-wrap">
        <canvas id="sigPad" class="sig-pad" aria-label="Área de assinatura"></canvas>
        <span class="sig-pad-hint" id="sigPadHint">Assine aqui</span>
      </div>
      <div class="sig-line"></div>
      <p class="hint" style="margin-top:6px">${esc(c.name || 'Cliente')} · ${esc(tech)}</p>
    </div>
    <div class="stack">
      <button class="btn btn-primary btn-lg" data-act="x-sig-save" data-id="${esc(inv.id)}">${ico('check')} Salvar assinatura</button>
      <button class="btn btn-ghost" data-act="x-sig-clear">${ico('trash')} Limpar</button>
      <p class="hint center">Sem assinatura, o comprovante continua valendo — é só voltar.</p>
    </div>`;
  setTimeout(sigInit, 0);
  return shell({ title: 'Assinatura do cliente', subtitle: 'Opcional', back: true }, content);
}

function sigThemeColor() {
  return (typeof resolvedTheme === 'function' && resolvedTheme() === 'dark') ? '#e9eefb' : '#0f172a';
}

function sigHint(show) {
  const el = document.getElementById('sigPadHint');
  if (el) el.style.display = show ? '' : 'none';
}

function sigDraw() {
  const cv = document.getElementById('sigPad');
  if (!cv) return;
  const r = cv.getBoundingClientRect();
  const ctx = cv.getContext('2d');
  ctx.clearRect(0, 0, r.width, r.height);
  ctx.strokeStyle = sigThemeColor();
  ctx.fillStyle = ctx.strokeStyle;
  ctx.lineWidth = 2.2;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  sigStrokes.forEach(st => {
    if (!st.length) return;
    if (st.length === 1) {
      ctx.beginPath();
      ctx.arc(st[0][0] * r.width, st[0][1] * r.height, 1.2, 0, Math.PI * 2);
      ctx.fill();
      return;
    }
    ctx.beginPath();
    st.forEach((p, i) => {
      const x = p[0] * r.width;
      const y = p[1] * r.height;
      if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y);
    });
    ctx.stroke();
  });
}

function sigInit() {
  const cv = document.getElementById('sigPad');
  if (!cv || cv.dataset.ready === '1') return;
  cv.dataset.ready = '1';
  sigStrokes = [];
  sigHint(true);

  const fit = () => {
    const r = cv.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    cv.width = Math.max(1, Math.round(r.width * dpr));
    cv.height = Math.max(1, Math.round(r.height * dpr));
    const ctx = cv.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    sigDraw();
  };

  const pos = ev => {
    const r = cv.getBoundingClientRect();
    return [
      Math.min(1, Math.max(0, (ev.clientX - r.left) / Math.max(1, r.width))),
      Math.min(1, Math.max(0, (ev.clientY - r.top) / Math.max(1, r.height)))
    ];
  };

  cv.addEventListener('pointerdown', ev => {
    ev.preventDefault();
    sigDrawing = true;
    try { cv.setPointerCapture(ev.pointerId); } catch (e) {}
    const p = pos(ev);
    sigStrokes.push([p]);
    sigHint(false);
    sigDraw();
  });

  cv.addEventListener('pointermove', ev => {
    if (!sigDrawing) return;
    ev.preventDefault();
    const st = sigStrokes[sigStrokes.length - 1];
    if (!st) return;
    const p = pos(ev);
    const last = st[st.length - 1];
    if (last && Math.abs(last[0] - p[0]) < 0.002 && Math.abs(last[1] - p[1]) < 0.002) return;
    st.push(p);
    sigDraw();
  });

  const stop = () => { sigDrawing = false; sigDraw(); };
  cv.addEventListener('pointerup', stop);
  cv.addEventListener('pointercancel', stop);
  cv.addEventListener('pointerleave', () => { if (sigDrawing) stop(); });
  window.addEventListener('resize', fit);
  fit();
}

/* Guarda no máximo ~1200 pontos, arredondados: o backup fica leve e o
   desenho continua fiel. */
function sigCleanStrokes() {
  const out = [];
  let total = 0;
  sigStrokes.forEach(st => {
    const pts = st.filter((p, i) => i === 0 || Math.abs(p[0] - st[i - 1][0]) + Math.abs(p[1] - st[i - 1][1]) > 0.002);
    if (pts.length < 2) return;
    out.push(pts.map(p => [Math.round(p[0] * 1000) / 1000, Math.round(p[1] * 1000) / 1000]));
    total += pts.length;
  });
  if (total <= 1200) return out;
  const step = Math.ceil(total / 1200);
  return out.map(st => st.filter((p, i) => i % step === 0 || i === st.length - 1));
}

/* ---------------------- telas e ações ---------------------- */
if (typeof view === 'function') {
  const sigBaseView = view;
  view = function (sc) {
    if (sc && sc.name === 'assSig') return sigView(sc.id);
    return sigBaseView(sc);
  };
}

document.addEventListener('click', ev => {
  const btn = ev.target.closest('[data-act]');
  if (!btn) return;
  const act = btn.dataset.act;
  if (!act || act.indexOf('x-sig-') !== 0) return;
  const id = btn.dataset.id || '';

  switch (act) {
    case 'x-sig-save-first': {
      const mk = btn.dataset.month || '';
      const numberEl = document.getElementById('invoiceNumber');
      const number = numberEl && numberEl.value.trim();
      if (typeof saveInvoiceChanges !== 'function' || typeof buildInvoice !== 'function') break;
      const inv = saveInvoiceChanges(draft => buildInvoice(draft, id, mk, { number }));
      if (!inv) { toast('Não há serviços ou peças neste mês para salvar.'); break; }
      toast(`Comprovante ${inv.number} salvo como pendente.`);
      push({ name: 'assSig', id: inv.id });
      break;
    }
    case 'x-sig-open':
      push({ name: 'assSig', id: id });
      break;
    case 'x-sig-clear':
      sigStrokes = [];
      sigHint(true);
      sigDraw();
      break;
    case 'x-sig-save': {
      const inv = get.invoice(id);
      if (!inv) break;
      const limpos = sigCleanStrokes();
      if (!limpos.length) { toast('Peça para o cliente assinar na área antes de salvar.'); break; }
      const snap = sigSnapshot(inv);
      inv.signature = {
        at: new Date().toISOString(),
        strokes: limpos,
        snapshot: snap,
        code: sigCode(snap)
      };
      persist();
      if (S.stack.length > 1) S.stack.pop();
      render();
      toast('Assinatura registrada.');
      break;
    }
    case 'x-sig-del': {
      const inv = get.invoice(id);
      if (!inv || !inv.signature) break;
      if (!confirm('Remover a assinatura deste comprovante? O cliente terá de assinar de novo.')) break;
      delete inv.signature;
      persist();
      render();
      toast('Assinatura removida.');
      break;
    }
  }
});
