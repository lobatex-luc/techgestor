/* ============================================================
   Comprovante em PDF — gerado no próprio aparelho, sem bibliotecas
   ============================================================ */

const PDF_W = 595.28;   // A4 em pontos
const PDF_H = 841.89;
const PDF_M = 48;       // margem
const PDF_BOTTOM = 62;

/* ---------- texto para o PDF (WinAnsi / Latin-1) ---------- */
const PDF_CHARS = {
  '—': '\x97', '–': '\x96', '·': '\xB7', '’': '\x92', '‘': '\x91',
  '“': '\x93', '”': '\x94', '€': '\x80', '•': '\x95', '…': '\x85'
};
function pdfChar(ch) {
  if (PDF_CHARS[ch]) return PDF_CHARS[ch];
  const n = ch.charCodeAt(0);
  return n >= 32 && n <= 255 ? ch : '?';
}
function pdfText(v) {
  return String(v == null ? '' : v)
    .split('')
    .map(pdfChar)
    .join('')
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
}
/* largura aproximada do texto na Helvetica */
function pdfWidth(s, size, bold) {
  let w = 0;
  const str = String(s == null ? '' : s);
  for (let i = 0; i < str.length; i++) {
    const ch = str[i];
    if (ch === ' ') w += 0.28;
    else if ('iljtfrI.,:;!\'|'.indexOf(ch) >= 0) w += 0.3;
    else if ('mwMW'.indexOf(ch) >= 0) w += 0.86;
    else if (ch >= 'A' && ch <= 'Z') w += 0.67;
    else if (ch >= '0' && ch <= '9') w += 0.56;
    else w += 0.54;
  }
  return w * size * (bold ? 1.045 : 1);
}
function pdfWrap(s, maxW, size, bold) {
  const words = String(s == null ? '' : s).split(/\s+/).filter(Boolean);
  const lines = [];
  let cur = '';
  words.forEach(word => {
    const test = cur ? cur + ' ' + word : word;
    if (pdfWidth(test, size, bold) <= maxW) { cur = test; return; }
    if (cur) { lines.push(cur); cur = ''; }
    if (pdfWidth(word, size, bold) <= maxW) { cur = word; return; }
    /* palavra maior que a linha inteira (URL, código): quebra por caractere */
    let chunk = '';
    for (let i = 0; i < word.length; i++) {
      const next = chunk + word[i];
      if (chunk && pdfWidth(next, size, bold) > maxW) { lines.push(chunk); chunk = word[i]; }
      else chunk = next;
    }
    cur = chunk;
  });
  if (cur) lines.push(cur);
  return lines.length ? lines : [''];
}

/* ---------- monta o arquivo PDF ---------- */
function pdfFile(pages) {
  const n = pages.length;
  const objs = [];
  const kids = [];
  for (let i = 0; i < n; i++) kids.push(3 + i + ' 0 R');
  objs[1] = '<< /Type /Catalog /Pages 2 0 R >>';
  objs[2] = '<< /Type /Pages /Count ' + n + ' /Kids [' + kids.join(' ') + '] >>';
  const font1 = 3 + n * 2;
  const font2 = font1 + 1;
  for (let i = 0; i < n; i++) {
    const pageObj = 3 + i;
    const contentObj = 3 + n + i;
    objs[pageObj] = '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + PDF_W + ' ' + PDF_H +
      '] /Resources << /Font << /F1 ' + font1 + ' 0 R /F2 ' + font2 + ' 0 R >> >> /Contents ' + contentObj + ' 0 R >>';
    objs[contentObj] = '<< /Length ' + pages[i].length + ' >>\nstream\n' + pages[i] + '\nendstream';
  }
  objs[font1] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>';
  objs[font2] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>';
  const info = font2 + 1;
  objs[info] = '<< /Producer (TechGestor) /Title (' + pdfText('Comprovante de serviços') + ') >>';

  const total = info + 1;
  const offsets = [];
  let out = '%PDF-1.4\n%\xE2\xE3\xCF\xD3\n';
  for (let i = 1; i < total; i++) {
    offsets[i] = out.length;
    out += i + ' 0 obj\n' + objs[i] + '\nendobj\n';
  }
  const xref = out.length;
  out += 'xref\n0 ' + total + '\n0000000000 65535 f \n';
  for (let i = 1; i < total; i++) out += String(offsets[i]).padStart(10, '0') + ' 00000 n \n';
  out += 'trailer\n<< /Size ' + total + ' /Root 1 0 R /Info ' + info + ' 0 R >>\nstartxref\n' + xref + '\n%%EOF\n';

  const bytes = new Uint8Array(out.length);
  for (let i = 0; i < out.length; i++) bytes[i] = out.charCodeAt(i) & 0xff;
  return bytes;
}

