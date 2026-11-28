#!/usr/bin/env node
// Generates test/fixtures/synthetic.json. All data is invented.
// Vehicle "veh-wagon" (sold) is hand-written: unit tests assert exact numbers
// on it. Vehicle "veh-hatch" (active) is generated to give the render gate and
// the UI a realistic timeline size.
import { writeFileSync } from 'node:fs';

const base = {
  odometerEstimated: false,
  currency: 'RON',
  rateToRon: null,
  category: null,
  brand: null,
  place: null,
  notes: null,
  source: 'app',
};
const refuel = (id, date, odometer, liters, amount, isFull, extra = {}) => ({
  ...base,
  id,
  vehicleId: 'veh-wagon',
  type: 'refuel',
  date,
  odometer,
  amount,
  liters,
  unitPrice: liters ? Math.round((amount / liters) * 1e4) / 1e4 : null,
  isFull,
  missedPrevious: false,
  ...extra,
});
const other = (id, type, date, odometer, amount, extra = {}) => ({
  ...base,
  id,
  vehicleId: 'veh-wagon',
  type,
  date,
  odometer,
  amount,
  ...extra,
});

const wagon = [
  // full -> partial -> full: 800 km, 10 + 38 = 48 L -> 6.00 L/100 km
  refuel('w-r1', '2022-01-11T10:00:00+02:00', 100010, 40, 280, true, { brand: 'Petrom', place: 'Băneasa' }),
  refuel('w-r2', '2022-01-20T10:00:00+02:00', 100400, 10, 70, false, { brand: 'Lukoil', place: 'Pipera' }),
  refuel('w-r3', '2022-01-28T10:00:00+02:00', 100810, 38, 266, true, { brand: 'Petrom', place: 'Băneasa' }),
  // full -> full: 600 km, 42 L -> 7.00
  refuel('w-r4', '2022-02-10T10:00:00+02:00', 101410, 42, 294, true, { brand: 'OMV', place: 'Pitești' }),
  // missedPrevious: breaks the chain, new chain starts here
  refuel('w-r5', '2022-03-01T10:00:00+02:00', 102000, 30, 210, true, {
    missedPrevious: true,
    brand: 'MOL',
    place: 'Sebeș',
  }),
  // full -> full: 500 km, 35 L -> 7.00
  refuel('w-r6', '2022-03-15T10:00:00+02:00', 102500, 35, 245, true, { brand: 'Petrom', place: 'Băneasa' }),
  // partial with null odometer: liters still count
  refuel('w-r7', '2022-03-20T10:00:00+02:00', null, 10, 70, false, { brand: 'other', place: 'Ungaria' }),
  // full: 1000 km, 10 + 45 = 55 L -> 5.50
  refuel('w-r8', '2022-04-01T10:00:00+03:00', 103500, 45, 315, true, { brand: 'Lukoil', place: 'Promenada' }),
  // unknown liters after the last full fill: ignored for consumption
  refuel('w-r9', '2022-04-10T10:00:00+03:00', 103900, null, 100, false, {
    unitPrice: null,
    notes: 'Lost the receipt, amount only.',
  }),

  other('w-s1', 'service', '2022-02-01T09:00:00+02:00', 101000, 800, {
    category: 'oil-service',
    place: 'Test Garage',
  }),
  other('w-s2', 'service', '2022-03-05T09:00:00+02:00', null, 200, { category: 'tires' }),
  other('w-x1', 'expense', '2022-01-15T09:00:00+02:00', null, 1500, {
    category: 'insurance',
    notes: 'Liability insurance, 12 months',
  }),
  other('w-x2', 'expense', '2022-02-15T09:00:00+02:00', null, 30, {
    category: 'vignette',
    currency: 'EUR',
    rateToRon: 5,
    place: 'Ungaria',
  }),
  other('w-o1', 'odometer', '2022-04-05T09:00:00+03:00', 103700, null),
  other('w-n1', 'note', '2022-04-15T12:00:00+03:00', 104000, null, {
    odometerEstimated: true,
    notes: 'Vehicle sold.',
  }),
];

