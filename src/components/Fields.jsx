// Form building blocks. Numeric fields keep the raw text the user typed (so
// "53," survives while typing) and are parsed with parseDecimal on save.
import { CURRENCIES } from '../domain/enums.js';
import { Icon } from './Icons.jsx';

/** `group` renders a div instead of a label, for chip groups (a label would
 * forward taps on its text to the first button). */
export function Field({ label, hint, error, group = false, children }) {
  const Tag = group ? 'div' : 'label';
  return (
    <Tag className="field" role={group ? 'group' : undefined} aria-label={group ? label : undefined}>
      <span className="field-label">{label}</span>
      {children}
      {hint && <span className="field-hint">{hint}</span>}
      {error && <span className="field-error">{error}</span>}
    </Tag>
  );
}

/** Text input that opens the decimal keypad on iOS. */
export function NumInput({ value, onChange, integer = false, placeholder, ...rest }) {
  return (
    <input
      className="input"
      type="text"
      inputMode={integer ? 'numeric' : 'decimal'}
      pattern={integer ? '[0-9]*' : undefined}
      autoComplete="off"
      value={value}
      placeholder={placeholder}
      onChange={(e) => onChange(e.target.value)}
      {...rest}
    />
  );
}

export function TextInput({ value, onChange, ...rest }) {
  return <input className="input" type="text" value={value} onChange={(e) => onChange(e.target.value)} {...rest} />;
}

export function TextArea({ value, onChange, ...rest }) {
  return <textarea className="input" value={value} onChange={(e) => onChange(e.target.value)} {...rest} />;
}

export function Select({ value, onChange, options, ...rest }) {
  return (
    <select className="input" value={value} onChange={(e) => onChange(e.target.value)} {...rest}>
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  );
}

export function Toggle({ label, checked, onChange }) {
  return (
    <label className="toggle">
      <span>{label}</span>
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
    </label>
  );
}

export function CurrencySelect({ value, onChange }) {
  return <Select value={value} onChange={onChange} options={CURRENCIES.map((c) => ({ value: c, label: c }))} />;
}

/**
 * Amount + currency, plus the rate to RON when the currency is not RON.
 * `value` = { amount, currency, rateToRon } as input strings.
 */
export function MoneyFields({ label, value, onChange, error }) {
  const set = (k) => (v) => onChange({ ...value, [k]: v });
  return (
    <>
      <div className="field-row">
        <Field label={label} error={error}>
          <NumInput value={value.amount} onChange={set('amount')} />
        </Field>
        <Field label="Currency">
          <CurrencySelect value={value.currency} onChange={set('currency')} />
        </Field>
      </div>
      {value.currency !== 'RON' && (
        <Field label={`Rate ${value.currency} → RON`} hint="The rate on the payment date, e.g. the BNR rate.">
          <NumInput value={value.rateToRon} onChange={set('rateToRon')} />
        </Field>
      )}
    </>
  );
}

/** Native date input with a calendar icon, and "Select date" while empty
 * (vehicle and reminder forms; styles in the Vehicle form block). */
export function DateInput({ value, onChange }) {
  return (
    <span className={value ? 'veh-date' : 'veh-date veh-date-empty'}>
      <Icon name="calendar" />
      <input className="input" type="date" value={value} onChange={(e) => onChange(e.target.value)} />
      {!value && (
        <span className="veh-date-ph" aria-hidden="true">
          Select date
        </span>
      )}
    </span>
  );
}
