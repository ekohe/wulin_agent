// A Markdown construct, not a search over decoded text. CommonMark handles
// escapes, entities and code before a reference can become an AST node.
const opening = '[[value:';
const closing = ']]';
const identifierCharacter = /^[a-zA-Z0-9_-]$/;
const identifierLimit = 80; // Version-1 reference ID grammar.

function tokenize(effects, ok, nok) {
  let prefix = 0, size = 0, suffix = 0;
  return start;
  function start(code) {
    effects.enter('trustedValueReference');
    return head(code);
  }
  function head(code) {
    if (code !== opening.charCodeAt(prefix)) return nok(code);
    effects.consume(code);
    return ++prefix === opening.length ? identifier : head;
  }
  function identifier(code) {
    if (code !== null && identifierCharacter.test(String.fromCharCode(code))) {
      if (++size > identifierLimit) return nok(code);
      effects.consume(code); return identifier;
    }
    return size ? tail(code) : nok(code);
  }
  function tail(code) {
    if (code !== closing.charCodeAt(suffix)) return nok(code);
    effects.consume(code);
    if (++suffix !== closing.length) return tail;
    effects.exit('trustedValueReference');
    return ok;
  }
}

export const valueReferenceSyntax = {text:{[opening.charCodeAt(0)]:{name:'trustedValueReference', tokenize}}};
export const valueReferenceFromMarkdown = {
  enter: {trustedValueReference(token) {
    this.enter({type:'valueReferenceToken', value:'', referenceId:''}, token);
  }},
  exit: {trustedValueReference(token) {
    const node = this.stack[this.stack.length - 1];
    node.value = this.sliceSerialize(token);
    node.referenceId = node.value.slice(opening.length, -closing.length);
    this.exit(token);
  }},
};
