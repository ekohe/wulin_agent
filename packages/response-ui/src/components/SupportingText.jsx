// Visual hierarchy only: the host chooses content and can override the tokens.
export function SupportingText({as: Component = "p", className = "", ...props}) {
  return <Component className={`wulin-agent-supporting-text ${className}`} {...props} />;
}
