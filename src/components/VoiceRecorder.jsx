// Voice entry, opened by holding the + button. Records while the finger is
// down (or until Done, when the press was too short, e.g. after the mic
// permission prompt), then: speech -> text -> draft entry (OpenAI, the
// user's own key) -> the matching new-entry form, filled in for review.
// The glow along the panel's edge (voice-glow) follows the voice and turns
// into a travelling beam while GPT works.
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { VoiceBeam, useMicrophone } from 'voice-glow';
import { useData, useActiveVehicle } from '../store.jsx';
import { navigate } from '../router.js';
import { currentOdometer } from '../domain/odometer.js';
import { recentStations } from '../domain/refuel.js';
import { toInputDateTime } from '../domain/format.js';
import { getApiKey, transcribe, parseEntry } from '../voice/openai.js';
import { setDraft } from '../voice/draft.js';
import { Icon } from './Icons.jsx';

// A release this soon after the mic went live keeps recording (tap Done).
const MIN_HOLD_MS = 700;
const MAX_MS = 60000;

function pickMime() {
  if (typeof MediaRecorder === 'undefined') return null;
  const types = ['audio/mp4', 'audio/webm;codecs=opus', 'audio/webm'];
  return types.find((t) => MediaRecorder.isTypeSupported?.(t)) || '';
}

export function VoiceRecorder({ released, onClose }) {
  const { entries } = useData();
  const [vehicle] = useActiveVehicle();
  // Browser voice processing on: cleaner speech for the transcription.
  const mic = useMicrophone({ constraints: {} });
  const [phase, setPhase] = useState(() =>
    !vehicle ? 'novehicle' : !getApiKey() ? 'nokey' : 'starting',
  ); // starting | listening | thinking | error | nokey | novehicle
  const [message, setMessage] = useState('');
  const [heard, setHeard] = useState('');
  const rec = useRef(null);
  const liveSince = useRef(0);
  const cancelled = useRef(false);

  async function begin() {
    setMessage('');
    setHeard('');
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
    liveSince.current = Date.now();
    setPhase('listening');
  }

  function stop() {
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
      const own = entries.filter((e) => e.vehicleId === vehicle.id);
      const draft = await parseEntry(text, {
        now: toInputDateTime(),
        odometer: currentOdometer(vehicle, own),
        stations: recentStations(own).map((s) => [s.brand, s.place].filter(Boolean).join(' · ')),
      });
      if (cancelled.current) return;
      setDraft(draft, text);
      onClose();
      navigate(`/entry/new/${draft.type}`);
    } catch (err) {
      if (cancelled.current) return;
      setPhase('error');
      setMessage(err.message || 'Something went wrong.');
    }
  }

  function cancel() {
    cancelled.current = true;
    if (rec.current && rec.current.state !== 'inactive') rec.current.stop();
    mic.stop();
    onClose();
  }

  useEffect(() => {
    if (phase === 'starting') begin();
    return () => {
      cancelled.current = true;
      if (rec.current && rec.current.state !== 'inactive') rec.current.stop();
      mic.stop();
    };
    // Once, on open.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Released after speaking: that's the end of the note.
  useEffect(() => {
    if (released && phase === 'listening' && Date.now() - liveSince.current >= MIN_HOLD_MS) stop();
  }, [released, phase]);

  useEffect(() => {
    if (phase !== 'listening') return undefined;
    const t = setTimeout(stop, MAX_MS);
    return () => clearTimeout(t);
  }, [phase]);

  const title = {
    starting: 'Starting the microphone…',
    listening: released ? 'Listening… tap Done when finished' : 'Listening… release when done',
    thinking: 'Filling in your entry…',
    error: 'That didn’t work',
    nokey: 'Voice entry needs an OpenAI key',
    novehicle: 'Add a vehicle first',
  }[phase];

  return createPortal(
    <div className="voice-layer" role="dialog" aria-modal="true" aria-label="Voice entry">
      <div className="voice-backdrop" />
      <VoiceBeam
        className="voice-panel"
        type="mobile"
        theme="auto"
        stream={phase === 'listening' ? mic.stream : null}
        processing={phase === 'thinking'}
        active={phase === 'listening' || phase === 'thinking' || phase === 'starting'}
      >
        <div className="voice-panel-body">
          <span className={`voice-mark${phase === 'listening' ? ' voice-mark-live' : ''}`}>
            <Icon name="mic" />
          </span>
          <p className="voice-title" aria-live="polite">
            {title}
          </p>
          {phase === 'listening' && !heard && (
            <p className="muted small voice-hint">
              e.g. “45 de litri la Petrom, 7,45 lei litrul, plin, 254 300 km”
            </p>
          )}
          {heard && <p className="voice-heard">“{heard}”</p>}
          {(phase === 'error' || phase === 'nokey') && message && <p className="muted small">{message}</p>}
          {phase === 'nokey' && (
            <p className="muted small">Add your key in Settings › Voice entry. It stays on this device.</p>
          )}
          <div className="btn-row voice-actions">
            <button type="button" className="btn" onClick={cancel}>
              {phase === 'error' || phase === 'nokey' || phase === 'novehicle' ? 'Close' : 'Cancel'}
            </button>
            {phase === 'listening' && (
              <button type="button" className="btn btn-primary" onClick={stop}>
                Done
              </button>
            )}
            {phase === 'error' && (
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  cancelled.current = false;
                  begin();
                }}
              >
                Try again
              </button>
            )}
            {phase === 'nokey' && (
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  onClose();
                  navigate('/settings');
                }}
              >
                Settings
              </button>
            )}
            {phase === 'novehicle' && (
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  onClose();
                  navigate('/vehicle/new');
                }}
              >
                Add vehicle
              </button>
            )}
          </div>
        </div>
      </VoiceBeam>
    </div>,
    document.body,
  );
}
