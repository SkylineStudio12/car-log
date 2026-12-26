// Desktop: the navigation across the top, with every kind of entry one click away.
import { useState } from 'react';
import { Icon } from './Icons.jsx';
import { Avatar } from './Avatar.jsx';
import { VoiceRecorder } from './VoiceRecorder.jsx';
import { useData, useActiveVehicle } from '../store.jsx';
import { useDueReminders } from '../screens/Reminders.jsx';

const TABS = [
  { label: 'Overview', path: '/', on: (p) => p === '/' },
  { label: 'Log', path: '/log', on: (p) => p === '/log' || p.startsWith('/entry') },
  { label: 'Costs', path: '/stats', on: (p) => p.startsWith('/stats') },
  { label: 'Garage', path: '/vehicles', on: (p) => p.startsWith('/vehicle') || p.startsWith('/storage') },
];

export function DeskNav({ path }) {
  const { settings } = useData();
  const [vehicle] = useActiveVehicle();
  const [voice, setVoice] = useState(false);
  const due = useDueReminders(vehicle).filter((r) => r.due.status === 'overdue' || r.due.status === 'soon').length;
  const canAdd = vehicle && vehicle.status !== 'sold';
  return (
    <header className="desk-nav">
      <a className="desk-logo" href="#/">
        Car Log
      </a>
      <nav aria-label="Main">
        {TABS.map((t) => (
          <a key={t.path} href={`#${t.path}`} aria-current={t.on(path) ? 'page' : undefined}>
            {t.label}
          </a>
        ))}
      </nav>
      <div className="desk-actions">
        <a
          className="circle"
          href="#/reminders"
          aria-label={due ? `Reminders, ${due} due` : 'Reminders'}
          title="Reminders"
        >
          <Icon name="bell" />
          {due > 0 && <span className="notif-badge">{due}</span>}
        </a>
        <a className="avatar-link" href="#/settings" aria-label="Settings" title="Settings">
          <Avatar src={settings.avatar} />
        </a>
        {canAdd && (
          <>
            <a className="circle" href="#/entry/new/cost" aria-label="Add a cost" title="Cost">
              <Icon name="expense" />
            </a>
            <a className="circle" href="#/entry/new/odometer" aria-label="Add an odometer reading" title="Odometer">
              <Icon name="odometer" />
            </a>
            <button
              type="button"
              className="circle"
              aria-label="Voice entry"
              title="Voice"
              onClick={() => setVoice(true)}
            >
              <Icon name="mic" />
            </button>
            <a className="desk-refuel" href="#/entry/new/refuel">
              <Icon name="plus" />
              Refuel
            </a>
          </>
        )}
      </div>
      {voice && <VoiceRecorder onClose={() => setVoice(false)} />}
    </header>
  );
}
