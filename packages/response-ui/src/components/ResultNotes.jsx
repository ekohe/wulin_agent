import {SupportingText} from "./SupportingText.jsx";

export function ResultNotes({messages = [], renderMessage = message => message, role = "status"}) {
  const notes = [...new Set(messages.filter(message => typeof message === "string" && message.trim()))];
  if (!notes.length) return null;
  return <SupportingText as="div" role={role} className="wulin-agent-result-notes">
    {notes.map(note => <div className="wulin-agent-result-notes__message" key={note}>{renderMessage(note)}</div>)}
  </SupportingText>;
}
