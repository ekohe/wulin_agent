import {attachmentIcon} from "../attachmentTypes";
import {strings} from "../strings";

export function MessageArchiveAttachment({archive}) {
  if (!archive?.archive_id) return null;

  const mode = archive.unavailable ? "unavailable" : archive.inject_mode;
  const modeClass = mode ? ` wulin-agent-message__attachment--${mode}` : "";
  const hint = archive.unavailable ? strings.attachmentUnavailable : archive.inject_message;

  return (
    <div className={`wulin-agent-message__attachment${modeClass}`}>
      <span className="material-icons" aria-hidden="true">
        {attachmentIcon(archive.filename)}
      </span>
      <div className="wulin-agent-message__attachment-body">
        <span className="wulin-agent-message__attachment-label">
          {archive.filename || "attachment"} · {archive.file_count ?? "?"} file
          {archive.file_count === 1 ? "" : "s"}
        </span>
        {hint && (
          <span className="wulin-agent-message__attachment-hint">
            {hint}
          </span>
        )}
      </div>
    </div>
  );
}
