import {formatScalar} from './presentationFormat.js';
import {strings} from './strings.js';
import {valueReferenceSyntax, valueReferenceFromMarkdown} from './valueReferenceSyntax.js';
const decimal = value => typeof value === 'string' && /^-?\d+(?:\.\d+)?$/.test(value) && !/\s/.test(value);
const keys = (object, expected) => object && typeof object === 'object' && !Array.isArray(object) &&
  Object.keys(object).length === expected.length && expected.every(key => Object.hasOwn(object, key));

export function isValueReference(value) {
  return keys(value, ['id', 'source', 'path', 'format', 'value', 'label', 'context']) &&
    typeof value.id === 'string' && /^[a-zA-Z0-9_-]{1,80}$/.test(value.id) && !/\s/.test(value.id) &&
    keys(value.source, ['seq', 'eventType', 'resultId']) &&
    Number.isSafeInteger(value.source.seq) && value.source.seq > 0 &&
    ['result', 'operation'].includes(value.source.eventType) &&
    typeof value.source.resultId === 'string' && !!value.source.resultId &&
    typeof value.path === 'string' && value.path.startsWith('/') && !/~(?![01])/.test(value.path) &&
    value.format === 'decimal' && decimal(value.value) &&
    typeof value.label === 'string' && typeof value.context === 'string';
}
export function isValueReferenceSet(payload) {
  return keys(payload, ['version', 'references']) && payload.version === 1 &&
    Array.isArray(payload.references) && payload.references.every(isValueReference);
}

const signature = ref => JSON.stringify([ref.source.seq, ref.source.eventType, ref.source.resultId,
  ref.path, ref.format, ref.value, ref.label, ref.context]);

// No manifest means no reference syntax. Conflicting identities fail closed
// so a later manifest cannot change what an earlier reference displays.
export function referenceBindings(envelopes) {
  const manifests = (Array.isArray(envelopes) ? envelopes : []).filter(envelope => envelope?.kind === 'value_references');
  if (!manifests.length) return undefined;
  const bindings = Object.create(null), blocked = new Set();
  for (const envelope of manifests) {
    if (!keys(envelope, ['version', 'id', 'kind', 'role', 'payload']) || envelope.version !== 1 ||
        typeof envelope.id !== 'string' || !envelope.id || envelope.kind !== 'value_references' ||
        envelope.role !== 'context' || !isValueReferenceSet(envelope.payload)) continue;
    for (const reference of envelope.payload.references) {
      if (blocked.has(reference.id)) continue;
      if (Object.hasOwn(bindings, reference.id) && signature(bindings[reference.id]) !== signature(reference)) {
        delete bindings[reference.id]; blocked.add(reference.id);
      } else bindings[reference.id] = Object.freeze({...reference, source:Object.freeze({...reference.source})});
    }
  }
  return Object.freeze(bindings);
}
export function valueReferenceText(bindings, id) {
  if (!bindings || !Object.hasOwn(bindings, id) || !isValueReference(bindings[id])) return null;
  return formatScalar(bindings[id].value, {format: bindings[id].format});
}

// Parsing is enabled only by a host reference contract. Literal Markdown has
// no reference meaning when no manifest was captured for that answer.
export function valueReferenceMarkdown({bindings, unavailable = strings.valueUnavailable} = {}) {
  if (bindings == null) return;
  const data = this.data();
  (data.micromarkExtensions ||= []).push(valueReferenceSyntax);
  (data.fromMarkdownExtensions ||= []).push(valueReferenceFromMarkdown);
  return tree => {
    function visit(node, literal = false) {
      const protectedContent = literal || ['code', 'inlineCode', 'link', 'linkReference', 'image', 'imageReference', 'html', 'definition'].includes(node.type);
      if (!node.children) return;
      node.children = node.children.map(child => {
        if (child.type !== 'valueReferenceToken') { visit(child, protectedContent); return child; }
        if (protectedContent) return {type:'text', value:child.value};
        const id = child.referenceId;
        const text = valueReferenceText(bindings, id);
        const title = text === null ? unavailable : [bindings[id].label, bindings[id].context].filter(Boolean).join(' · ');
        return {type:'valueReference', data:{hName:'span', hProperties:{className:['wulin-agent-value-reference'], title, 'data-value-reference':id}},
          children:[{type:'text', value:text ?? unavailable}]};
      });
    }
    visit(tree);
  };
}
