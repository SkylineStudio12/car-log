import { Icon } from './Icons.jsx';

const TABS = [
  { path: '/', label: 'Acasă', icon: 'home' },
  { path: '/stats', label: 'Statistici', icon: 'stats' },
  { path: '/reminders', label: 'Mementouri', icon: 'reminders' },
  { path: '/vehicles', label: 'Mașini', icon: 'vehicles' },
  { path: '/settings', label: 'Setări', icon: 'settings' },
];

export function TabBar({ path }) {
  const active = (t) =>
    t.path === '/'
      ? path === '/' || path.startsWith('/entry')
      : path.startsWith(t.path) || path.startsWith(t.path.slice(0, -1) + '/');
  return (
    <nav className="tabbar">
      {TABS.map((t) => (
        <a key={t.path} href={'#' + t.path} aria-current={active(t) ? 'page' : undefined} aria-label={t.label}>
          <Icon name={t.icon} />
          <span className="sr-only">{t.label}</span>
        </a>
      ))}
    </nav>
  );
}
