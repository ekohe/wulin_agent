import vocabulary from "./generated/vocabulary.js";

export * from "../../../../packages/response-ui/src/openui/contract-entry.js";
// This host's vocabulary: the package's components plus its own.
export {vocabulary};
export const {components, componentNamed, sourceKinds, contractLibrary} = vocabulary;
