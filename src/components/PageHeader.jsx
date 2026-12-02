import { back as goBack } from '../router.js';
import { Icon } from './Icons.jsx';

/**
 * Page header: title with a muted subtitle under it, an optional control on
 * the right (a white pill or round buttons), and an optional round back
 * button in its own row above. `title` as a string renders the page's <h1>;
 * a node (e.g. the vehicle switcher) renders as given. `back` is an href
 * ("#/"), a click handler, or the fallback path for history back
 * ("/reminders").
 */
export function PageHeader({ title, subtitle, right, back }) {
  return (
    <header className="page-head">
      {back && (
        <div className="page-head-nav">
          {typeof back === 'string' && back.startsWith('#') ? (
            <a className="circle" href={back} aria-label="Back">
              <Icon name="back" />
            </a>
          ) : (
            <button
              type="button"
              className="circle"
              aria-label="Back"
              onClick={typeof back === 'function' ? back : () => goBack(back)}
            >
              <Icon name="back" />
            </button>
          )}
        </div>
      )}
      <div className="page-head-row">
        <div className="page-head-text">
          {typeof title === 'string' ? <h1 className="page-head-title">{title}</h1> : title}
          {subtitle != null && subtitle !== '' && <span className="page-head-sub">{subtitle}</span>}
        </div>
        {right && <div className="page-head-right">{right}</div>}
      </div>
    </header>
  );
}
