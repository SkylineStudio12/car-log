import { useRef, useState } from 'react';
import { useData } from '../store.jsx';
import { useRoute } from '../router.js';
import { validateBackup, summarize } from '../db/backup.js';
import { exportBackup } from '../backupExport.js';
import { formatDate, formatDateTime } from '../domain/format.js';
import { ENTRY_TYPES, ENTRY_TYPE_LABELS } from '../domain/enums.js';
import { buildId } from '../sw-register.js';
import { Dialog } from '../components/Dialog.jsx';
import { Avatar } from '../components/Avatar.jsx';
import { PageHeader } from '../components/PageHeader.jsx';
import { Icon } from '../components/Icons.jsx';
import { BACKUP_MAX_AGE_DAYS, backupIsStale } from '../components/BackupBanner.jsx';
import { THEMES, getTheme, setTheme, getMelted, setMelted } from '../theme.js';
import { Field, Toggle } from '../components/Fields.jsx';
import { getApiKey, setApiKey } from '../voice/openai.js';
import { resizePhoto, AVATAR_MAX } from '../photo.js';
import { DistortionWave } from 'distortion-waves';

// Wave colour for a restored backup: the app's accent.
const WAVE_COLOR = '#efff3b';

const THEME_LABELS = { system: 'System', light: 'Light', dark: 'Dark' };

/**
 * Settings: a short page of four cards (#/settings), with the longer
 * explanations and secondary controls on sub-pages behind the chevrons
 * (#/settings/profile, /backup, /voice). One component serves them all, so
 * the restore input and its dialogs exist on every one of them.
 */
