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
      const later = apiMessages.slice(msgIndex + 1);

      const success = later
        .flatMap((m) => m.metadata?.tool_results ?? [])
        .find(
          (r) =>
            r.name === tc.name &&
            r.result?.status !== "approval_required" &&
            r.result?.status !== "rejected" &&
            r.result?.status !== "expired"
        );

      if (success) {
        resolutions.set(token, {approved: true, result: success.result});
        continue;
      }

      if (later.some((m) => m.role === "assistant")) {
        resolutions.set(token, {approved: false});
      }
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
          part.approval.resolution === undefined
      )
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
    } else if (resolved) {
      part.approval = {approved: false};
    } else {
      part.approval = {id: result.approval_token, expiresAt: result.approval_expires_at};
    }
  } else if (result?.status === "rejected") {
    part.approval = {approved: false};
    part.result = result;
  } else if (result) {
    part.result = result;
  }

  return part;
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
        role: "user",
        content: [{type: "text", text: msg.content}],
        ...(archive
          ? {metadata: {custom: {archive}}}
          : {}),
      };
    }

    const {tool_calls = [], tool_results = [], parts: order} = msg.metadata ?? {};
    const toolParts = new Map(
      tool_calls.map((tc) => [
        tc.id,
        toolCallPart(tc, tool_results.find((r) => r.id === tc.id)?.result, approvalResolutions),
      ])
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
      if (!order.some((entry) => entry.type === "text") && msg.content?.trim()) {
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
      role: "assistant",
      content: parts,
      metadata: { custom: { rating: msg.rating ?? null, messageId: msg.id ?? null } },
    };

    if (hasPendingApproval([assistant])) {
      assistant.status = {type: "requires-action", reason: "tool-calls"};
    }

    return assistant;
  });
}
