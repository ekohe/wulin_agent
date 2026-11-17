import {useId, useRef, useState} from "react";

// The default accessible tab widget. A host restyles it by overriding Tabs.
export function ResponseTabs({items, label = "Response views"}) {
  const [selected, setSelected] = useState(0);
  const buttons = useRef([]);
  const id = useId();
  const active = Math.min(selected, Math.max(0, items.length - 1));
  function navigate(event, index) {
    const keys = {ArrowRight: (index + 1) % items.length, ArrowLeft: (index + items.length - 1) % items.length, Home: 0, End: items.length - 1};
    if (!Object.hasOwn(keys, event.key)) return;
    event.preventDefault();
    setSelected(keys[event.key]);
    buttons.current[keys[event.key]]?.focus();
  }
  return <div className="wulin-agent-response-tabs">
    <div role="tablist" aria-label={label}>{items.map((item, index) => <button type="button" key={index}
      ref={element => { buttons.current[index] = element; }} role="tab" id={`${id}-tab-${index}`}
      aria-controls={`${id}-panel-${index}`} aria-selected={index === active} tabIndex={index === active ? 0 : -1}
      onKeyDown={event => navigate(event, index)} onClick={() => setSelected(index)}>{item.label}</button>)}</div>
    {items.map((item, index) => <div key={index} role="tabpanel" id={`${id}-panel-${index}`}
      aria-labelledby={`${id}-tab-${index}`} tabIndex={0} hidden={index !== active}>{item.content}</div>)}
  </div>;
}
