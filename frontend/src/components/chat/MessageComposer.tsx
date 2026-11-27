import {
  useState,
  type FormEvent,
  type KeyboardEvent,
} from "react";
import { Send } from "lucide-react";
import { useSendMessage } from "../../hooks/useMessages";
import { getApiFieldError } from "../../utils/apiClient";

type MessageComposerProps = {
  conversationId: string;
  recipientName: string;
  isTeam: boolean;
};

export default function MessageComposer({
  conversationId,
  recipientName,
  isTeam,
}: MessageComposerProps) {
  const [content, setContent] = useState("");
  const sendMessageMutation =
    useSendMessage(conversationId);

  const trimmedContent = content.trim();

  const canSend =
    trimmedContent.length > 0 &&
    !sendMessageMutation.isPending;

  function handleSubmit(
    event: FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault();

    if (!canSend) {
      return;
    }

    sendMessageMutation.mutate(
      {
        content: trimmedContent,
      },
      {
        onSuccess: () => {
          setContent("");
        },
      },
    );
  }

  function handleKeyDown(
    event: KeyboardEvent<HTMLTextAreaElement>,
  ) {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      event.currentTarget.form?.requestSubmit();
    }
  }
  const contentError = sendMessageMutation.isError
    ? getApiFieldError(sendMessageMutation.error, "content")
    : undefined;

  return (
    <form
      onSubmit={handleSubmit}
      className="space-y-2"
    >
      <p className="text-xs text-gray-500">
        Sending to{" "}
        <strong className="font-semibold text-[#1a1a2e]">
          {isTeam
            ? `everyone in ${recipientName}`
            : recipientName}
        </strong>
      </p>

      <div className="flex items-end gap-3">
        <textarea
          value={content}
          onChange={(event) => {
            setContent(event.target.value);

            if (sendMessageMutation.isError) {
              sendMessageMutation.reset();
            }
          }}
          onKeyDown={handleKeyDown}
          maxLength={2000}
          rows={2}
          placeholder={`Reply to ${recipientName}...`}
          aria-label={`Message ${recipientName}`}
          className="min-h-11 min-w-0 flex-1 resize-none rounded-lg border border-gray-300 px-3 py-2 text-sm text-[#1a1a2e] outline-none transition focus:border-orange-500 focus:ring-2 focus:ring-orange-100"
        />

        <button
          type="submit"
          disabled={!canSend}
          className="inline-flex h-11 items-center gap-2 rounded-lg bg-[#f97345] px-4 text-sm font-semibold text-white transition hover:bg-[#e9653a] disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Send className="size-4" aria-hidden="true" />

          {sendMessageMutation.isPending
            ? "Sending..."
            : "Send"}
        </button>
      </div>

      {sendMessageMutation.isError && (
        <p role="alert" className="text-sm text-red-600">
          {contentError ?? sendMessageMutation.error.message}
        </p>
      )}
    </form>
  );
}
