import { useEffect, useRef, useState } from 'react';
import { useData } from '../store.jsx';
import { validateBackup, summarize } from '../db/backup.js';
import { isPersisted } from '../db/db.js';
import { exportBackup } from '../backupExport.js';
import { formatDate, formatDateTime } from '../domain/format.js';
import { ENTRY_TYPES, ENTRY_TYPE_LABELS } from '../domain/enums.js';
import { buildId } from '../sw-register.js';
import { Dialog } from '../components/Dialog.jsx';
import { Avatar } from '../components/Avatar.jsx';
import { Icon } from '../components/Icons.jsx';
import { THEMES, getTheme, setTheme, getMelted, setMelted } from '../theme.js';
import { Toggle } from '../components/Fields.jsx';

const THEME_LABELS = { system: 'System', light: 'Light', dark: 'Dark' };
import { resizePhoto, AVATAR_MAX } from '../photo.js';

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

  const [theme, setThemeState] = useState(getTheme);
  const [melted, setMeltedState] = useState(getMelted);
  function chooseTheme(t) {
    setTheme(t);
    setThemeState(t);
  }

  async function onAvatar(e) {
    const file = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!file) return;
    try {
      await data.saveSettings({ avatar: await resizePhoto(file, AVATAR_MAX) });
    } catch (err) {
      setMessage(err.message);
    }
  }

  async function onExport() {
    const result = await exportBackup(data);
    if (result !== 'cancelled') setMessage(result === 'shared' ? 'Backup saved.' : 'Backup downloaded.');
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
      setPending({ errors: ['The file is not valid JSON.'] });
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
        <a className="circle" href="#/" aria-label="Home">
          <Icon name="back" />
        </a>
        <span />
      </header>
      <h1 className="screen-title">Settings</h1>

      {message && (
        <div className="banner" role="status">
          {message}
        </div>
      )}

      <h2 className="section-title">Profile</h2>
      <section className="card">
        <div className="vehicle-header">
          <Avatar src={settings.avatar} className="avatar-lg" />
          <div className="btn-row">
            <label className="btn btn-small">
              {settings.avatar ? 'Change photo' : 'Add photo'}
              <input type="file" accept="image/*" hidden onChange={onAvatar} />
            </label>
            {settings.avatar && (
              <button
                type="button"
                className="btn btn-small btn-danger"
                onClick={() => data.saveSettings({ avatar: null })}
              >
                Remove
              </button>
            )}
          </div>
        </div>
      </section>

      <h2 className="section-title">Backup</h2>
      <section className="card">
        <div>
          <div>Last backup</div>
          <div className="muted small">{settings.lastBackupAt ? formatDateTime(settings.lastBackupAt) : 'Never'}</div>
        </div>
        <button type="button" className="btn btn-primary btn-block" onClick={onExport}>
          Export backup
        </button>
        <p className="muted small">Opens the share sheet. Choose “Save to Files” and a folder in iCloud Drive.</p>
      </section>

      <h2 className="section-title">Import</h2>
      <section className="card">
        <p className="muted small">Importing replaces all data in the app with the data in the file.</p>
        <button type="button" className="btn btn-block" onClick={() => fileRef.current && fileRef.current.click()}>
          Import from file
        </button>
        <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={onFile} />
      </section>

      <h2 className="section-title">Appearance</h2>
      <section className="card">
        <div className="segmented" role="group" aria-label="Appearance">
          {THEMES.map((t) => (
            <button key={t} type="button" aria-pressed={theme === t} onClick={() => chooseTheme(t)}>
              {THEME_LABELS[t]}
            </button>
          ))}
        </div>
        <p className="muted small">System follows the iPhone's light or dark setting. Saved on this device only.</p>
        <Toggle
          label="Melted tab bar"
          checked={melted}
          onChange={(on) => {
            setMelted(on);
            setMeltedState(on);
          }}
        />
        <p className="muted small">Off shows the three tab buttons as separate circles.</p>
      </section>

      <h2 className="section-title">General</h2>
      <ul className="list">
        <li className="row">
          <span className="row-main">Base currency</span>
          <span className="muted">RON</span>
        </li>
        <li className="row">
          <span className="row-main">Persistent storage</span>
          <span className="muted">{persisted == null ? 'Unknown' : persisted ? 'Yes' : 'No'}</span>
        </li>
        <li className="row">
          <span className="row-main">Version</span>
          <span className="muted small">{buildId()}</span>
        </li>
      </ul>

      {pending && pending.errors && (
        <Dialog title="Invalid file" onClose={() => setPending(null)}>
          <ul className="small">
            {pending.errors.map((e, i) => (
              <li key={i}>{e}</li>
            ))}
          </ul>
          <button type="button" className="btn btn-block" onClick={() => setPending(null)}>
            Close
          </button>
        </Dialog>
      )}

      {pending && pending.summary && (
        <Dialog title="Confirm import" onClose={() => setPending(null)}>
          <ImportSummary summary={pending.summary} warnings={pending.warnings} fileName={pending.fileName} />
          <div className="banner banner-warning">
            All current data ({vehicles.length} vehicles, {entries.length} entries) will be deleted and replaced.
          </div>
          <div className="btn-row dialog-actions">
            <button type="button" className="btn" onClick={() => setPending(null)}>
              Cancel
            </button>
            <button type="button" className="btn btn-primary" onClick={confirmImport}>
              Import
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
        <div className="field-label">Vehicles</div>
        {summary.vehicles.map((v) => (
          <div key={v.id}>
            {v.name} {v.status === 'sold' && <span className="badge">sold</span>}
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
              <strong>Total entries</strong>
            </td>
            <td>
              <strong>{summary.entries}</strong>
            </td>
          </tr>
          <tr>
            <td>Reminders</td>
            <td>{summary.reminders}</td>
          </tr>
        </tbody>
      </table>
      {summary.from && (
        <div className="small">
          Period: {formatDate(summary.from)} – {formatDate(summary.to)}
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