/* ---------- desenha o comprovante ---------- */
function receiptPdf(inv) {
  const c = invoiceClient(inv);
  const tech = inv.tech || DB.settings.tech || {};
  const pay = inv.pay || DB.settings.pay || {};
  const R = PDF_W - PDF_M;
  const pages = [];
  let ops = [];
  let y = PDF_H - PDF_M;

  function flush() {
    pages.push(ops.join('\n'));
    ops = [];
    y = PDF_H - PDF_M;
  }
  function space(n) { y -= n; }
  function ensure(h) { if (y - h < PDF_BOTTOM) flush(); }
  function txt(s, x, size, bold, gray) {
    const g = (typeof gray === 'number' ? gray : 0).toFixed(2);
    ops.push('BT /' + (bold ? 'F2' : 'F1') + ' ' + size + ' Tf ' + g + ' g 1 0 0 1 ' +
      x.toFixed(2) + ' ' + y.toFixed(2) + ' Tm (' + pdfText(s) + ') Tj ET');
  }
  function txtR(s, xr, size, bold, gray) {
    txt(s, xr - pdfWidth(s, size, bold), size, bold, gray);
  }
  function txtC(s, size, bold, gray) {
    txt(s, (PDF_W - pdfWidth(s, size, bold)) / 2, size, bold, gray);
  }
  function paragraph(s, maxW, size, bold, gray, lead, x) {
    const left = x == null ? PDF_M : x;
    pdfWrap(s, maxW, size, bold).forEach(line => {
      ensure(lead);
      txt(line, left, size, bold, gray);
      y -= lead;
    });
  }
  function rule(gray) {
    ops.push((gray.toFixed(2)) + ' G 0.6 w ' + PDF_M + ' ' + y.toFixed(2) + ' m ' +
      R.toFixed(2) + ' ' + y.toFixed(2) + ' l S');
  }

  /* cabeçalho */
  txt('COMPROVANTE DE SERVIÇOS', PDF_M, 9, true, 0.45);
  txtR('Nº ' + (inv.number || '—'), R, 9, true, 0.45);
  space(26);
  paragraph(tech.name || 'Prestador de serviços', R - PDF_M, 19, true, 0, 23);

  const idLine = [];
  if (tech.doc) idLine.push('CNPJ/CPF ' + tech.doc);
  const contact = [tech.email, tech.phone].filter(Boolean).join('  ·  ');
  if (contact) idLine.push(contact);
  if (idLine.length) paragraph(idLine.join('  ·  '), R - PDF_M, 9.5, false, 0.4, 13);

  space(10);
  rule(0.85);
  space(26);

  /* cliente / referência, em duas colunas */
  const col = PDF_W / 2 + 6;
  const topY = y;
  txt('CLIENTE', PDF_M, 8.5, true, 0.45);
  space(14);
  paragraph(c ? c.name : '—', col - PDF_M - 14, 12, true, 0, 15);
  if (c && c.doc) paragraph('CPF/CNPJ ' + c.doc, col - PDF_M - 14, 9.5, false, 0.4, 13);
  if (c && c.address) paragraph(c.address, col - PDF_M - 14, 9.5, false, 0.4, 13);
  const leftEnd = y;

  y = topY;
  txt('REFERÊNCIA', col, 8.5, true, 0.45);
  space(14);
  paragraph('Nº ' + (inv.number || '—') + ' · ' + monthLabel(inv.month), R - col, 11, true, 0, 14, col);
  if (invoiceDueDate(inv)) paragraph('Vencimento: ' + fmtDate(invoiceDueDate(inv)), R - col, 9.5, false, 0.4, 13, col);
  paragraph(inv.sentAt ? 'Enviado em ' + fmtDateTime(inv.sentAt) : 'Documento ainda não enviado', R - col, 9.5, false, 0.4, 13, col);
  paragraph('Situação: ' + (PAY_LABEL[invoicePayStatus(inv)] || '—'), R - col, 9.5, false, 0.4, 13, col);
  y = Math.min(y, leftEnd);
  space(18);
  rule(0.88);
  space(24);

  /* serviços */
  txt('SERVIÇOS PRESTADOS', PDF_M, 8.5, true, 0.45);
  space(17);
  const items = inv.items || [];
  if (!items.length) {
    paragraph('Nenhum serviço lançado neste mês.', R - PDF_M, 10, false, 0.45, 14);
  }
  items.forEach(it => {
    const lines = pdfWrap(it.desc, R - PDF_M - 96, 10.5, true);
    ensure(16 + lines.length * 13 + 16);
    txt(lines[0], PDF_M, 10.5, true, 0);
    txtR(money(it.value), R, 10.5, true, 0);
    space(14);
    for (let i = 1; i < lines.length; i++) {
      txt(lines[i], PDF_M, 10.5, true, 0);
      space(14);
    }
    txt(fmtDate(it.date) + '  ·  ' + hnum(it.hours) + ' h × ' + money(it.rate) + (it.chamado ? '  ·  chamado ' + it.chamado : ''), PDF_M, 9, false, 0.42);
    space(16);
    if (it.visit) paragraph(it.visit, R - PDF_M, 9, false, 0.42, 13);
  });

  const partItems = inv.partItems || [];
  if (partItems.length) {
    space(6);
    txt('PEÇAS E MATERIAIS', PDF_M, 8.5, true, 0.45);
    space(17);
    partItems.forEach(p => {
      const nameLines = pdfWrap(p.name, R - PDF_M - 96, 10.5, true);
      ensure(34 + (nameLines.length - 1) * 14);
      txt(nameLines[0], PDF_M, 10.5, true, 0);
      txtR(money(p.value), R, 10.5, true, 0);
      space(14);
      for (let i = 1; i < nameLines.length; i++) {
        txt(nameLines[i], PDF_M, 10.5, true, 0);
        space(14);
      }
      txt(String(p.qty) + ' un  ·  ' + fmtDate(p.date), PDF_M, 9, false, 0.42);
      space(16);
    });
  }

  /* totais */
  ensure(150);
  space(4);
  rule(0.88);
  space(24);
  const labelX = PDF_W / 2 - 14;
  function totalLine(label, value, bold, size) {
    const s = size || 10;
    txt(label, labelX, s, bold, bold ? 0 : 0.35);
    txtR(value, R, s, bold, bold ? 0 : 0.35);
    space(s + 7);
  }
  totalLine('Total de horas', hnum(inv.hours) + ' h');
  if (inv.rate != null) totalLine('Valor da hora', money(inv.rate));
  totalLine('Serviços', money(invoiceHoursValue(inv)));
  if (num(inv.parts)) totalLine('Peças e materiais', money(inv.parts));
  space(2);
  rule(0.88);
  space(22);
  totalLine('TOTAL', money(inv.total), true, 13);

  const payStatus = invoicePayStatus(inv);
  if (payStatus === 'parcial' || payStatus === 'pago') {
    ensure(40);
    totalLine('Recebido', money(invoiceReceived(inv)));
    if (payStatus === 'parcial') totalLine('Saldo a receber', money(invoiceBalance(inv)), true);
  }
  if (payStatus === 'cancelado') {
    ensure(28);
    paragraph('Documento cancelado em ' + fmtDateTime(inv.cancelledAt)
      + (inv.cancelReason ? ' · ' + inv.cancelReason : ''), R - PDF_M, 9.5, false, 0.4, 13);
  }

  /* pagamento */
  if (pay.pix || pay.bank) {
    space(10);
    ensure(60);
    if (pay.pix) {
      txt('PIX', PDF_M, 8.5, true, 0.45);
      space(14);
      paragraph(pay.pix, R - PDF_M, 10, false, 0, 13);
    }
    if (pay.bank) {
      space(4);
      txt('DADOS BANCÁRIOS', PDF_M, 8.5, true, 0.45);
      space(14);
      paragraph(pay.bank, R - PDF_M, 10, false, 0, 13);
    }
  }

  /* assinatura do cliente: só entra quando ainda corresponde ao conteúdo */
  if (typeof sigValida === 'function' && sigValida(inv)) {
    ensure(185);
    space(18);
    rule(0.88);
    space(6);
    const boxW = 250;
    const boxH = 74;
    const top = y - 4;
    ops.push('0.15 G 1.1 w 1 J 1 j');
    inv.signature.strokes.forEach(stroke => {
      if (!stroke || stroke.length < 2) return;
      const pontos = stroke.map((p, i) =>
        (PDF_M + p[0] * boxW).toFixed(2) + ' ' + (top - p[1] * boxH).toFixed(2) + (i ? ' l' : ' m'));
      ops.push(pontos.join(' ') + ' S');
    });
    y = top - boxH - 2;
    rule(0.85);
    space(13);
    const assin = inv.signature;
    paragraph('Assinatura de ' + (c ? c.name : 'cliente') + '  ·  ' + fmtDateTime(assin.at)
      + (assin.code ? '  ·  código ' + assin.code : ''), R - PDF_M, 8.5, false, 0.45, 12);
    space(8);
  }

  /* rodapé */
  ensure(56);
  space(20);
  rule(0.9);
  space(18);
  txtC('Comprovante gerado com TechGestor', 8.5, false, 0.5);
  if (tech.email) {
    space(12);
    txtC(tech.email, 8.5, false, 0.5);
  }

  flush();
  return pdfFile(pages);
}