const wagonVehicle = {
  id: 'veh-wagon',
  name: 'Test Wagon',
  make: 'Exemplu',
  model: 'Wagon 2.0',
  year: 2015,
  fuelType: 'diesel',
  tankCapacityL: 55,
  status: 'sold',
  purchase: {
    date: '2022-01-10T00:00:00+02:00',
    price: 50000,
    currency: 'RON',
    rateToRon: null,
    odometer: 100000,
    notes: 'Bought for testing.',
  },
  sale: {
    date: '2022-04-15T12:00:00+03:00',
    price: 8000,
    currency: 'EUR',
    rateToRon: 5,
    odometer: 104000,
    odometerEstimated: true,
    notes: null,
  },
};

// Deterministic generator for the active vehicle.
let seed = 42;
const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
const hatch = [];
const places = [
  ['Petrom', 'Centru'],
  ['Lukoil', 'Promenada'],
  ['OMV', 'Pipera'],
  ['MOL', 'Ploiești'],
  ['Rompetrol', 'Brașov'],
];
let odo = 30000;
let t = Date.parse('2024-03-01T08:00:00Z');
for (let i = 0; i < 48; i++) {
  t += (6 + Math.floor(rnd() * 10)) * 86400000;
  odo += 350 + Math.floor(rnd() * 300);
  const full = rnd() > 0.15;
  const liters = Math.round((full ? 30 + rnd() * 15 : 10 + rnd() * 10) * 100) / 100;
  const unitPrice = Math.round((6.8 + rnd() * 1.2) * 100) / 100;
  const [brand, place] = places[Math.floor(rnd() * places.length)];
  const date = new Date(t).toISOString().slice(0, 19) + '+02:00';
  hatch.push({
    ...base,
    id: `h-r${i}`,
    vehicleId: 'veh-hatch',
    type: 'refuel',
    date,
    odometer: odo,
    amount: Math.round(liters * unitPrice * 100) / 100,
    liters,
    unitPrice,
    isFull: full,
    missedPrevious: false,
    brand,
    place,
  });
  if (i % 8 === 4)
    hatch.push({
      ...base,
      id: `h-s${i}`,
      vehicleId: 'veh-hatch',
      type: 'service',
      date,
      odometer: odo,
      amount: 400 + Math.round(rnd() * 800),
      category: i % 16 === 4 ? 'oil-service' : 'tires',
      place: 'Test Garage',
    });
  if (i % 12 === 6)
    hatch.push({
      ...base,
      id: `h-x${i}`,
      vehicleId: 'veh-hatch',
      type: 'expense',
      date,
      odometer: null,
      amount: 900 + Math.round(rnd() * 600),
      category: 'insurance',
    });
}
const hatchVehicle = {
  id: 'veh-hatch',
  name: 'Test Hatch',
  make: 'Exemplu',
  model: 'Hatch 1.5',
  year: 2020,
  fuelType: 'petrol',
  tankCapacityL: 45,
  status: 'active',
  purchase: {
    date: '2024-02-20T00:00:00+02:00',
    price: 15000,
    currency: 'EUR',
    rateToRon: 4.97,
    odometer: 29800,
    notes: null,
  },
  sale: null,
};

const reminders = [
  {
    id: 'rem-oil',
    vehicleId: 'veh-hatch',
    title: 'Oil service',
    category: 'oil-service',
    intervalKm: 15000,
    intervalMonths: 12,
    lastDoneDate: '2025-06-01T00:00:00+03:00',
    lastDoneOdometer: 42000,
  },
  {
    id: 'rem-rca',
    vehicleId: 'veh-hatch',
    title: 'Insurance',
    category: 'insurance',
    intervalKm: null,
    intervalMonths: 12,
    lastDoneDate: '2025-12-15T00:00:00+02:00',
    lastDoneOdometer: null,
  },
];

const out = {
  schemaVersion: 1,
  exportedAt: '2026-01-01T12:00:00+02:00',
  vehicles: [hatchVehicle, wagonVehicle],
  entries: [...wagon, ...hatch].sort((a, b) => Date.parse(a.date) - Date.parse(b.date)),
  reminders,
  settings: { baseCurrency: 'RON', lastBackupAt: null },
};
writeFileSync(new URL('./synthetic.json', import.meta.url), JSON.stringify(out, null, 2) + '\n');
console.log(`synthetic.json: ${out.entries.length} entries`);
