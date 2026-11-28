/* ============================================================
   Envio do comprovante com PDF anexado + barra inferior fixa
   Carregado depois de app.acoes.js
   ============================================================ */

/* Ao abrir o e-mail do comprovante, gera o PDF e compartilha o arquivo
   junto com o texto: o aplicativo de e-mail já abre com o anexo pronto. */
openMail = function (inv, withCopy) {
  sendReceiptWithPdf(inv, withCopy);
};

/* ---- barra inferior: fixa no rodapé, sobe só o necessário com o teclado ---- */
function syncBottomBar() {
  const vv = window.visualViewport;
  const root = document.documentElement;
  if (!vv) {
    root.style.setProperty('--kb', '0px');
    return;
  }
  const layout = root.clientHeight || window.innerHeight;
  const hidden = Math.max(0, Math.round(layout - vv.height - vv.offsetTop));
  root.style.setProperty('--kb', hidden > 24 ? hidden + 'px' : '0px');
}
if (window.visualViewport) {
  window.visualViewport.addEventListener('resize', syncBottomBar);
  window.visualViewport.addEventListener('scroll', syncBottomBar);
}
window.addEventListener('resize', syncBottomBar);
window.addEventListener('orientationchange', () => setTimeout(syncBottomBar, 250));
syncBottomBar();
