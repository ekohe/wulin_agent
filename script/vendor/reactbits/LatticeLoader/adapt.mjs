import {replace} from "../../replace.mjs";

// The host label is the whole announcement; the upstream English suffix goes.
export default (code) => replace(code, "`${label}, in progress`", "label", 2);