/* ---------- compartilhamento do arquivo ---------- */
function pdfFileName(inv) {
  const c = invoiceClient(inv);
  const slug = String(c ? c.name : 'cliente')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .toLowerCase()
    .slice(0, 30);
  return 'comprovante-' + (inv.number || 'sem-numero') + (slug ? '-' + slug : '') + '-' + inv.month + '.pdf';
}
function pdfSubject(inv) {
  const tech = inv.tech || DB.settings.tech || {};
  return 'Comprovante de serviços — ' + monthLabel(inv.month) + (tech.name ? ' · ' + tech.name : '');
}
function bytesToBase64(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 4096) {
    s += String.fromCharCode.apply(null, bytes.subarray(i, i + 4096));
  }
  return btoa(s);
}
function downloadPdf(bytes, name) {
  try {
    const blob = new Blob([bytes], { type: 'application/pdf' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    a.rel = 'noopener';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 6000);
    return true;
  } catch (e) {
    return false;
  }
}

/**
 * Envia o comprovante com o texto no corpo e o PDF anexado.
 * No APK usa a ponte AndroidShare; no navegador usa o menu de
 * compartilhamento (arquivo + texto) e, sem ele, baixa o PDF e abre o e-mail.
 */
function sendReceiptWithPdf(inv) {
  const bytes = receiptPdf(inv);
  const name = pdfFileName(inv);
  const subject = pdfSubject(inv);
  const body = receiptText(inv);

  const bridge = window.AndroidShare;
  if (bridge && typeof bridge.sharePdf === 'function') {
    try {
      if (bridge.sharePdf(bytesToBase64(bytes), name, subject, body) !== 'text') return 'android';
      toast('Seu Android não permitiu anexar aqui. Envie o texto e anexe o PDF salvo em Downloads.');
      openMailto(inv, false);
      return 'mail';
    } catch (e) {}
  }

  let file = null;
  try {
    file = new File([bytes], name, { type: 'application/pdf' });
  } catch (e) {}

  if (file && typeof navigator.share === 'function' && navigator.canShare && navigator.canShare({ files: [file] })) {
    navigator.share({ files: [file], title: subject, text: body }).catch(() => {});
    return 'share';
  }

  downloadPdf(bytes, name);
  toast('PDF salvo em Downloads. Anexe-o ao e-mail que vai abrir.');
  openMailto(inv, false);
  return 'download';
}

/* ---------- orçamento ---------- */
function budgetPdf(call) {
  const c = callClient(call);
  const tech = DB.settings.tech || {};
  const pay = DB.settings.pay || {};
  const R = PDF_W - PDF_M;
  const pages = [];
  let ops = [];
  let y = PDF_H - PDF_M;
  function flush() { pages.push(ops.join('\n')); ops = []; y = PDF_H - PDF_M; }
  function space(n) { y -= n; }
  function ensure(h) { if (y - h < PDF_BOTTOM) flush(); }
  function txt(s, x, size, bold, gray) {
    const g = (typeof gray === 'number' ? gray : 0).toFixed(2);
    ops.push('BT /' + (bold ? 'F2' : 'F1') + ' ' + size + ' Tf ' + g + ' g 1 0 0 1 ' +
      x.toFixed(2) + ' ' + y.toFixed(2) + ' Tm (' + pdfText(s) + ') Tj ET');
  }
  function txtR(s, xr, size, bold, gray) { txt(s, xr - pdfWidth(s, size, bold), size, bold, gray); }
  function txtC(s, size, bold, gray) { txt(s, (PDF_W - pdfWidth(s, size, bold)) / 2, size, bold, gray); }
  function paragraph(s, maxW, size, bold, gray, lead, x) {
    const left = x == null ? PDF_M : x;
    pdfWrap(s, maxW, size, bold).forEach(line => {
      ensure(lead);
      txt(line, left, size, bold, gray);
      y -= lead;
    });
  }
  function rule(gray) {
    ops.push(gray.toFixed(2) + ' G 0.6 w ' + PDF_M + ' ' + y.toFixed(2) + ' m ' +
      R.toFixed(2) + ' ' + y.toFixed(2) + ' l S');
  }

  txt('ORÇAMENTO', PDF_M, 9, true, 0.45);
  txtR('Nº ' + (call.number || '—'), R, 9, true, 0.45);
  space(26);
  paragraph(tech.name || 'Prestador de serviços', R - PDF_M, 19, true, 0, 23);
  const idLine = [];
  if (tech.doc) idLine.push('CNPJ/CPF ' + tech.doc);
  const contact = [tech.email, tech.phone].filter(Boolean).join('  ·  ');
  if (contact) idLine.push(contact);
  if (idLine.length) paragraph(idLine.join('  ·  '), R - PDF_M, 9.5, false, 0.4, 13);
  space(10); rule(0.85); space(26);

  const col = PDF_W / 2 + 6;
  const topY = y;
  txt('CLIENTE', PDF_M, 8.5, true, 0.45);
  space(14);
  paragraph(c ? c.name : '—', col - PDF_M - 14, 12, true, 0, 15);
  if (c && c.phone) paragraph('Telefone ' + c.phone, col - PDF_M - 14, 9.5, false, 0.4, 13);
  if (c && c.doc) paragraph('CPF/CNPJ ' + c.doc, col - PDF_M - 14, 9.5, false, 0.4, 13);
  const leftEnd = y;

  y = topY;
  txt('EQUIPAMENTO', col, 8.5, true, 0.45);
  space(14);
  paragraph(callTitle(call), R - col, 11, true, 0, 14, col);
  if (call.serial) paragraph('Série ' + call.serial, R - col, 9.5, false, 0.4, 13, col);
  paragraph('Abertura: ' + fmtDate(call.openedAt), R - col, 9.5, false, 0.4, 13, col);
  if (call.budget && call.budget.validUntil) paragraph('Válido até: ' + fmtDate(call.budget.validUntil), R - col, 9.5, false, 0.4, 13, col);
  y = Math.min(y, leftEnd);
  space(18); rule(0.88); space(24);

  if (call.defect) {
    txt('RELATO', PDF_M, 8.5, true, 0.45);
    space(15);
    paragraph(call.defect, R - PDF_M, 10, false, 0.2, 14);
    space(12);
  }
  txt('ITENS', PDF_M, 8.5, true, 0.45);
  space(17);
  const lines = (call.budget && call.budget.lines) || [];
  if (!lines.length) paragraph('Nenhum item no orçamento.', R - PDF_M, 10, false, 0.45, 14);
  lines.forEach(l => {
    const nameLines = pdfWrap(l.desc, R - PDF_M - 96, 10.5, true);
    ensure(34 + (nameLines.length - 1) * 14);
    txt(nameLines[0], PDF_M, 10.5, true, 0);
    txtR(money(lineAmount(l.price, l.qty)), R, 10.5, true, 0);
    space(14);
    for (let i = 1; i < nameLines.length; i++) { txt(nameLines[i], PDF_M, 10.5, true, 0); space(14); }
    txt((l.kind === 'part' ? 'Peça' : 'Serviço') + '  ·  ' + l.qty + ' × ' + money(l.price), PDF_M, 9, false, 0.42);
    space(16);
  });

  ensure(120);
  space(4); rule(0.88); space(22);
  txt('TOTAL DO ORÇAMENTO', PDF_W / 2 - 14, 11, false, 0.35);
  txtR(money(budgetTotal(call.budget)), R, 14, true, 0);
  space(24);
  if (call.budget && call.budget.note) {
    paragraph(call.budget.note, R - PDF_M, 9.5, false, 0.4, 13);
    space(8);
  }
  if (pay.pix) {
    ensure(50);
    txt('PIX', PDF_M, 8.5, true, 0.45);
    space(14);
    paragraph(pay.pix, R - PDF_M, 10, false, 0, 13);
  }
  if (pay.bank) {
    space(4);
    txt('DADOS BANCÁRIOS', PDF_M, 8.5, true, 0.45);
    space(14);
    paragraph(pay.bank, R - PDF_M, 10, false, 0, 13);
  }
  ensure(56);
  space(20); rule(0.9); space(18);
  txtC('Orçamento gerado com TechGestor', 8.5, false, 0.5);
  flush();
  return pdfFile(pages);
}

function budgetPdfName(call) {
  const c = callClient(call);
  const slug = String(c ? c.name : 'cliente')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-+|-+$/g, '').toLowerCase().slice(0, 30);
  return 'orcamento-' + (call.number || 'sem-numero') + (slug ? '-' + slug : '') + '.pdf';
}

function shareBudgetPdf(call) {
  const bytes = budgetPdf(call);
  const name = budgetPdfName(call);
  const subject = 'Orçamento ' + (call.number || '') + ' — ' + (DB.settings.tech.name || 'TechGestor');
  const body = budgetText(call);
  const bridge = window.AndroidShare;
  if (bridge && typeof bridge.sharePdf === 'function') {
    try {
      if (bridge.sharePdf(bytesToBase64(bytes), name, subject, body) !== 'text') return;
    } catch (e) {}
  }
  let file = null;
  try { file = new File([bytes], name, { type: 'application/pdf' }); } catch (e) {}
  if (file && typeof navigator.share === 'function' && navigator.canShare && navigator.canShare({ files: [file] })) {
    navigator.share({ files: [file], title: subject, text: body }).catch(() => {});
    return;
  }
  downloadPdf(bytes, name);
  toast('PDF do orçamento salvo em Downloads.');
}
