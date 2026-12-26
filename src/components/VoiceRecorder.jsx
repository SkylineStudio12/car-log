// Voice entry, opened by holding the + button or from its menu. A full
// screen: speak, and the entry fills in below as you go; Done, then check and
// Save, or tap a row to correct it in the form.
// Speech -> text -> draft entry (OpenAI, the user's own key). While you
// speak, a second recorder on the same microphone sends what was said so far
// every few seconds; the recording sent at the end never depends on it.
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useMicrophone } from 'voice-ring';
import { useData, useActiveVehicle } from '../store.jsx';
import { navigate } from '../router.js';
import { currentOdometer } from '../domain/odometer.js';
import { recentStations } from '../domain/refuel.js';
import { toForm, fromForm } from '../domain/entryForm.js';
import { CATEGORY_LABELS, ENTRY_TYPE_LABELS, brandLabel, typeForCategory } from '../domain/enums.js';
import { formatKm, formatNumber, parseDecimal, toInputDateTime } from '../domain/format.js';
import { getApiKey, transcribe, parseEntry } from '../voice/openai.js';
import { setDraft, applyDraft } from '../voice/draft.js';
import { NeonRing } from './NeonRing.jsx';
import { SaveButton } from './SaveButton.jsx';
import { Icon } from './Icons.jsx';

const MAX_MS = 60000;
// The first look at what was said, and the pause between looks.
const LIVE_FIRST_MS = 2500;
const LIVE_EVERY_MS = 1500;

function pickMime() {
  if (typeof MediaRecorder === 'undefined') return null;
  const types = ['audio/mp4', 'audio/webm;codecs=opus', 'audio/webm'];
  return types.find((t) => MediaRecorder.isTypeSupported?.(t)) || '';
}

const PILL = {
  starting: 'Starting',
  listening: 'Listening',
  thinking: 'Working it out',
  review: 'Check and save',
};
const STUCK = {
  error: 'That didn’t work',
  nokey: 'Voice entry needs an OpenAI key',
  novehicle: 'Add a vehicle first',
};