export function Settings() {
  const path = useRoute();
  const sub = path.split('/')[2] || '';
  const data = useData();
  const { settings, vehicles, entries } = data;
  const [message, setMessage] = useState(null);
  const [pending, setPending] = useState(null); // { summary, warnings, data, current } | { errors }
  const [restored, setRestored] = useState(false);
  const fileRef = useRef(null);
  const importBtn = useRef(null);
  const [keySaved, setKeySaved] = useState(() => !!getApiKey());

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

  const removeKey = () => {
    setApiKey('');
    setKeySaved(false);
  };

  const ctx = {
    settings,
    onAvatar,
    removeAvatar: () => data.saveSettings({ avatar: null }),
    onExport,
    onRestore: () => fileRef.current && fileRef.current.click(),
    keySaved,
    saveKey: (k) => {
      setApiKey(k);
      setKeySaved(true);
    },
    removeKey,
  };

  const Page = { profile: ProfilePage, backup: BackupPage, voice: VoicePage }[sub] || SettingsHome;

  return (
    <main className="screen settings">
      {Page === SettingsHome ? (
        <PageHeader back="#/" title="Settings" />
      ) : (
        <PageHeader back="/settings" title={SUB_TITLES[sub]} />
      )}

      {message && (
        <div className="banner" role="status">
          {message}
        </div>
      )}

      <Page {...ctx} />

      <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={onFile} />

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

const SUB_TITLES = { profile: 'Profile', backup: 'Backup', voice: 'Voice entry' };

/** Card head: section icon and title, a chevron when it opens a sub-page. */
function CardHead({ icon, title, href }) {
  const inner = (
    <>
      <Icon name={icon} />
      <h2 className="set-title">{title}</h2>
      {href && (
        <span className="set-chevron">
          <Icon name="chevronRight" />
        </span>
      )}
    </>
  );
  return href ? (
    <a className="set-head" href={href}>
      {inner}
    </a>
  ) : (
    <div className="set-head">{inner}</div>
  );
}

/** Change / Add photo and Remove, as pills. */
function PhotoActions({ settings, onAvatar, removeAvatar }) {
  return (
    <div className="set-photo-actions">
      <label className="btn btn-small set-pill">
        <Icon name="camera" />
        {settings.avatar ? 'Change photo' : 'Add photo'}
        <input type="file" accept="image/*" hidden onChange={onAvatar} />
      </label>
      {settings.avatar && (
        <button type="button" className="btn btn-small set-pill set-pill-danger" onClick={removeAvatar}>
          <Icon name="trash" />
          Remove
        </button>
      )}
    </div>
  );
}

/** Green check for a recent backup, an accent dot when there is none or it is old. */
function BackupStatus({ lastBackupAt, href }) {
  const ok = !backupIsStale(lastBackupAt);
  const inner = (
    <>
      <span className={ok ? 'set-badge set-badge-ok' : 'set-badge set-badge-due'} aria-hidden="true">
        {ok && <Icon name="check" />}
      </span>
      <span className="set-row-text">
        <span>{lastBackupAt ? 'Last backup' : 'No backup yet'}</span>
        <span className="set-row-sub">{lastBackupAt ? formatDateTime(lastBackupAt) : 'Export a copy to Files'}</span>
      </span>
      {href && (
        <span className="set-chevron">
          <Icon name="chevronRight" />
        </span>
      )}
    </>
  );
  return href ? (
    <a className="set-row" href={href}>
      {inner}
    </a>
  ) : (
    <div className="set-row">{inner}</div>
  );
}

function BackupButtons({ onExport, onRestore }) {
  return (
    <div className="set-btns">
      <button type="button" className="btn btn-primary" onClick={onExport}>
        <Icon name="upload" />
        Export backup
      </button>
      <button type="button" className="btn" onClick={onRestore}>
        <Icon name="download" />
        Restore
      </button>
    </div>
  );
}

function KeyRow({ keySaved, removeKey, href }) {
  if (keySaved)
    return (
      <div className="set-row">
        <span className="set-row-icon set-row-icon-ok">
          <Icon name="key" />
        </span>
        <span className="set-row-text">API key saved</span>
        <button type="button" className="set-link set-link-danger" onClick={removeKey}>
          Remove
        </button>
      </div>
    );
  return (
    <a className="set-row" href={href}>
      <span className="set-row-icon">
        <Icon name="key" />
      </span>
      <span className="set-row-text muted">No API key</span>
      <span className="set-link">Add API key</span>
    </a>
  );
}

function SettingsHome(props) {
  const { settings } = props;
  const [theme, setThemeState] = useState(getTheme);
  const [melted, setMeltedState] = useState(getMelted);
  return (
    <>
      <section className="card set-card">
        <CardHead icon="user" title="Profile" href="#/settings/profile" />
        <div className="set-profile">
          <Avatar src={settings.avatar} className="avatar-lg" />
          <PhotoActions {...props} />
        </div>
      </section>

      <section className="card set-card">
        <CardHead icon="cloud" title="Backup" />
        <BackupStatus lastBackupAt={settings.lastBackupAt} href="#/settings/backup" />
        <BackupButtons {...props} />
      </section>

      <section className="card set-card">
        <CardHead icon="voice" title="Voice entry" href="#/settings/voice" />
        <KeyRow {...props} href="#/settings/voice" />
      </section>

      <section className="card set-card">
        <CardHead icon="brush" title="Appearance" />
        <div className="segmented set-segmented" role="group" aria-label="Appearance">
          {THEMES.map((t) => (
            <button
              key={t}
              type="button"
              aria-pressed={theme === t}
              onClick={() => {
                setTheme(t);
                setThemeState(t);
              }}
            >
              {THEME_LABELS[t]}
            </button>
          ))}
        </div>
        <hr className="set-divider" />
        <div className="set-toggle">
          <Toggle
            label={
              <>
                <Icon name="layers" />
                Melted tab bar
              </>
            }
            checked={melted}
            onChange={(on) => {
              setMelted(on);
              setMeltedState(on);
            }}
          />
        </div>
      </section>

      <p className="muted small settings-version">Version {buildId()}</p>
    </>
  );
}

function ProfilePage(props) {
  return (
    <section className="card set-card set-profile-big">
      <Avatar src={props.settings.avatar} className="avatar-xl" />
      <PhotoActions {...props} />
      <p className="muted small">Shown on Home. Saved in your backups.</p>
    </section>
  );
}

function BackupPage({ settings, onExport, onRestore }) {
  return (
    <>
      <section className="card set-card">
        <BackupStatus lastBackupAt={settings.lastBackupAt} />
        <p className="muted small">
          Home reminds you when the last backup is more than {BACKUP_MAX_AGE_DAYS} days old.
        </p>
      </section>

      <section className="card set-card">
        <CardHead icon="upload" title="Export" />
        <p className="muted small">Opens the share sheet. Choose “Save to Files” and a folder in iCloud Drive.</p>
        <button type="button" className="btn btn-primary btn-block" onClick={onExport}>
          <Icon name="upload" />
          Export backup
        </button>
      </section>

      <section className="card set-card">
        <CardHead icon="download" title="Restore" />
        <p className="muted small">
          Replaces all data on this device with a backup file. You see what is in the file before anything changes.
        </p>
        <button type="button" className="btn btn-block" onClick={onRestore}>
          <Icon name="download" />
          Restore from a backup
        </button>
      </section>

      <section className="card set-card">
        <CardHead icon="info" title="What a backup holds" />
        <p className="muted small">
          Vehicles, entries, reminders, storage and your profile photo. The OpenAI API key and the appearance settings
          stay on this device only.
        </p>
      </section>
    </>
  );
}

/** OpenAI key for voice entry: kept on this device only, never in a backup. */
function VoicePage({ keySaved, saveKey, removeKey }) {
  const [value, setValue] = useState('');
  function save(e) {
    e.preventDefault();
    if (!value.trim()) return;
    saveKey(value);
    setValue('');
  }
  return (
    <>
      <section className="card set-card">
        <CardHead icon="voice" title="How it works" />
        <p className="muted small">
          Hold + and say the entry, in Romanian. Your OpenAI API key turns it into text and fills in the form for you to
          check. The recording and its text go to OpenAI.
        </p>
      </section>

      <section className="card set-card">
        <CardHead icon="key" title="OpenAI API key" />
        {keySaved ? (
          <>
            <KeyRow keySaved removeKey={removeKey} />
            <p className="muted small">Stays on this device. Not included in backups.</p>
          </>
        ) : (
          <form className="form" onSubmit={save}>
            <Field label="API key" hint="Stays on this device. Not included in backups.">
              <input
                className="input"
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
    </>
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
