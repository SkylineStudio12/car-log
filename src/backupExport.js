// One-tap backup export, shared by Settings and the Home shortcut.
// The JSON is built synchronously from in-memory data so the iOS share sheet
// opens within the tap gesture.
import { buildBackup, backupFileName } from './db/backup.js';
import { shareFile } from './share.js';
import { toIsoLocal } from './domain/format.js';

/** @returns {'shared'|'downloaded'|'cancelled'} */
export async function exportBackup(data) {
  const { vehicles, entries, reminders, storage, settings } = data;
  const now = new Date();
  const json = JSON.stringify(
    buildBackup({ vehicles, entries, reminders, storage, settings: { ...settings, lastBackupAt: toIsoLocal(now) } }, now),
    null,
    2,
  );
  const result = await shareFile(json, backupFileName(now));
  if (result !== 'cancelled') await data.saveSettings({ lastBackupAt: toIsoLocal(now) });
  return result;
}
