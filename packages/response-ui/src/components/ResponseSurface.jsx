export function ResponseSurface({children, style, className = ""}) {
  return <div className={`wulin-response-ui ${className}`} style={style}>{children}</div>;
}
