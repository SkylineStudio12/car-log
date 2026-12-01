import { useRef, useState } from 'react';
import { useData } from '../store.jsx';
import { validateBackup, summarize } from '../db/backup.js';
import { exportBackup } from '../backupExport.js';
import { formatDate, formatDateTime } from '../domain/format.js';
import { ENTRY_TYPES, ENTRY_TYPE_LABELS } from '../domain/enums.js';
import { buildId } from '../sw-register.js';
import { Dialog } from '../components/Dialog.jsx';
import { Avatar } from '../components/Avatar.jsx';
import { Icon } from '../components/Icons.jsx';
import { THEMES, getTheme, setTheme, getMelted, setMelted } from '../theme.js';
import { Field, Toggle } from '../components/Fields.jsx';
import { getApiKey, setApiKey } from '../voice/openai.js';
import { DistortionWave } from 'distortion-waves';

// Wave colour for a restored backup: the app's accent.
const WAVE_COLOR = '#efff3b';

const THEME_LABELS = { system: 'System', light: 'Light', dark: 'Dark' };
import { resizePhoto, AVATAR_MAX } from '../photo.js';

export function Settings() {
  const data = useData();
  const { settings, vehicles, entries, reminders } = data;
  const [message, setMessage] = useState(null);
  const [pending, setPending] = useState(null); // { summary, warnings, data, current } | { errors }
  const [restored, setRestored] = useState(false);
  const fileRef = useRef(null);
  const importBtn = useRef(null);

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
    else
      setPending({
        summary: summarize(v.data),
        warnings: v.warnings,
        data: v.data,
        fileName: file.name,
        // Frozen, so the warning doesn't change under the wave once the data is replaced.
        current: { vehicles: vehicles.length, entries: entries.length },
      });
  }

  // Import, then a wave from the Import button turns the sheet into a receipt.
  const importing = useRef(false);
  async function confirmImport() {
    // Ignore a second tap while the data is written or the wave runs.
    if (importing.current) return;
    importing.current = true;
    await data.replaceAll(pending.data);
    setRestored(true);
  }

  function closeImport() {
    const done = restored;
    setPending(null);
    setRestored(false);
    importing.current = false;
    if (done) location.hash = '#/';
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
        <button type="button" className="btn btn-block" onClick={() => fileRef.current && fileRef.current.click()}>
          Restore from a backup
        </button>
        <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={onFile} />
      </section>

      <h2 className="section-title">Voice entry</h2>
      <VoiceKeyCard />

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
      </section>

      <p className="muted small settings-version">Version {buildId()}</p>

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
        <Dialog bare title="Confirm import" onClose={closeImport}>
          <DistortionWave
            className="dialog dialog-wave"
            role="dialog"
            aria-modal="true"
            aria-label={restored ? 'Backup restored' : 'Confirm import'}
            revealed={restored}
            source={importBtn}
            type="vertical"
            palette={WAVE_COLOR}
            revealedContent={<ImportDone summary={pending.summary} onDone={closeImport} />}
          >
            <div className="dialog-view">
              <h2 className="screen-title">Confirm import</h2>
              <ImportSummary summary={pending.summary} warnings={pending.warnings} fileName={pending.fileName} />
              <div className="banner banner-warning">
                All current data ({pending.current.vehicles} vehicles, {pending.current.entries} entries) will be
                deleted and replaced.
              </div>
              <div className="btn-row dialog-actions">
                <button type="button" className="btn" onClick={closeImport}>
                  Cancel
                </button>
                <button ref={importBtn} type="button" className="btn btn-primary" onClick={confirmImport}>
                  Import
                </button>
              </div>
            </div>
          </DistortionWave>
        </Dialog>
      )}
    </main>
  );
}

/** OpenAI key for voice entry: kept on this device only, never in a backup. */
function VoiceKeyCard() {
  const [saved, setSaved] = useState(() => !!getApiKey());
  const [value, setValue] = useState('');
  function save(e) {
    e.preventDefault();
    if (!value.trim()) return;
    setApiKey(value);
    setValue('');
    setSaved(true);
  }
  return (
    <section className="card">
      <p className="muted small">
        Hold + and say the entry, in Romanian. Your OpenAI API key turns it into text and fills in the form for you
        to check. The recording and its text go to OpenAI.
      </p>
      {saved ? (
        <div className="voice-key-row">
          <span>API key saved on this device</span>
          <button
            type="button"
            className="btn btn-small btn-danger"
            onClick={() => {
              setApiKey('');
              setSaved(false);
            }}
          >
            Remove
          </button>
        </div>
      ) : (
        <form className="form" onSubmit={save}>
          <Field label="OpenAI API key" hint="Stays on this device. Not included in backups.">
            <input
              type="password"
              autoComplete="off"
              autoCapitalize="off"
              spellCheck={false}
              placeholder="sk-…"
              value={value}
              onChange={(e) => setValue(e.target.value)}
            />
          </Field>
          <button type="submit" className="btn btn-primary btn-block" disabled={!value.trim()}>
            Save key
          </button>
        </form>
      )}
    </section>
  );
}

/** What the wave leaves behind: the restored backup at a glance. */
function ImportDone({ summary, onDone }) {
  const n = (count, one, many) => `${count} ${count === 1 ? one : many}`;
  return (
    <div className="dialog-view import-done">
      <span className="import-done-mark">
        <Icon name="check" />
      </span>
      <h2 className="screen-title">Backup restored</h2>
      <p className="muted">
        {n(summary.vehicles.length, 'vehicle', 'vehicles')} · {n(summary.entries, 'entry', 'entries')} ·{' '}
        {n(summary.reminders, 'reminder', 'reminders')}
      </p>
      {summary.from && (
        <p className="muted small">
          {formatDate(summary.from)} – {formatDate(summary.to)}
        </p>
      )}
      <div className="dialog-actions">
        <button type="button" className="btn btn-primary btn-block" onClick={onDone}>
          Done
        </button>
      </div>
    </div>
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
