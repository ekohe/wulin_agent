// Default presentation labels; no transport or application state.
export const strings = {
  loadingAnalysis: "Loading analysis…",
  loadingDetails: "Loading details…",
  loadingMetric: "Loading metric…",
  loadingScope: "Loading scope…",
  preparingEditor: "Preparing editor…",
  metricLabels: {
    total: "Total",
    selected_total: "Selected",
    group_count: "Groups",
  },
  draftHelpLabel: "How this works",
  draftHelp:
    "Edit the proposed fields, validate to review the changes, then confirm to submit. Saving a draft does not update the record.",

  draftExportStatus: (status, revision) => `Current status: ${status} · revision ${revision}`,
  draftUnsupported: "This edit draft format is not supported.",
  formUnsupportedChoice(value) {
    return `${value} · unsupported option`;
  },
  draftStateLabels: {
    draft: "Editing",
    validated: "Ready to confirm",
    committed: "Submitted",
    cancelled: "Cancelled",
    expired: "Expired",
  },
  draftUnsaved: "Unsaved changes",
  draftEditLabel: "Edit request",
  draftChangeLabel: "Change request",
  draftSteps: ["Edit", "Review", "Submit"],
  draftProgress: "Change progress",
  draftSubmitted: "Submitted changes",
  draftNoChanges: "No field values have changed.",
  draftProposedValues: "Proposed values",
  draftReviewHint: "Only confirmation applies these changes.",
  draftEditHint: "Your record stays unchanged until you confirm.",
  draftContinue: "Continue editing",
  draftDetails: "Draft details",
  draftRequestDetails: "Request details",
  draftRevision(revision, dirty) {
    return `Revision ${revision} · ${dirty ? "Unsaved changes" : "Saved"}`;
  },
  formRequired: "This field is required.",
  formChoice: "Choose a valid option.",
  formNumber: "Enter a valid number of the expected type.",
  formText: "Enter text.",
  formDate: "Enter a valid date or timestamp.",
  formRange: "This value is outside the allowed range.",
  formChoose: "Choose…",
  draftFields: "Proposed fields",
  draftNoWrite:
    "Saving or validating this draft does not change the record. Only Confirm changes submits it.",
  draftSave: "Save draft",
  draftValidate: "Validate and preview",
  draftConfirm: "Confirm changes",
  draftCancel: "Cancel draft",
  draftReload: "Reload saved draft",
  draftRecoveryReload: "Reload current draft",
  draftRecoveryRetained: "Your local edits are retained. Reload the current draft before continuing.",
  draftRecoveryLabel: "Preserved local edits",
  draftRecoveryPreserved: "Your local edits were preserved. Compare them with the current saved draft before continuing.",
  draftRecoveryIncompatible:
    "The form structure changed. These edits cannot be restored to the current form. Keep them for a new draft or use the saved values.",
  draftRecoveryClosed: "This draft is closed. Prepare a new draft to apply the retained edits.",
  draftRecoveryRestore: "Restore local edits",
  draftRecoveryDiscard: "Use saved values",
  draftPreview: "Change preview",
  draftField: "Field",
  draftBefore: "Before change",
  draftSubmittedValue: "Submitted value",
  draftAfter: "Proposed value",
  draftValidated:
    "This revision is valid. Review the changes before confirming.",
  draftCommitted: "Changes submitted successfully.",
  draftCancelled: "Draft cancelled. No changes were submitted.",
  draftExpired: "Draft expired. Prepare a new draft to continue.",
  draftStatus(status, revision, dirty) {
    return `Draft revision ${revision} · ${status}${dirty ? " · Unsaved changes" : " · Saved"}`;
  },
  draftExpiry(expiresAt) {
    if (!Number.isFinite(Date.parse(expiresAt))) return "Expiry is managed by the host.";
    return `Draft expires: ${new Date(expiresAt).toLocaleString()}. Save edits before leaving or refreshing.`;
  },

  valueUnavailable: "Value unavailable",
  tableHorizontalScroll: "Scroll horizontally for all columns.",
  analysisLeader(label, amount, tied) {
    return `${label} ${tied ? "share the lead" : "leads"} with ${amount}.`;
  },
  analysisLowest(label, amount, tied) {
    return `${label} ${tied ? "share the lowest value" : "is lowest"} with ${amount}.`;
  },
  analysisSelected(count, amount, share, ranked, lowest) {
    return `${ranked ? (lowest ? "Bottom" : "Top") : "Selected"} ${count}: ${amount}${share ? ` · ${share} of the total` : ""}.`;
  },
  analysisTotal(amount) {
    return `Total: ${amount}.`;
  },
  dataDetails: "Data and scope",
  analysisGroups: (count) => `${count} groups`,
  analysisCoverage: {partial: "Partial coverage: these figures describe only the supplied scope.", unknown: "Source coverage is unverified; interpret these figures within the stated scope."},
  analysisShareCaption: (count) => `of total · ${count} selected groups`,
  analysisHighlights: "Key results",
  operationLabels: {
    create: "Record created",
    update: "Record updated",
    destroy: "Record deleted",
  },
  recordId(id) {
    return `ID ${id}`;
  },
  scopeNoFilters: "No filters applied.",
  recordSaved: "Saved values",
  recordSubmitted: "Submitted values",
  recordSnapshotUnavailable: "Saved details could not be read. Showing submitted values.",
  recordHistoryUnavailable: "Saved record details are not available in this conversation.",
  recordEmptyFields: "Empty fields",
  recordOtherFields: "Other saved fields",
  chartEmpty: "No data to chart.",
  chartScopeUnknown:
    "Based on supplied data; dataset coverage has not been verified.",
  analysisUnsupported:
    "This analysis format is not supported. Please regenerate the analysis.",
  analysisSource: "Source",
  analysisAsOf: "As of",
  analysisProvider: "Computed by",
  analysisCalendar: "Calendar / grain / timezone",
  historicalTimeScope: "Historical snapshot: calendar, timezone and missing-period rules were not recorded.",
  analysisRecords: "Matching records",
  analysisSelection(shown, total) {
    return `Showing ${shown} of ${total} groups. The displayed groups are a subset of the analyzed data.`;
  },
  analysisTotals(shown, total, label) {
    return `${label || "Value"} — selected groups total: ${shown.toLocaleString()}; total across all groups: ${total.toLocaleString()}.`;
  },
  analysisReasons: {
    insufficient_time_points: "Shown as a table because one observed period is not enough to show a trend.",
    missing_periods: "Shown as a table because missing periods must not be connected as a continuous line or filled with zero.",
    empty_data: "No matching data to chart.",
    unsupported_chart:
      "The requested chart is not available yet. The data is shown as a table.",
    too_many_categories:
      "There are too many categories for a readable chart. The data is shown as a table.",
    line_requires_time:
      "A line chart needs a time dimension. A bar chart is shown instead.",
    pie_requires_complete_partition:
      "A pie chart needs non-negative parts of a complete, meaningful whole. The data is shown as a table.",
    too_many_parts:
      "There are too many parts for a readable share chart. A bar chart is shown instead.",
    composition_requires_partition:
      "Shares need non-negative, disjoint parts covering the complete matching scope and a positive total. The data is shown as a table.",
    composition_bar_preferred:
      "A bar chart makes these categories easier to compare than many slices.",
  },
  chartData: "Data",
  chartLabel: "Label",
  chartValue: "Value",
  chartOther: "Other",
  chartShare: "Share",
  chartWholeScope:
    "Percentages use the total across all matching groups, including Others. Rounded percentages may not sum to 100%.",
  chartProvidedScope:
    "Percentages use only the supplied chart points; full source coverage is not verified.",
  chartRemainder(value, count) {
    return `Others: ${value.toLocaleString()} across ${count} remaining groups.`;
  },
  chartSeriesHidden(count) {
    return `${count} more ${count === 1 ? "series is" : "series are"} in the data table but not drawn.`;
  },
  gridSummary(total) {
    return `${total} ${total === 1 ? "result" : "results"}`;
  },
  gridWindow(from, to) {
    return `showing ${from}–${to}`;
  },
  gridEmpty: "No matching records.",
};
