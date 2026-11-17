import {valueReferenceText} from '../valueReferences.js';
import {strings} from '../strings.js';

// OpenUI adapters may wrap this controlled view; authority and source
// resolution remain in the host, not in protocol props or model-supplied values.
export function ValueReference({referenceId, bindings, unavailable = strings.valueUnavailable}) {
  const text = valueReferenceText(bindings, referenceId);
  const title = text === null ? unavailable : [bindings[referenceId].label, bindings[referenceId].context].filter(Boolean).join(' · ');
  return <span className="wulin-agent-value-reference" title={title} data-value-reference={referenceId}>{text ?? unavailable}</span>;
}