export function VoiceRecorder({ onClose }) {
  const data = useData();
  const { entries } = data;
  const [vehicle] = useActiveVehicle();
  // Browser voice processing on: cleaner speech for the transcription.
  const mic = useMicrophone({ constraints: {} });
  const [phase, setPhase] = useState(() => (!vehicle ? 'novehicle' : !getApiKey() ? 'nokey' : 'starting'));
  // starting | listening | thinking | review | error | nokey | novehicle
  const [message, setMessage] = useState('');
  const [heard, setHeard] = useState('');
  const [draft, setDraftState] = useState(null);
  const rec = useRef(null);
  const live = useRef(null);
  const cancelled = useRef(false);

  const own = vehicle ? entries.filter((e) => e.vehicleId === vehicle.id) : [];
  const context = () => ({
    now: toInputDateTime(),
    odometer: currentOdometer(vehicle, own),
    stations: recentStations(own).map((s) => [s.brand, s.place].filter(Boolean).join(' · ')),
  });

  async function begin() {
    setMessage('');
    setHeard('');
    setDraftState(null);
    setPhase('starting');
    const stream = await mic.start();
    if (cancelled.current) return;
    const mime = pickMime();
    if (!stream || mime == null) {
      setPhase('error');
      setMessage(stream ? 'This browser cannot record audio.' : 'Allow the microphone to log by voice.');
      return;
    }
    const chunks = [];
    const r = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
    r.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    r.onstop = () => finish(new Blob(chunks, { type: r.mimeType || mime || 'audio/webm' }));
    r.start();
    rec.current = r;
    setPhase('listening');
    listenAlong(stream, mime);
  }

  /** Fills the entry in while speaking. Anything that fails here is ignored. */
  function listenAlong(stream, mime) {
    const me = { stopped: false, timer: 0, stop: () => {} };
    live.current = me;
    try {
      const chunks = [];
      const r = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
      r.ondataavailable = (e) => e.data.size && chunks.push(e.data);
      r.start(500);
      me.stop = () => {
        me.stopped = true;
        clearTimeout(me.timer);
        if (r.state !== 'inactive') r.stop();
      };
      let sent = 0;
      let said = '';
      const look = async () => {
        if (me.stopped) return;
        try {
          if (chunks.length > sent) {
            sent = chunks.length;
            const text = await transcribe(new Blob(chunks, { type: r.mimeType || mime || 'audio/webm' }));
            if (me.stopped) return;
            if (text && text !== said) {
              said = text;
              setHeard(text);
              const d = await parseEntry(text, context());
              if (me.stopped) return;
              setDraftState(d);
            }
          }
        } catch {
          // The recording sent at the end is what counts.
        }
        if (!me.stopped) me.timer = setTimeout(look, LIVE_EVERY_MS);
      };
      me.timer = setTimeout(look, LIVE_FIRST_MS);
    } catch {
      // No second recorder in this browser: the entry fills in after Done.
    }
  }

  function stop() {
    live.current?.stop();
    if (rec.current && rec.current.state !== 'inactive') rec.current.stop();
  }

  async function finish(blob) {
    rec.current = null;
    mic.stop();
    if (cancelled.current) return;
    if (blob.size < 2000) {
      setPhase('error');
      setMessage('Nothing recorded. Hold + and speak.');
      return;
    }
    setPhase('thinking');
    try {
      const text = await transcribe(blob);
      if (cancelled.current) return;
      if (!text) throw new Error('Nothing heard. Try again.');
      setHeard(text);
      const d = await parseEntry(text, context());
      if (cancelled.current) return;
      setDraftState(d);
      setPhase('review');
    } catch (err) {
      if (cancelled.current) return;
      setPhase('error');
      setMessage(err.message || 'Something went wrong.');
    }
  }

  function shutDown() {
    cancelled.current = true;
    live.current?.stop();
    if (rec.current && rec.current.state !== 'inactive') rec.current.stop();
    mic.stop();
  }
  function cancel() {
    shutDown();
    onClose();
  }

  useEffect(() => {
    if (phase === 'starting') begin();
    return shutDown;
    // Once, on open.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (phase !== 'listening') return undefined;
    const t = setTimeout(stop, MAX_MS);
    return () => clearTimeout(t);
  }, [phase]);

  const form = draft && applyDraft(toForm(draft.type, null, currentOdometer(vehicle, own)), draft).form;

  /** Opens the entry form, filled in with what was understood. */
  function edit() {
    if (phase !== 'review') return;
    setDraft(draft, heard);
    onClose();
    navigate(`/entry/new/${draft.type}`);
  }

  const saving = useRef(false);
  async function save() {
    if (saving.current) return;
    const type = draft.type === 'cost' ? typeForCategory(form.category) : draft.type;
    const { entry, errors } = fromForm(type, form, { original: null, vehicleId: vehicle.id });
    // Something is missing or off: the form shows what.
    if (Object.keys(errors).length || (draft.type === 'cost' && entry.amount == null)) {
      edit();
      return;
    }
    saving.current = true;
    try {
      await data.saveEntry(entry);
      onClose();
    } catch (err) {
      saving.current = false;
      setPhase('error');
      setMessage(String(err?.message || err));
    }
  }

  const go = (path) => () => {
    onClose();
    navigate(path);
  };
  const stuck = STUCK[phase];

  return createPortal(
    <div className="voice" role="dialog" aria-modal="true" aria-label="Voice entry">
      <div className="voice-in">
        <div className="top-row">
          <button type="button" className="circle" aria-label="Close" onClick={cancel}>
            <Icon name="close" />
          </button>
          {PILL[phase] && (
            <span className={`voice-pill voice-pill-${phase}`} aria-live="polite">
              <i />
              {PILL[phase]}
            </span>
          )}
        </div>

        <div className="voice-ring">
          <NeonRing stream={phase === 'listening' ? mic.stream : null} busy={phase === 'thinking'} />
        </div>

        <div className="voice-said">
          {stuck ? (
            <>
              <p>{stuck}</p>
              <small>
                {phase === 'nokey' ? 'Add your key in Settings, Voice entry. It stays on this device.' : message}
              </small>
            </>
          ) : heard ? (
            <Transcript text={heard} />
          ) : (
            <>
              <p>Say what you did</p>
              <small>45 de litri la Petrom, 7,45 lei litrul, plin, 254 300 km</small>
            </>
          )}
        </div>

        <div className="voice-end">
          {!stuck && draft && <DraftCard draft={draft} form={form} onEdit={phase === 'review' ? edit : null} />}
          {phase === 'listening' && (
            <SaveButton type="button" onClick={stop}>
              Done
            </SaveButton>
          )}
          {phase === 'review' && (
            <SaveButton type="button" onClick={save}>
              Save
            </SaveButton>
          )}
          {phase === 'error' && (
            <SaveButton
              type="button"
              icon="mic"
              onClick={() => {
                cancelled.current = false;
                begin();
              }}
            >
              Try again
            </SaveButton>
          )}
          {phase === 'nokey' && (
            <SaveButton type="button" icon="key" onClick={go('/settings/voice')}>
              Add the key
            </SaveButton>
          )}
          {phase === 'novehicle' && (
            <SaveButton type="button" icon="plus" onClick={go('/vehicle/new')}>
              Add a vehicle
            </SaveButton>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}

/** What was heard, with the numbers standing out. */
function Transcript({ text }) {
  return (
    <p className={text.length > 90 ? 'voice-long' : undefined}>
      {text.split(/(\d+(?:[.,\s]\d+)*)/).map((t, i) => (i % 2 ? <b key={i}>{t}</b> : t))}
    </p>
  );
}

/** The entry as understood so far; rows appear as their values are heard. */
function DraftCard({ draft, form, onEdit }) {
  const isCost = draft.type === 'cost';
  const isRefuel = draft.type === 'refuel';
  const num = (v, max) => (parseDecimal(v) != null ? formatNumber(parseDecimal(v), max, 0) : null);
  const cur = form.money.currency;
  const total = num(form.money.amount, 2);
  const place = [form.brand && brandLabel(form.brand), form.place].filter(Boolean).join(', ');
  const odo = parseDecimal(form.odometer);
  const rows = [
    isRefuel && { icon: 'drop', label: 'Liters', value: num(form.liters, 2) },
    isRefuel && {
      icon: 'tag',
      label: 'Price per liter',
      value: form.unitPrice && `${num(form.unitPrice, 3)} ${cur}`,
    },
    isRefuel && draft.isFull === false && { icon: 'refuel', label: 'Tank', value: 'Partial' },
    draft.type !== 'note' &&
      odo != null && {
        icon: 'odometer',
        label: draft.odometer == null ? 'Odometer, last known' : 'Odometer',
        value: formatKm(odo),
        dim: draft.odometer == null,
      },
    { icon: 'pin', label: isRefuel ? 'Station' : 'Place', value: place },
    { icon: 'note', label: 'Note', value: form.notes },
  ].filter((r) => r && r.value);
  const title = isCost ? CATEGORY_LABELS[form.category] || 'Cost' : ENTRY_TYPE_LABELS[draft.type];
  const Tag = onEdit ? 'button' : 'div';
  return (
    <Tag type={onEdit ? 'button' : undefined} className="voice-card" onClick={onEdit || undefined}>
      <span className="voice-card-head">
        {title}
        {onEdit && <Icon name="edit" />}
        {total && (isCost || isRefuel) && (
          <em>
            {total} {cur}
          </em>
        )}
      </span>
      {rows.map((r) => (
        <span key={r.icon} className={`voice-row${r.dim ? ' is-dim' : ''}`}>
          <Icon name={r.icon} />
          <span>{r.label}</span>
          <b key={r.value}>{r.value}</b>
        </span>
      ))}
    </Tag>
  );
}
