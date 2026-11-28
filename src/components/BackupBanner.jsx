import { useData } from '../store.jsx';
import { formatDate } from '../domain/format.js';

export const BACKUP_MAX_AGE_DAYS = 14;

export function backupIsStale(lastBackupAt, now = Date.now()) {
  if (!lastBackupAt) return true;
  return now - Date.parse(lastBackupAt) > BACKUP_MAX_AGE_DAYS * 86400000;
}

export function BackupBanner() {
  const { settings, vehicles, entries } = useData();
  // Nothing to back up yet: no banner.
  if (!vehicles.length && !entries.length) return null;
  if (!backupIsStale(settings.lastBackupAt)) return null;
  return (
    <div className="banner banner-warning" role="status">
      <span>
        {settings.lastBackupAt
          ? `Last backup: ${formatDate(settings.lastBackupAt)}, more than ${BACKUP_MAX_AGE_DAYS} days ago.`
          : 'No backup yet.'}
      </span>
      <a className="btn btn-primary btn-small" href="#/settings">
        Backup
      </a>
    </div>
  );
}
