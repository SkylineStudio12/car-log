# Car Log PWA: data model v1

Scope: v1 is local-only (IndexedDB), hosted on GitHub Pages. No backend. Backup is a JSON file exported through the iOS share sheet.

## Principles
- One `entries` table for everything that happens to a car, with a `type` field. Same shape as My Car's timeline.
- Store raw facts only. Consumption, cost/km and totals are always computed, never stored.
- Every money value keeps its original currency plus the rate to RON used at the time.
- Unknown is `null`, never `0`. My Car stored missing odometer as 0; that must not survive import.

## Vehicle
- `id`
- `name`, `make`, `model`, `year`
- `fuelType` (diesel | petrol | lpg | electric | hybrid)
- `tankCapacityL` (optional; kept from imports and backups, not asked for in the app)
- `status` (active | sold)
- `purchase`: `date`, `price`, `currency`, `rateToRon`, `odometer`, `notes`
- `sale`: `date`, `price`, `currency`, `rateToRon`, `odometer`, `odometerEstimated`, `notes`
- `valueToday` (optional): `price`, `currency`, `rateToRon`, `date`; what the owner says the car is worth now, used for the value lost in the cost per km. Ignored once sold.
- `photo` (optional, image data URL string (JPEG, or the original PNG/WebP/JPEG when already within size), max 1600 px; included in the backup as-is)
- `photoDark` (optional, same format as `photo`; shown instead of `photo` when the dark theme is active)

## Entry
Common fields:
- `id`, `vehicleId`
- `type`: refuel | service | expense | odometer | note. In the app, service and expense are entered together as a "Cost": the category decides the stored type (service categories → `service`, expense categories → `expense`; a new `other` cost is stored as `expense`, an existing one keeps its type).
- `date` (ISO 8601 with offset)
- `odometer` (nullable), `odometerEstimated` (bool)
- `amount` (nullable), `currency` (default RON), `rateToRon` (null when RON)
- `category` (service and expense only, see below)
- `brand` (refuel only, nullable): Lukoil | Petrom | OMV | MOL | Rompetrol | BP | other
- `place` (nullable, free text, normalized)
- `notes` (multiline)
- `source`: app | mycar-import

Refuel-only fields:
- `liters` (nullable), `unitPrice` (nullable)
- `isFull` (bool)
- `missedPrevious` (bool)

## Categories
Service: oil-service, tires, brakes, suspension, repair, maintenance, other
Expense: insurance, tax, itp, vignette, parts, accessories, other

## Reminder
- `id`, `vehicleId`, `title`, `category`
- `intervalKm` (nullable), `intervalMonths` (nullable)
- `lastDoneDate`, `lastDoneOdometer`: the manually entered last time. The app uses the newer of these and the newest service/expense entry of the same category on the same vehicle (its odometer, or the last known one at that date), so logging the job updates the reminder without editing it.
- Next due date and km are computed. v1 shows them in-app only, no push.

## Settings
- `baseCurrency` (RON; fixed to RON in v1 and not shown, because only `rateToRon` is stored)
- `lastBackupAt` (drives the "backup older than 14 days" banner)
- `avatar` (optional, JPEG data URL string, resized to max 256 px; shown on Home; included in the backup as-is)

## Backup file
`{ schemaVersion, exportedAt, vehicles, entries, reminders, settings }`

Current `schemaVersion`: 1.

## Computed values
- Consumption: full-to-full. Sum liters of all refuels after a full fill up to and including the next full fill, divide by km between the two full fills. Partial fills are included in the liters, never used as boundaries. A `missedPrevious` refuel breaks the chain. A refuel with unknown liters after the last full fill is ignored for consumption.
- Cost per km: (value lost + all entry amounts in RON) / (sale or current odometer − purchase odometer). Value lost is purchase − sale once sold, purchase − `valueToday` while the car is owned, or the whole purchase price when `valueToday` is not filled in.

## Device-only settings (not in the database or backups)

Kept in `localStorage` on the device; never exported:

- `car-log:theme`, `car-log:tabbar-melted`: appearance.
- `car-log:home-picture`: `cover` (the covered car, default) or `photo` (the car's own photo).
- `car-log:openai-key`: the user's own OpenAI API key for voice entry (hold +). Sent only to api.openai.com. A voice entry creates no new fields: the spoken note fills a normal new-entry form, which the user reviews and saves (`source: app`).

## Storage (schemaVersion 2)

Parts and consumables bought but not yet fitted (oil, filters, pads…), like Bike Log's shelf. IndexedDB store `storage` (DB version 2); in the backup as `storage: []`. A schemaVersion 1 backup still imports, with an empty storage.

Storage item:

- `id`, `name` (e.g. "Castrol Edge 5W-30")
- `category`: one of the cost categories, or null
- `quantity`: number left on the shelf (0 = used up; kept, listed under "Used up")
- `unit`: `pcs` | `L` | `set`
- `vehicleId`: optional, the vehicle it's meant for (null = any)
- `price`, `currency` (RON), `rateToRon`, `purchasedAt`, `place`, `notes`: optional

Entries (service/expense) gain an optional `usedFromStorage: [{ itemId, quantity }]`. Saving an entry moves each item's `quantity` by the difference between the stored entry's list and the new one, in the same transaction; deleting the entry puts it all back. Deleting a storage item removes it from the entries that used it (their costs stay).
