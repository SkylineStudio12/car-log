import { useEffect, useRef, useState } from 'react';
import { useData } from '../store.jsx';
import { buildBackup, backupFileName, validateBackup, summarize } from '../db/backup.js';
import { isPersisted } from '../db/db.js';
import { shareFile } from '../share.js';
import { formatDate, formatDateTime, toIsoLocal } from '../domain/format.js';
import { ENTRY_TYPES, ENTRY_TYPE_LABELS } from '../domain/enums.js';
import { buildId } from '../sw-register.js';
import { Dialog } from '../components/Dialog.jsx';

export function Settings() {
  const data = useData();
  const { settings, vehicles, entries, reminders } = data;
  const [message, setMessage] = useState(null);
  const [pending, setPending] = useState(null); // { summary, warnings, data } | { errors }
  const [persisted, setPersisted] = useState(null);
  const fileRef = useRef(null);

  useEffect(() => {
    isPersisted().then(setPersisted);
  }, []);

  async function exportBackup() {
    // Built synchronously from in-memory data so the share sheet opens within
    // the tap gesture.
    const now = new Date();
    const json = JSON.stringify(
      buildBackup({ vehicles, entries, reminders, settings: { ...settings, lastBackupAt: toIsoLocal(now) } }, now),
      null,
      2,
    );
    const result = await shareFile(json, backupFileName(now));
    if (result === 'cancelled') return;
    await data.saveSettings({ lastBackupAt: toIsoLocal(now) });
    setMessage(result === 'shared' ? 'Backup salvat.' : 'Backup descărcat.');
  }

  async function onFile(e) {
    const file = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!file) return;
    setMessage(null);
    let raw;
    try {
      raw = JSON.parse(await file.text());
    } catch {
      setPending({ errors: ['Fișierul nu e JSON valid.'] });
      return;
    }
    const v = validateBackup(raw);
    if (!v.ok) setPending({ errors: v.errors });
    else setPending({ summary: summarize(v.data), warnings: v.warnings, data: v.data, fileName: file.name });
  }

  async function confirmImport() {
    await data.replaceAll(pending.data);
    setPending(null);
    setMessage('Datele au fost importate.');
    location.hash = '#/';
  }

  return (
    <main className="screen">
      <header className="screen-header">
        <h1 className="screen-title">Setări</h1>
      </header>

      {message && (
        <div className="banner" role="status">
          {message}
        </div>
      )}

      <h2 className="section-title">Backup</h2>
      <section className="card">
        <div>
          <div>Ultimul backup</div>
          <div className="muted small">
            {settings.lastBackupAt ? formatDateTime(settings.lastBackupAt) : 'Niciodată'}
          </div>
        </div>
        <button type="button" className="btn btn-primary btn-block" onClick={exportBackup}>
          Exportă backup
        </button>
        <p className="muted small">
          Se deschide meniul de partajare. Alege „Salvează în Fișiere” și un dosar din iCloud Drive.
        </p>
      </section>

      <h2 className="section-title">Import</h2>
      <section className="card">
        <p className="muted small">Importul înlocuiește toate datele din aplicație cu cele din fișier.</p>
        <button type="button" className="btn btn-block" onClick={() => fileRef.current && fileRef.current.click()}>
          Importă din fișier
        </button>
        <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={onFile} />
      </section>

      <h2 className="section-title">General</h2>
      <ul className="list">
        <li className="row">
          <span className="row-main">Monedă de bază</span>
          <span className="muted">RON</span>
        </li>
        <li className="row">
          <span className="row-main">Stocare persistentă</span>
          <span className="muted">{persisted == null ? 'Necunoscut' : persisted ? 'Da' : 'Nu'}</span>
        </li>
        <li className="row">
          <span className="row-main">Versiune</span>
          <span className="muted small">{buildId()}</span>
        </li>
      </ul>

      {pending && pending.errors && (
        <Dialog title="Fișier invalid" onClose={() => setPending(null)}>
          <ul className="small">
            {pending.errors.map((e, i) => (
              <li key={i}>{e}</li>
            ))}
          </ul>
          <button type="button" className="btn btn-block" onClick={() => setPending(null)}>
            Închide
          </button>
        </Dialog>
      )}

      {pending && pending.summary && (
        <Dialog title="Confirmă importul" onClose={() => setPending(null)}>
          <ImportSummary summary={pending.summary} warnings={pending.warnings} fileName={pending.fileName} />
          <div className="banner banner-warning">
            Toate datele actuale ({vehicles.length} mașini, {entries.length} înregistrări) vor fi șterse și înlocuite.
          </div>
          <div className="btn-row dialog-actions">
            <button type="button" className="btn" onClick={() => setPending(null)}>
              Anulează
            </button>
            <button type="button" className="btn btn-primary" onClick={confirmImport}>
              Importă
            </button>
          </div>
        </Dialog>
      )}
    </main>
  );
}

function ImportSummary({ summary, warnings, fileName }) {
  return (
    <div className="form">
      <div className="muted small">{fileName}</div>
      <div>
        <div className="field-label">Mașini</div>
        {summary.vehicles.map((v) => (
          <div key={v.id}>
            {v.name} {v.status === 'sold' && <span className="badge">vândută</span>}
          </div>
        ))}
      </div>
      <table className="table">
        <tbody>
          {ENTRY_TYPES.map((t) => (
            <tr key={t}>
              <td>{ENTRY_TYPE_LABELS[t]}</td>
              <td>{summary.byType[t]}</td>
            </tr>
          ))}
          <tr>
            <td>
              <strong>Total înregistrări</strong>
            </td>
            <td>
              <strong>{summary.entries}</strong>
            </td>
          </tr>
          <tr>
            <td>Mementouri</td>
            <td>{summary.reminders}</td>
          </tr>
        </tbody>
      </table>
      {summary.from && (
        <div className="small">
          Perioadă: {formatDate(summary.from)} – {formatDate(summary.to)}
        </div>
      )}
      {warnings.length > 0 && (
        <ul className="small muted">
          {warnings.map((w, i) => (
            <li key={i}>{w}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
