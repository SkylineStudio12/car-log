// Shows `light`, or `dark` when the dark theme is active (CSS in app.css
// decides, so it follows both the device setting and the manual override).
export function ThemedImage({ light, dark, className = '', alt = '' }) {
  if (!light && !dark) return null;
  if (!dark) return <img className={className} src={light} alt={alt} />;
  if (!light) return <img className={className} src={dark} alt={alt} />;
  return (
    <>
      <img className={`${className} themed-light`.trim()} src={light} alt={alt} />
      <img className={`${className} themed-dark`.trim()} src={dark} alt={alt} />
    </>
  );
}
