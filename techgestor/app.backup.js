/* ---------------------- backup automático no celular ---------------------- */
/* O app Android guarda uma cópia dos dados na memória do aparelho, uma vez por
   dia:
   - Android 10+: Download/TechGestor/backups (aparece no gerenciador de
     arquivos e continua lá se o TechGestor for desinstalado);
   - Android 7–9: a mesma pasta Download, com permissão de armazenamento; sem
     ela, cai na pasta do próprio app (essa some na desinstalação).
   As cinco cópias mais recentes ficam guardadas; cada gravação apaga a mais
   antiga. Sem a ponte Android (navegador), só existe o backup manual. */

const AUTO_BACKUP_DELAY_MS = 8000;

function backupBridge() {
  return window.AndroidBackup || null;
}

function autoBackupOn() {
  return DB.settings.autoBackup !== false && !!backupBridge();
}

function backupHasData() {
  return !!(DB.clients.length || DB.items.length || DB.entries.length
    || DB.moves.length || DB.creds.length || DB.invoices.length);
}

function backupDay(ms) {
  const d = new Date(Number(ms) || 0);
  if (isNaN(d.getTime())) return '';
  return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
}

/* Uma cópia por dia: fica devendo enquanto nenhuma cópia foi feita hoje. */
function autoBackupDue() {
  const last = Number(DB.settings.lastAutoBackup) || 0;
  return !last || backupDay(last) !== backupDay(Date.now());
}

function autoBackupName(d) {
  const x = d || new Date();
  return 'techgestor-auto-' + x.getFullYear() + pad(x.getMonth() + 1) + pad(x.getDate())
    + '-' + pad(x.getHours()) + pad(x.getMinutes()) + pad(x.getSeconds()) + '.json';
}

function backupJson() {
  return JSON.stringify({
    app: 'TechGestor',
    version: APP_VERSION,
    exportedAt: new Date().toISOString(),
    data: DB,
    timer: S.timer
  });
}

let autoBackupTimer = null;

/* Chamado por persist(): a cópia sai alguns segundos depois da última
   alteração, para não gravar um arquivo a cada tecla digitada. */
function scheduleAutoBackup() {
  if (autoBackupTimer || !autoBackupOn() || !backupHasData() || !autoBackupDue()) return;
  autoBackupTimer = setTimeout(() => {
    autoBackupTimer = null;
    runAutoBackup(false);
  }, AUTO_BACKUP_DELAY_MS);
}

/* force = true (botão "Salvar cópia agora") ignora o intervalo de 6 horas. */
function runAutoBackup(force) {
  const bridge = backupBridge();
  if (!bridge) return { ok: false, error: 'sem-ponte' };
  if (!backupHasData()) return { ok: false, error: 'sem-dados' };
  if (!force && (!autoBackupOn() || !autoBackupDue())) return { ok: false, error: 'cedo' };
  let res;
  try {
    res = JSON.parse(bridge.save(autoBackupName(), backupJson()) || '{}');
  } catch (e) {
    res = { ok: false, error: 'falha' };
  }
  if (res && res.ok) {
    DB.settings.lastAutoBackup = Date.now();
    S.backupDurable = res.durable !== false;
    persist();
    S.backups = null;
    /* Android 7–9 sem permissão de armazenamento: a cópia caiu na pasta do
       app, que a desinstalação apaga. Pede o acesso e regrava. */
    if (res.durable === false) askBackupStorage();
  }
  return res || { ok: false, error: 'falha' };
}

let storageAsked = false;

function askBackupStorage() {
  const bridge = backupBridge();
  if (!bridge || typeof bridge.askStorage !== 'function' || storageAsked) return;
  storageAsked = true;
  try {
    bridge.askStorage();
    toast('Permita o acesso aos arquivos para a cópia ficar fora do app.');
  } catch (e) {}
}

/* O Android avisa aqui depois da resposta da permissão de armazenamento. */
window.techGestorStorageResult = function (granted) {
  if (!granted) return;
  storageAsked = false;
  runAutoBackup(true);
};

/* Exporta com ou sem senha. O backup cifrado pode sair do aparelho: sem a
   senha, nem o TechGestor consegue ler o conteúdo. */
