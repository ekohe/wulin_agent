import {strings as responseStrings} from "../../../packages/response-ui/src/strings.js";

// Host chat labels extend the shared presentation vocabulary.
export const strings = {
  ...responseStrings,
  assistantNotes: "Assistant notes",
  executionDetails: "Execution details",
  copyResult: "Copy result",
  copySavedDraft: "Copy saved draft",
  approvalNeedsCorrection:
    "Some proposed values are invalid. Edit the request before approving.",
  executionSummary(count) {
    return `Execution details · ${count} ${count === 1 ? "step" : "steps"}`;
  },
  toolResult: "Result",
  operationResult: "Operation result",
  operationFailed: "The operation could not be completed.",
  panelTitle: "Wulin Agent",
  modelLabel: "Model",
  approvalModeLabel: "Approval mode",
  approvalModes: {
    confirm_writes: "Confirm writes",
    auto: "Auto",
    confirm_all: "Confirm all",
  },
  openAgent: "Open agent",
  closeAgent: "Close agent",
  focusAgent: "Focus agent",
  close: "Close",
  resizePanel: "Resize panel",
  awaitingApproval: "Awaiting approval",
  configFailed: "Could not load the agent settings.",
  approvalModeFailed: "Could not save the approval mode.",

  historyTitle(count) {
    return `History (${count})`;
  },
  newConversation: "+ New",
  showHistory: "Show history",
  hideHistory: "Hide history",
  resizeHistory: "Resize history",
  loading: "Loading…",
  deleteConversationLabel: "Delete conversation",
  deleteConversation: "Delete this conversation? This cannot be undone.",
  delete: "Delete",
  historyLoadFailed: "Could not load conversations.",
  historyDeleteFailed: "Could not delete that conversation.",
  historyOpenFailed: "Could not open that conversation.",

  emptyThread: "Ask anything",
  userRole: "User",
  agentRole: "Agent",
  working: "Working…",
  workingOn(step) {
    return `${this.working} ${step}`;
  },
  latest: "Latest",
  scrollData: "Scroll to inspect more data",
  scrollHorizontalData: "Scroll horizontally to inspect long lines",
  fullData: "Full content shown",
  expandData: "Expand",
  collapseData: "Collapse",
  traceItems: (count) => `${count} items`,
  reviewRequest: "Review request",
  reviewRequired: "Awaiting confirmation",
  approvalReviewHint: "Review the proposed values. Nothing changes until you confirm.",
  approvalActions: {create_record: "Create record", update_record: "Apply changes", destroy_record: "Delete record"},
  decline: "Decline",
  copy: "Copy",
  copied: "Copied",
  copying: "Copying…",
  copyFailed: "Could not copy. Select the text and copy it yourself.",
  goodResponse: "Good response",
  badResponse: "Bad response",
  feedbackFailed: "Could not save that rating.",

  composerPlaceholder: "Ask about this data",
  send: "Send",
  attachFile: "Attach a file",
  attachHint: "Attach a zip or text file",
  uploadFailed: "Upload failed",
  removeAttachment: "Remove attachment",
  attachmentUnavailable: "No longer available: the assistant can't read this file now. Attach it again to use it.",

  parameters: "Parameters",
  approvalTitles: {create_record: "Create record", update_record: "Update record", destroy_record: "Delete record"},
  requiresApproval: "requires your approval",
  edit: "Edit",
  approve: "Approve",
  reject: "Reject",
  saveAndApprove: "Save & Approve",
  cancel: "Cancel",
  approvalJsonInvalid: "Enter a JSON object before approving.",
  approvalExpiresIn(seconds) {
    const minutes = Math.floor(seconds / 60);
    return `Expires in ${minutes}:${String(seconds % 60).padStart(2, "0")}`;
  },
  approvalExpired:
    "This request expired, so nothing was changed. Ask again to run it.",
  dismiss: "Dismiss",
  status: {
    running: "Running",
    complete: "Complete",
    rejected: "Rejected",
    expired: "Expired",
    failed: "Failed",
  },

  draftRequestFailed(status) {
    return `Unable to load or update draft (HTTP ${status}).`;
  },
  analysisScope: "Scope and source",
};
