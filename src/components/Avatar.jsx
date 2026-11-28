import { Icon } from './Icons.jsx';

/** Round profile photo from settings.avatar, or a person icon. */
export function Avatar({ src, className = '' }) {
  return <span className={`avatar ${className}`.trim()}>{src ? <img src={src} alt="" /> : <Icon name="user" />}</span>;
}
