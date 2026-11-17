import {createResponseLibrary} from "../../../../packages/response-ui/src/openui/index.js";
import vocabulary from "./generated/vocabulary.js";
import renderers from "./generated/renderers.js";
import overrides from "./generated/overrides.js";

export const uiLibrary = createResponseLibrary(overrides, {vocabulary, renderers});
