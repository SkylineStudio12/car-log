import { useData, useActiveVehicle } from '../store.jsx';

/** Vehicle name, as a switcher when there is more than one vehicle. */
export function VehiclePicker() {
  const { vehicles } = useData();
  const [vehicle, setActive] = useActiveVehicle();
  if (!vehicle) return null;
  if (vehicles.length < 2) return <div className="vehicle-name">{vehicle.name}</div>;
  return (
    <select
      className="vehicle-select"
      value={vehicle.id}
      onChange={(e) => setActive(e.target.value)}
      aria-label="Alege mașina"
    >
      {vehicles.map((v) => (
        <option key={v.id} value={v.id}>
          {v.name}
          {v.status === 'sold' ? ' (vândută)' : ''}
        </option>
      ))}
    </select>
  );
}
