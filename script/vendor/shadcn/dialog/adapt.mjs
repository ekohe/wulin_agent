import {replace} from "../../replace.mjs";

// Overlays mount inside the chat root, never document.body.
export default function adapt(code) {
  return 'import {usePortalContainer} from "../../theme";\n' +
    replace(code, /<DialogPortal>/g, "<DialogPortal container={usePortalContainer()}>");
}
