/* ---------------------- backup automático no celular ---------------------- */
/* O app Android guarda uma cópia dos dados na memória do aparelho:
   - Android 10+: Download/TechGestor/backups (aparece no gerenciador de arquivos);
   - Android 7–9: pasta de documentos do próprio app.
   As cinco cópias mais recentes ficam guardadas; cada gravação apaga a mais
   antiga. Sem a ponte Android (navegador), só existe o backup manual. */

const AUTO_BACKUP_EVERY_MS = 6 * 60 * 60 * 1000;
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

function autoBackupDue() {
  const last = Number(DB.settings.lastAutoBackup) || 0;
  return !last || Date.now() - last >= AUTO_BACKUP_EVERY_MS;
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
    persist();
    S.backups = null;
  }
  return res || { ok: false, error: 'falha' };
}

function backupList() {
  if (S.backups) return S.backups;
  const bridge = backupBridge();
  if (!bridge) return [];
  try {
    const r = JSON.parse(bridge.list() || '{}');
    S.backups = r && r.ok && Array.isArray(r.files) ? r.files : [];
    if (r && r.ok && r.dir) S.backupDir = r.dir;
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
