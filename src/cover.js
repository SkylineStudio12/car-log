// What Home shows: the covered car, or the vehicle's own photo. A setting for
// this device, like the theme (theme.js), so the data and backups stay as they are.
import { useSyncExternalStore } from 'react';
import coverHome from './images/car-home.webp';
import coverDesk from './images/car-desk.webp';

export { coverHome, coverDesk };

const KEY = 'car-log:home-picture';
const listeners = new Set();
let memory = null;

export function getHomePicture() {
  try {
    return (memory ?? localStorage.getItem(KEY)) === 'photo' ? 'photo' : 'cover';
  } catch {
    return memory === 'photo' ? 'photo' : 'cover';
  }
}

export function setHomePicture(v) {
  memory = v;
  try {
    localStorage.setItem(KEY, v);
  } catch {
    /* private mode: applies for this session only */
  }
  listeners.forEach((l) => l());
}

const subscribe = (l) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

export const useHomePicture = () => useSyncExternalStore(subscribe, getHomePicture, () => 'cover');
