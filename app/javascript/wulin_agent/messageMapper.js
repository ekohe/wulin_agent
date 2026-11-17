import {sameFormValues} from "../../../packages/response-ui/src/draft.js";
import {normalizeResultNumbers} from "../../../packages/response-ui/src/analysisNumbers.js";

function buildApprovalResolutions(apiMessages) {
  const resolutions = new Map();

  apiMessages.forEach((msg, msgIndex) => {
    if (msg.role !== "assistant") return;

    const toolCalls = msg.metadata?.tool_calls ?? [];
    const toolResults = msg.metadata?.tool_results ?? [];

    for (const tc of toolCalls) {
      const tr = toolResults.find((r) => r.id === tc.id);
      const result = tr?.result;
      if (result?.status !== "approval_required") continue;

      const token = result.approval_token;
      const resolution = apiMessages
        .slice(msgIndex + 1)
        .flatMap((m) => m.metadata?.tool_results ?? [])
        .findLast(
          (r) =>
            r.id === tc.id &&
            r.name === tc.name &&
            r.result &&
            r.result.status !== "approval_required",
        );
      if (resolution)
        resolutions.set(token, {
          approved: !["rejected", "expired"].includes(resolution.result.status),
          result: normalizeResultNumbers(resolution.result),
          executedArguments: resolution.executed_arguments,
        });
    }
  });

  return resolutions;
}

export function hasPendingApproval(messages) {
  return messages.some(
    (msg) =>
      msg.role === "assistant" &&
      msg.content?.some(
        (part) =>
          part.type === "tool-call" &&
          part.approval?.id &&
          part.approval.approved === undefined &&
          part.approval.resolution === undefined,
      ),
  );
}

export function hasPendingApprovalInApi(apiMessages) {
  const resolutions = buildApprovalResolutions(apiMessages);

  return apiMessages.some((msg) => {
    if (msg.role !== "assistant") return false;

    const toolCalls = msg.metadata?.tool_calls ?? [];
    const toolResults = msg.metadata?.tool_results ?? [];

    return toolCalls.some((tc) => {
      const tr = toolResults.find((r) => r.id === tc.id);
      const token = tr?.result?.approval_token;
      return (
        tr?.result?.status === "approval_required" &&
        token &&
        !resolutions.has(token)
      );
    });
  });
}

function toolCallPart(tc, result, approvalResolutions) {
  result = normalizeResultNumbers(result);
  const part = {
    type: "tool-call",
    toolCallId: tc.id,
    toolName: tc.name,
    args: tc.arguments ?? {},
    argsText: JSON.stringify(tc.arguments ?? {}),
  };

  if (result?.status === "approval_required") {
    const resolved = approvalResolutions.get(result.approval_token);
    if (resolved?.approved) {
      part.approval = {approved: true};
      if (resolved.result) part.result = resolved.result;
      if (resolved.executedArguments) {
        part.args = resolved.executedArguments;
        part.argsText = JSON.stringify(part.args);
      }
    } else if (resolved) {
      part.approval = {approved: false};
      part.result = resolved.result;
    } else {
      part.approval = {
        id: result.approval_token,
        expiresAt: result.approval_expires_at,
        ...(result.form ? {form: result.form} : {}),
      };
    }
  } else if (result?.status === "rejected") {
    part.approval = {approved: false};
    part.result = result;
  } else if (result) {
    part.result = result;
  }

  return part;
}

// Compare persisted content as well as identity: a status poll must preserve
// unchanged views without overlooking a corrected result or approval outcome.
export function hasSavedResponse(messages, apiMessages) {
  const current = messages.at(-1);
  const saved = apiMessages.at(-1);
  return current?.role === "assistant" && saved?.role === "assistant" &&
    current.status?.type === "complete" && saved.id != null &&
    current.metadata?.custom?.messageId != null &&
    String(current.metadata.custom.messageId) === String(saved.id) &&
    sameFormValues(comparableParts(current.content), comparableParts(toAssistantUiMessages(apiMessages).at(-1).content));
}

function comparableParts(parts = []) {
  return parts.filter(part => part.type !== "text" || part.text.trim()).map(part =>
    part.type === "tool-call"
      ? {type: part.type, toolCallId: part.toolCallId, toolName: part.toolName, args: part.args, result: part.result, approval: part.approval}
      : part.type === "text" ? {type: part.type, text: part.text} : part);
}

export function toAssistantUiMessages(apiMessages) {
  const approvalResolutions = buildApprovalResolutions(apiMessages);

  return apiMessages.map((msg) => {
    if (msg.role === "user") {
      const metadata = msg.metadata ?? {};
      const archive = metadata.archive_id
        ? {
            archive_id: metadata.archive_id,
            filename: metadata.archive_filename || "archive.zip",
            file_count: metadata.archive_file_count,
            inject_mode: metadata.inject_mode,
            inject_message: metadata.inject_message,
            unavailable: metadata.archive_unavailable === true,
          }
        : null;

      return {
        ...(msg.id != null ? {id: String(msg.id)} : {}),
        role: "user",
        content: [{type: "text", text: msg.content}],
        ...(archive ? {metadata: {custom: {archive}}} : {}),
      };
    }

    const {
      tool_calls = [],
      tool_results = [],
      parts: order,
    } = msg.metadata ?? {};
    const toolParts = new Map(
      tool_calls.map((tc) => [
        tc.id,
        toolCallPart(
          tc,
          tool_results.find((r) => r.id === tc.id)?.result,
          approvalResolutions,
        ),
      ]),
    );
    const parts = [];

    if (Array.isArray(order) && order.length > 0) {
      // Stored in the order the turn happened: text segments between the calls.
      for (const entry of order) {
        if (entry.type === "text" && entry.text?.trim()) {
          parts.push({type: "text", text: entry.text});
        } else if (entry.type === "tool_call" && toolParts.has(entry.id)) {
          parts.push(toolParts.get(entry.id));
          toolParts.delete(entry.id);
        }
      }
      parts.push(...toolParts.values());
      if (
        !order.some((entry) => entry.type === "text") &&
        msg.content?.trim()
      ) {
        parts.push({type: "text", text: msg.content});
      }
    } else {
      // Stored before the order was kept: the calls, then all the text.
      parts.push(...toolParts.values());
      if (msg.content?.trim()) {
        parts.push({type: "text", text: msg.content});
      }
    }

    const assistant = {
      ...(msg.id != null ? {id: String(msg.id)} : {}),
      role: "assistant",
      content: parts,
      metadata: {
        custom: {rating: msg.rating ?? null, messageId: msg.id ?? null},
      },
    };

    if (hasPendingApproval([assistant])) {
      assistant.status = {type: "requires-action", reason: "tool-calls"};
    }

    return assistant;
  });
}
