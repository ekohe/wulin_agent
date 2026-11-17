import {strings, useIsStreaming} from "../../kit.jsx";

// The host supplies the editor; this view only holds it back while streaming.
export default function DraftEditor({Host, ...args}) {
  return useIsStreaming() ? <p role="status">{strings.preparingEditor}</p> : <Host {...args} />;
}
