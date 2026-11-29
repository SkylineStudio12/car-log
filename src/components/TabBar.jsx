import { Icon } from './Icons.jsx';
import { useActiveVehicle } from '../store.jsx';

// Home · + (new refuel) · Stats. Reminders, Vehicles and Settings are
// reached from the Home top bar (bell, garage, avatar), so they count as Home.
export function TabBar({ path }) {
  const [vehicle] = useActiveVehicle();
  const canRefuel = vehicle && vehicle.status !== 'sold';
  const onStats = path.startsWith('/stats');
  const onRefuel = path === '/entry/new/refuel';
  return (
    <nav className="tabbar">
      <a href="#/" aria-current={!onStats && !onRefuel ? 'page' : undefined} aria-label="Home">
        <Icon name="home" />
        <span className="sr-only">Home</span>
      </a>
      {canRefuel ? (
        <a
          className="tab-plus"
          href="#/entry/new/refuel"
          aria-current={onRefuel ? 'page' : undefined}
          aria-label="Add refuel"
        >
          <Icon name="plus" />
          <span className="sr-only">Add refuel</span>
        </a>
      ) : (
        <span className="tab-plus" aria-disabled="true" aria-label="Add refuel (no active vehicle)">
          <Icon name="plus" />
        </span>
      )}
      <a href="#/stats" aria-current={onStats ? 'page' : undefined} aria-label="Stats">
        <Icon name="stats" />
        <span className="sr-only">Stats</span>
      </a>
    </nav>
  );
}
