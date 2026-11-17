import {vocabulary} from "./contract.js";

export const {inspectProgram, inspectPresentation} = vocabulary;

// A later valid composition replaces the previous composition for this message.
// Invalid/unfinished programs never hide their original source components.
export function presentationOwner(parts = []) {
  return (
    parts.findLast(
      (p) => p.type === "tool-call" && inspectPresentation(p.result).valid,
    ) || null
  );
}
