import { Icon } from './Icons.jsx';

/** The wide accent button that ends a form: label left, a check in a dark circle right. */
export function SaveButton({ children, icon = 'check', type = 'submit', ...rest }) {
  return (
    <button type={type} className="save-btn" {...rest}>
      <span>{children}</span>
      <i>
        <Icon name={icon} />
      </i>
    </button>
  );
}
