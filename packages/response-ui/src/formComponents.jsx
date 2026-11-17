function Button({variant = "outline", size, className = "", type = "button", ...props}) {
  return <button type={type} className={`wulin-agent-form-button is-${variant} ${className}`} {...props} />;
}
function Input({className = "", ...props}) {
  return <input className={`wulin-agent-form-control ${className}`} {...props} />;
}
function ChoiceInput({options, onValueChange, className = "", ...props}) {
  return <select className={`wulin-agent-form-control ${className}`} {...props} onChange={event => onValueChange(event.target.value)}>
    {options.map(option => <option key={option.value} value={option.value} disabled={option.disabled}>{option.label}</option>)}
  </select>;
}
const defaults = {Button, Input, ChoiceInput, Badge: props => <span {...props} />, Surface: props => <section {...props} />};

// Design-system bindings are supplied by trusted host code, never model props.
export const formComponents = overrides => ({...defaults, ...overrides});
