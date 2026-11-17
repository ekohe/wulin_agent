// Hosts supply turn lifecycle and an already validated composition. This policy
// does not inspect model text, choose charts, or execute host operations.
export function presentationState({enabled, pending, composition = null, failed = false}) {
  if (enabled && pending) return {phase: "composing", composition: null, showUncomposed: false};
  if (enabled && composition && !failed) return {phase: "composed", composition, showUncomposed: true};
  return {phase: enabled ? "fallback" : "direct", composition: null, showUncomposed: true};
}
