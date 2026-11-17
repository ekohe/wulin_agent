import {formComponents} from "../formComponents.jsx";

export function FormSurface({children, components, className = "", ...props}) {
  const {Surface} = formComponents(components);
  return <Surface className={`wulin-agent-form-surface ${className}`} {...props}>{children}</Surface>;
}
