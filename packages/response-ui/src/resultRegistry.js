// Explicit result kinds and roles cross the host boundary. Tool names, HTTP and
// approval authority stay in adapters; model output cannot register handlers.
export function createResultRegistry(definitions) {
  const types = Object.freeze(Object.fromEntries(Object.entries(definitions).map(([kind, definition]) => {
    if (!kind || typeof definition.validate !== "function" || typeof definition.toText !== "function") throw new TypeError("Result handlers need validation and export functions");
    return [kind, Object.freeze({...definition})];
  })));
  function resolve(envelope) {
    if (!envelope || typeof envelope !== "object" || Array.isArray(envelope) ||
        Object.keys(envelope).some(key => !["version", "id", "kind", "role", "payload"].includes(key)) ||
        !envelope.payload || typeof envelope.payload !== "object" || Array.isArray(envelope.payload)) throw new TypeError("Unsupported result envelope");
    const definition = typeof envelope?.kind === "string" && Object.hasOwn(types, envelope.kind) ? types[envelope.kind] : null;
    if (envelope?.version !== 1 || typeof envelope.id !== "string" || !envelope.id || !["answer", "context"].includes(envelope.role) || !definition || !definition.validate(envelope.payload)) throw new TypeError("Unsupported result envelope");
    return definition;
  }
  return Object.freeze({
    resolve,
    exportText: envelope => {
      const definition = resolve(envelope);
      if (envelope.role !== "answer") throw new TypeError("Context is not an answer export");
      return definition.toText(envelope.payload);
    },
    plan(envelopes) {
      const seen = new Set();
      for (const envelope of envelopes) {
        resolve(envelope);
        if (seen.has(envelope.id)) throw new TypeError("Result IDs must be unique within a response");
        seen.add(envelope.id);
      }
      return {answers: envelopes.filter(e => e.role === "answer"), context: envelopes.filter(e => e.role === "context")};
    },
  });
}
