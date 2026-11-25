import { useQuery } from "@tanstack/react-query";
import type { Conversation } from "../../types/conversation";
import { useMessageHistory } from "../../hooks/useMessages";
import { useRealtime } from "../../realtime/RealtimeProvider";
import { getFriends } from "../../utils/friendsApi";
import MessageList from "./MessageList";
import MessageComposer from "./MessageComposer";

type ConversationPanelProps = {
  conversation: Conversation;
  currentUserId: string;
};

function getConversationTitle(
  conversation: Conversation,
  currentUserId: string,
) {
  if (conversation.type === "TEAM") {
    return (
      conversation.team?.name ??
      conversation.name ??
      "Team conversation"
    );
  }

  const otherMember = conversation.members?.find(
    (member) => member.userId !== currentUserId,
  );

  return (
    otherMember?.user.username ??
    conversation.name ??
    "Direct message"
  );
}

export default function ConversationPanel({
  conversation,
  currentUserId,
}: ConversationPanelProps) {
  const {
    data,
    isPending,
    isError,
    hasNextPage,
    isFetchingNextPage,
    fetchNextPage,
  } = useMessageHistory(conversation.id);

  const messages = [...(data?.pages ?? [])]
    .reverse()
    .flatMap((page) => page.messages);

  const title = getConversationTitle(
    conversation,
    currentUserId,
  );
  const { connectionStatus, presenceReady, isOnline } =
    useRealtime();

  const otherUserId =
    conversation.type === "DIRECT"
      ? conversation.members?.find(
          (member) => member.userId !== currentUserId,
        )?.userId
      : undefined;

  const {
    data: friends = [],
    isSuccess: friendsReady,
    isFetching: friendsFetching,
  } = useQuery({
    queryKey: ["friends"],
    queryFn: getFriends,
    enabled: otherUserId !== undefined,
  });

  const isFriend =
    otherUserId !== undefined &&
    friends.some((friend) => friend.id === otherUserId);

  const showPresence =
    connectionStatus === "connected" &&
    presenceReady &&
    friendsReady &&
    !friendsFetching &&
    isFriend;

  const otherOnline =
    otherUserId !== undefined && isOnline(otherUserId);

  return (
    <section className="flex h-screen min-w-0 flex-col bg-white">
      <header className="border-b border-gray-200 px-6 py-4">
        <div className="flex items-center gap-3">
          {conversation.type === "TEAM" && (
            <span
              className="text-xl text-gray-500"
              aria-hidden="true"
            >
              #
            </span>
          )}

          <div className="min-w-0">
            <h2 className="truncate text-lg font-bold text-[#1a1a2e]">
              {title}
            </h2>

            <p className="text-xs text-gray-500">
              {conversation.type === "TEAM"
                ? "Team channel"
                : "Direct message"}
            </p>
            {showPresence && (
              <p
                role="status"
                className={`mt-1 flex items-center gap-1.5 text-xs ${
                  otherOnline ? "text-emerald-700" : "text-gray-500"
                }`}
              >
                <span
                  className={`size-2 rounded-full ${
                    otherOnline ? "bg-emerald-500" : "bg-gray-400"
                  }`}
                  aria-hidden="true"
                />
                {otherOnline ? "Online" : "Offline"}
              </p>
            )}
          </div>
        </div>
      </header>

      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-6 py-5">
        {isPending && (
          <p
            role="status"
            className="m-auto text-sm text-gray-500"
          >
            Loading messages...
          </p>
        )}

        {isError && (
          <p
            role="alert"
            className="m-auto text-sm text-red-600"
          >
            Could not load message history.
          </p>
        )}

        {!isPending && !isError && (
          <MessageList
            messages={messages}
            currentUserId={currentUserId}
            hasOlderMessages={Boolean(hasNextPage)}
            isLoadingOlder={isFetchingNextPage}
            onLoadOlder={() => {
              void fetchNextPage();
            }}
          />
        )}
      </div>

      <footer className="border-t border-gray-200 px-6 py-4">
        <MessageComposer
          conversationId={conversation.id}
          recipientName={title}
          isTeam={conversation.type === "TEAM"}
        />
      </footer>
    </section>
  );
}
