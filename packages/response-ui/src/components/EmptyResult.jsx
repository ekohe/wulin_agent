import {SupportingText} from "./SupportingText.jsx";

export function EmptyResult({label, message, context, children}) {
  return <section aria-label={label} className="wulin-agent-empty-result">
    <p role="status" className="wulin-agent-empty-result__message">{message}</p>
    {context && <SupportingText>{context}</SupportingText>}
    {children}
  </section>;
}
