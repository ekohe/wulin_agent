import {useState} from "react";
import {DraftStateScope} from "../../../../packages/response-ui/src/components/DraftStateScope.jsx";
import {
  ComposerPrimitive,
  MessagePrimitive,
  ThreadPrimitive,
  useAuiState,
} from "@assistant-ui/react";
import {sendFeedback, getConversationId} from "../api";
import {RichText} from "./RichText";
import {ToolCall} from "./ToolCall";
import {
  OpenUIMessageProvider,
  PresentationFailureProvider,
  usePresentation,
} from "../openui/OpenUIContext";
import {ConversationDetails} from "./ConversationDetails";
import {CopyButton} from "./CopyButton";
import {IconButton} from "./IconButton";
import {ArchiveUploadButton} from "./ArchiveUploadButton";
import {ComposerSendButton} from "./ComposerSendButton";
import {MessageArchiveAttachment} from "./MessageArchiveAttachment";
import {PendingArchiveChip} from "./PendingArchiveChip";
import {lookupSentArchive} from "../sentMessageArchives";
import {useThreadBusy} from "../useThreadBusy";
import {strings} from "../strings";
import {currentStep, isLastAssistantInTurn} from "../turnFeedback";
import {toolLabel} from "../toolOutcome";
import {useThreadRunning} from "../useThreadRunning";
import {
  useShowTurnFeedback,
  useShowTurnRole,
  useTurnExport,
} from "../useShowTurnFeedback";
import {LoadingSpinner} from "./LoadingSpinner";

function MessageFeedback() {
  const show = useShowTurnFeedback();
  const messageId = useAuiState((s) => s.message.metadata?.custom?.messageId);
  const statusType = useAuiState((s) => s.message.status?.type);
  const rating0 = useAuiState((s) => s.message.metadata?.custom?.rating);
  const [rating, setRating] = useState(rating0 ?? null);
  const [feedbackError, setFeedbackError] = useState("");
  const canFeedback = Boolean(messageId) && statusType !== "running";

  if (!show) return null;

  const send = async (value) => {
    if (!canFeedback) return;

    setRating(value);
    setFeedbackError("");
    try {
      await sendFeedback(value, messageId);
    } catch (error) {
      console.error(error);
      setRating(rating0 ?? null);
      setFeedbackError(strings.feedbackFailed);
    }
  };

  return (
    <div className="wulin-agent-feedback">
      <IconButton
        icon="thumb_up"
        label={strings.goodResponse}
        className={rating === "up" ? "is-active" : undefined}
        disabled={!canFeedback}
        onClick={() => send("up")}
      />
      <IconButton
        icon="thumb_down"
        label={strings.badResponse}
        className={rating === "down" ? "is-active" : undefined}
        disabled={!canFeedback}
        onClick={() => send("down")}
      />
      {feedbackError && (
        <p className="wulin-agent-feedback__error" role="alert">
          {feedbackError}
        </p>
      )}
    </div>
  );
}

function UserMessage() {
  const archiveFromMeta = useAuiState(
    (state) => state.message.metadata?.custom?.archive,
  );
  const text = useAuiState((state) =>
    state.message.content
      .filter((part) => part.type === "text")
      .map((part) => part.text)
      .join(""),
  );
  const archive =
    archiveFromMeta || lookupSentArchive(text, archiveFromMeta?.archive_id);

  return (
    <MessagePrimitive.Root className="wulin-agent-message wulin-agent-message--user">
      <div className="wulin-agent-message__role">{strings.userRole}</div>
      <div className="wulin-agent-message__bubble">
        <MessageArchiveAttachment archive={archive} />
        <MessagePrimitive.Parts />
      </div>
    </MessagePrimitive.Root>
  );
}

function AssistantText({text}) {
  const {sources = []} = usePresentation();
  if (sources.length) return null;
  return <RichText text={text} />;
}

function AssistantPartText({text}) {
  return text.startsWith("Error :") ? <p className="wulin-agent-error">{text}</p> : <AssistantText text={text} />;
}
const assistantParts = {Text: AssistantPartText, tools: {Fallback: ToolCall}};

function RestoredSources() {
  const {plan} = usePresentation();
  const last = useAuiState(s => isLastAssistantInTurn(s.thread.messages, s.thread.messages.indexOf(s.message)));
  if (!last) return null;
  return plan.restored.map(entry => <ToolCall key={entry.id} toolCallId={entry.id} result={entry.result} />);
}

function AssistantMessage() {
  const showRole = useShowTurnRole();
  const exportResult = useTurnExport();

  return (
    <MessagePrimitive.Root className="wulin-agent-message wulin-agent-message--assistant">
      {showRole && (
        <div className="wulin-agent-message__role">{strings.agentRole}</div>
      )}
      <OpenUIMessageProvider>
        <MessagePrimitive.Parts components={assistantParts} />
        <RestoredSources />
        {exportResult && <div className="wulin-agent-response-actions">
          <CopyButton getText={exportResult.copy} label={exportResult.label} />
          <MessageFeedback />
        </div>}
        <ConversationDetails />
      </OpenUIMessageProvider>
    </MessagePrimitive.Root>
  );
}

function ThreadWorkingIndicator({conversationStatus}) {
  const threadRunning = useThreadRunning();
  const step = useAuiState((s) => currentStep(s.thread.messages));
  if (conversationStatus !== "running" && !threadRunning) return null;
  const label = step ? strings.workingOn(toolLabel(step)) : strings.working;

  return (
    <div
      className="wulin-agent-thread__working"
      role="status"
      aria-live="polite"
    >
      <LoadingSpinner />
      <span>{label}</span>
    </div>
  );
}

function ThreadComposer({conversationRunning}) {
  const threadBusy = useThreadBusy();
  const held = threadBusy || conversationRunning;

  return (
    <footer className="wulin-agent-thread__footer">
      <ThreadPrimitive.ScrollToBottom className="wulin-agent-scroll-bottom">
        {strings.latest}
      </ThreadPrimitive.ScrollToBottom>
      <PendingArchiveChip />
      <ComposerPrimitive.Root className="wulin-agent-composer">
        <ArchiveUploadButton />
        <ComposerPrimitive.Input
          className="wulin-agent-composer__input"
          placeholder={strings.composerPlaceholder}
          submitMode={held ? "none" : "enter"}
          cancelOnEscape={false}
        />
        <ComposerSendButton held={held} />
      </ComposerPrimitive.Root>
    </footer>
  );
}

export function Thread({conversationStatus = "idle", openuiEnabled = false}) {
  const draftScope = useAuiState(s => getConversationId() ?? s.thread.messages[0]?.id);
  return (
    <ThreadPrimitive.Root className="wulin-agent-thread">
      <ThreadPrimitive.Viewport className="wulin-agent-thread__viewport">
        <ThreadPrimitive.Empty>
          <div className="wulin-agent-thread__empty">{strings.emptyThread}</div>
        </ThreadPrimitive.Empty>

        <DraftStateScope scope={draftScope}><PresentationFailureProvider key={draftScope} enabled={openuiEnabled} busy={conversationStatus === "running"}>
          <ThreadPrimitive.Messages
            components={{UserMessage, AssistantMessage}}
          />
        </PresentationFailureProvider></DraftStateScope>
        <ThreadWorkingIndicator conversationStatus={conversationStatus} />
      </ThreadPrimitive.Viewport>

      <ThreadComposer conversationRunning={conversationStatus === "running"} />
    </ThreadPrimitive.Root>
  );
}