async function exportBackupWithPassword(password) {
  const base = JSON.stringify({
    app: 'TechGestor',
    version: APP_VERSION,
    exportedAt: new Date().toISOString(),
    data: DB,
    timer: S.timer
  });
  let text;
  let name;
  if (password) {
    text = JSON.stringify(await encryptBackup(base, password));
    name = 'techgestor-backup-' + todayISO() + '-cifrado.json';
  } else {
    text = JSON.stringify(JSON.parse(base), null, 2);
    name = 'techgestor-backup-' + todayISO() + '.json';
  }
  const bridge = window.AndroidShare;
  if (bridge && typeof bridge.shareFile === 'function') {
    try {
      const res = bridge.shareFile(bytesToB64(new TextEncoder().encode(text)), name, 'application/json',
        'Backup do TechGestor', 'Backup dos dados do TechGestor.');
      if (res === 'ok') {
        toast('Escolha onde salvar o backup.');
        return;
      }
    } catch (e) {}
  }
  try {
    const blob = new Blob([text], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    a.rel = 'noopener';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 6000);
    toast(password ? 'Backup cifrado gerado. Guarde a senha: sem ela não há como restaurar.' : 'Backup gerado. Guarde o arquivo em local seguro.');
  } catch (e) {
    toast('Não foi possível gerar o backup.');
  }
}

function backupList() {
  if (S.backups) return S.backups;
  const bridge = backupBridge();
  if (!bridge) return [];
  try {
    const r = JSON.parse(bridge.list() || '{}');
    S.backups = r && r.ok && Array.isArray(r.files) ? r.files : [];
    if (r && r.ok && r.dir) S.backupDir = r.dir;
    if (r && r.ok) S.backupDurable = r.durable !== false;
  } catch (e) {
    S.backups = [];
  }
  return S.backups;
}

function backupFolder() {
  backupList();
  return S.backupDir || 'Download/TechGestor/backups';
}

function fmtStamp(ms) {
  const d = new Date(Number(ms) || 0);
  if (isNaN(d.getTime())) return '—';
  return pad(d.getDate()) + '/' + pad(d.getMonth() + 1) + '/' + d.getFullYear()
    + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
}

function backupSizeLabel(bytes) {
  const n = Number(bytes) || 0;
  if (n >= 1024 * 1024) return (n / (1024 * 1024)).toFixed(1).replace('.', ',') + ' MB';
  if (n >= 1024) return Math.round(n / 1024) + ' KB';
  return n + ' B';
}

function backupPasswordView() {
  const pending = S.pendingBackup;
  if (!pending) return shell({ title: 'Backup cifrado', back: true }, emptyBox('Nenhum backup selecionado', 'Escolha o arquivo novamente.'));
  const content = `
    <div class="vault-hero" style="padding:8px 8px 0">
      <div class="vault-lock">${ico('lock')}</div>
      <h2>Backup protegido</h2>
      <p>Este arquivo foi cifrado com uma senha. Digite a mesma senha usada ao exportar.</p>
    </div>
    <form class="form" data-form="backup-open">
      ${field('Senha do backup', 'password', '', 'type="password" required autocomplete="off" placeholder="Senha usada ao exportar"')}
      <div class="form-actions">
        <button class="btn btn-primary btn-lg" type="submit">${ico('lockOpen')} Abrir backup</button>
      </div>
      <p class="hint center">Sem a senha não há como recuperar o conteúdo. O TechGestor não guarda essa senha.</p>
    </form>`;
  return shell({ title: 'Backup cifrado', subtitle: pending.fileName || '', back: true, noNav: true }, content);
}

function restoreAutoBackup(name) {
  const bridge = backupBridge();
  if (!bridge) return;
  if (!confirm('Restaurar esta cópia? Os dados atuais serão substituídos (dá para desfazer em Ajustes → Backup).')) return;
  let parsed;
  try {
    const r = JSON.parse(bridge.read(name) || '{}');
    if (!r || !r.ok) throw new Error('ler');
    parsed = JSON.parse(r.json);
  } catch (e) {
    toast('Não foi possível ler a cópia neste aparelho.');
    return;
  }
  let raw;
  try {
    raw = readBackupObject(parsed);
  } catch (e) {
    toast('Arquivo inválido. Use um backup gerado pelo TechGestor.');
    return;
  }
  applyBackup(raw, parsed.timer);
}

function removeAutoBackup(name) {
  const bridge = backupBridge();
  if (!bridge) return false;
  let ok = false;
  try {
    const r = JSON.parse(bridge.remove(name) || '{}');
    ok = !!(r && r.ok);
  } catch (e) {
    ok = false;
  }
  S.backups = null;
  return ok;
}

/* Ao abrir o app: se estiver na hora e houver dados, grava uma cópia. */
setTimeout(() => {
  if (autoBackupOn() && backupHasData() && autoBackupDue()) runAutoBackup(false);
}, 3000);
