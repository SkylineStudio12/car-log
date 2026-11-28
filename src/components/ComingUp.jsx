// "Coming up" on Home: reminders that are overdue or due soon.
import { useDueReminders, ReminderRows } from '../screens/Reminders.jsx';

export function ComingUp({ vehicle }) {
  const items = useDueReminders(vehicle).filter((r) => r.due.status === 'overdue' || r.due.status === 'soon');
  if (!items.length) return null;
  return (
    <section>
      <h2 className="month-header">Coming up</h2>
      <ReminderRows items={items} />
    </section>
  );
}
