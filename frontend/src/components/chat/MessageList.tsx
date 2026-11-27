import { UserRound } from "lucide-react";
import type { Message } from "../../types/message";

type MessageListProps = {
  messages: Message[];
  currentUserId: string;
  hasOlderMessages: boolean;
  isLoadingOlder: boolean;
  onLoadOlder: () => void;
};

function formatMessageTime(value: string) {
  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
}

export default function MessageList({
  messages,
  currentUserId,
  hasOlderMessages,
  isLoadingOlder,
  onLoadOlder,
}: MessageListProps) {
  if (messages.length === 0) {
    return (
      <div className="flex flex-1 items-center justify-center">
        <p className="text-sm text-gray-500">
          No messages yet. Start the conversation.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {hasOlderMessages && (
        <button
          type="button"
          disabled={isLoadingOlder}
          onClick={onLoadOlder}
          className="mx-auto block rounded-md px-3 py-2 text-sm font-semibold text-[#c2410c] hover:bg-orange-50 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {isLoadingOlder
            ? "Loading..."
            : "Load older messages"}
        </button>
      )}

      {messages.map((message) => {
        const isCurrentUser =
          message.senderId === currentUserId;

        return (
          <article
            key={message.id}
            className={`flex gap-3 ${
              isCurrentUser
                ? "flex-row-reverse justify-start"
                : "justify-start"
            }`}
          >
            <div className="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#1a1a2e] text-white">
              {message.sender.avatarUrl ? (
                <img
                  src={message.sender.avatarUrl}
                  alt=""
                  className="size-full object-cover"
                />
              ) : (
                <UserRound
                  className="size-5"
                  aria-hidden="true"
                />
              )}
            </div>

            <div
              className={`flex min-w-0 max-w-[75%] flex-col lg:max-w-2xl ${
                isCurrentUser
                  ? "items-end"
                  : "items-start"
              }`}
            >
              <div
                className={`flex flex-wrap items-baseline gap-x-2 gap-y-1 ${
                  isCurrentUser
                    ? "flex-row-reverse"
                    : ""
                }`}
              >
                <span className="font-semibold text-[#1a1a2e]">
                  {isCurrentUser
                    ? "You"
                    : message.sender.username}
                </span>

                <time
                  dateTime={message.createdAt}
                  className="text-xs text-gray-400"
                >
                  {formatMessageTime(message.createdAt)}
                </time>
              </div>

              <p
                className={`mt-1 max-w-full whitespace-pre-wrap [overflow-wrap:anywhere] rounded-2xl px-4 py-2.5 text-sm leading-6 ${
                  isCurrentUser
                    ? "rounded-tr-sm bg-[#f97345] text-white"
                    : "rounded-tl-sm bg-gray-100 text-[#303044]"
                }`}
              >
                {message.content}
              </p>
            </div>
          </article>
        );
      })}
    </div>
  );
}
