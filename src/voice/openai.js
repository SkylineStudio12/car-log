// OpenAI calls for voice entry, made from the browser with the user's own
// API key. The key is a device setting (localStorage), never part of a
// backup, and is sent only to api.openai.com.
import { DRAFT_SCHEMA, normalizeDraft } from './draft.js';
import { BRANDS, COST_CATEGORIES } from '../domain/enums.js';

const KEY = 'car-log:openai-key';
const API = 'https://api.openai.com/v1';
export const TRANSCRIBE_MODEL = 'gpt-4o-transcribe';
export const PARSE_MODEL = 'gpt-4o-mini';

export function getApiKey() {
  try {
    return localStorage.getItem(KEY) || '';
  } catch {
    return '';
  }
}

export function setApiKey(key) {
  try {
    if (key) localStorage.setItem(KEY, key.trim());
    else localStorage.removeItem(KEY);
  } catch {
    // Private mode: nothing to keep.
  }
}

async function call(path, init) {
  const key = getApiKey();
  if (!key) throw new Error('Add your OpenAI API key in Settings.');
  let res;
  try {
    res = await fetch(`${API}${path}`, { ...init, headers: { ...init.headers, Authorization: `Bearer ${key}` } });
  } catch {
    throw new Error('No connection to OpenAI.');
  }
  if (!res.ok) {
    let msg = `OpenAI error ${res.status}.`;
    try {
      const body = await res.json();
      if (body?.error?.message) msg = body.error.message;
    } catch {
      // Keep the status message.
    }
    if (res.status === 401) msg = 'The OpenAI API key was rejected. Check it in Settings.';
    throw new Error(msg);
  }
  return res.json();
}

/** Speech (Romanian) to text. */
export async function transcribe(blob) {
  const ext = /mp4|m4a|aac/.test(blob.type) ? 'm4a' : /ogg/.test(blob.type) ? 'ogg' : 'webm';
  const form = new FormData();
  form.append('file', blob, `entry.${ext}`);
  form.append('model', TRANSCRIBE_MODEL);
  form.append('language', 'ro');
  form.append('prompt', `Plin, litri, lei pe litru, kilometri, bord. Benzinării: ${BRANDS.join(', ')}.`);
  const body = await call('/audio/transcriptions', { method: 'POST', body: form });
  return (body.text || '').trim();
}

/**
 * Text to a draft entry. `context`: { now (YYYY-MM-DDTHH:mm), odometer,
 * stations: ["Petrom · Centru", ...] }.
 */
export async function parseEntry(transcript, context) {
  const system = [
    'You turn a short spoken note (Romanian) about a car into one log entry for a car log app.',
    'type: refuel (fuel bought), cost (service, repair, insurance, tax, ITP, vignette, parts...), odometer (only a km reading), note (anything else).',
    `Now is ${context.now} local time. Resolve "azi", "ieri", "alaltăieri", weekdays and times to YYYY-MM-DDTHH:mm; null means now.`,
    context.odometer != null ? `The last known odometer is ${context.odometer} km.` : '',
    'Romanian numbers: "7,45" is 7.45; "doua sute treizeci" is 230; "254 de mii 300" is 254300.',
    '"plin" / "full" means a full tank (isFull true); "nu am făcut plinul" means false. Unspecified: null.',
    `brand: one of ${BRANDS.join(', ')}; "other" for another station; null if not said.`,
    context.stations?.length ? `Recent stations: ${context.stations.join('; ')}.` : '',
    `category for costs: one of ${COST_CATEGORIES.join(', ')}, other.`,
    'Currency is RON (lei) unless another is said. Leave out anything not said: never guess amounts.',
    'notes: only extra details worth keeping, in Romanian, else null.',
  ]
    .filter(Boolean)
    .join('\n');
  const body = await call('/chat/completions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: PARSE_MODEL,
      temperature: 0,
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: transcript },
      ],
      response_format: { type: 'json_schema', json_schema: { name: 'entry', strict: true, schema: DRAFT_SCHEMA } },
    }),
  });
  let raw = null;
  try {
    raw = JSON.parse(body.choices?.[0]?.message?.content || 'null');
  } catch {
    raw = null;
  }
  const draft = normalizeDraft(raw);
  if (!draft) throw new Error('Could not understand the entry. Try again.');
  return draft;
}
