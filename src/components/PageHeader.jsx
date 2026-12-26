import { back as goBack } from '../router.js';
import { Icon } from './Icons.jsx';

/**
 * Page header: a row with the round back button and the page's controls, the
 * large title under it, then a muted subtitle. Without `back` the controls sit
 * next to the title. `title` as a string renders the page's <h1>; a node (e.g.
 * the vehicle switcher) renders as given. `back` is an href ("#/"), a click
 * handler, or the fallback path for history back ("/reminders").
 */
export function PageHeader({ title, subtitle, right, back, backIcon = 'back' }) {
  const controls = right && <div className="page-head-right">{right}</div>;
  return (
    <header className="page-head">
      {back && (
        <div className="page-head-nav">
          {typeof back === 'string' && back.startsWith('#') ? (
            <a className="circle" href={back} aria-label="Back">
              <Icon name={backIcon} />
            </a>
          ) : (
            <button
              type="button"
              className="circle"
              aria-label={backIcon === 'close' ? 'Close' : 'Back'}
              onClick={typeof back === 'function' ? back : () => goBack(back)}
            >
              <Icon name={backIcon} />
            </button>
          )}
          {controls}
        </div>
      )}
      <div className="page-head-row">
        <div className="page-head-text">
          {typeof title === 'string' ? <h1 className="page-head-title">{title}</h1> : title}
          {subtitle != null && subtitle !== '' && <span className="page-head-sub">{subtitle}</span>}
        </div>
        {!back && controls}
      </div>
    </header>
  );
}
