import { useEffect, useLayoutEffect, useRef } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft } from "lucide-react";
import type { Conversation } from "../../types/conversation";
import { useMessageHistory } from "../../hooks/useMessages";
import { useMarkConversationRead } from "../../hooks/useConversations";
import { useRealtime } from "../../realtime/useRealtime";
import { getFriends } from "../../utils/friendsApi";
import MessageList from "./MessageList";
import MessageComposer from "./MessageComposer";

type ConversationPanelProps = {
  conversation: Conversation;
  currentUserId: string;
  backTo: string;
  backLabel: string;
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
  backTo,
  backLabel,
}: ConversationPanelProps) {
  const {
    data,
    isPending,
    isError,
    hasNextPage,
    isFetchingNextPage,
    fetchNextPage,
  } = useMessageHistory(conversation.id);
  const { mutate: markRead } = useMarkConversationRead();
  const latestMessageId = data?.pages[0]?.messages.at(-1)?.id;

  useEffect(() => {
    if (latestMessageId) {
      markRead({
        conversationId: conversation.id,
        messageId: latestMessageId,
      });
    }
  }, [conversation.id, latestMessageId, markRead]);

  const scrollRef = useRef<HTMLDivElement>(null);
  const nearBottomRef = useRef(true);
  const previousConversationRef = useRef<string | null>(null);
  const olderPageRef = useRef<{
    height: number;
    top: number;
  } | null>(null);

  const messages = [...(data?.pages ?? [])]
    .reverse()
    .flatMap((page) => page.messages);
  const pageCount = data?.pages.length ?? 0;

  useLayoutEffect(() => {
    const element = scrollRef.current;

    if (!element || isPending || isError) {
      return;
    }

    if (previousConversationRef.current !== conversation.id) {
      previousConversationRef.current = conversation.id;
      olderPageRef.current = null;
      nearBottomRef.current = true;
      element.scrollTop = element.scrollHeight;
      return;
    }

    if (olderPageRef.current) {
      const { height, top } = olderPageRef.current;
      element.scrollTop = top + element.scrollHeight - height;
      olderPageRef.current = null;
      return;
    }

    if (nearBottomRef.current) {
      element.scrollTop = element.scrollHeight;
    }
  }, [conversation.id, isPending, isError, messages.length, pageCount]);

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
    <section className="flex h-full min-w-0 flex-col bg-white">
      <header className="border-b border-gray-200 px-3 py-4 sm:px-6">
        <div className="flex items-center gap-3">
          <Link
            to={backTo}
            aria-label={backLabel}
            className="shrink-0 rounded-md p-1 text-gray-600 hover:bg-gray-100 lg:hidden"
          >
            <ArrowLeft className="size-5" aria-hidden="true" />
          </Link>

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
            <p role="status" className="mt-1 text-xs text-gray-500">
              {connectionStatus === "connected"
                ? "Live updates connected"
                : connectionStatus === "connecting"
                  ? "Connecting to live updates..."
                  : "Live updates paused; chat will refresh on reconnect"}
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

      <div
        ref={scrollRef}
        onScroll={(event) => {
          const element = event.currentTarget;
          nearBottomRef.current =
            element.scrollHeight -
              element.scrollTop -
              element.clientHeight <
            80;
        }}
        className="flex min-h-0 flex-1 flex-col overflow-y-auto px-3 py-5 sm:px-6"
      >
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
              const element = scrollRef.current;

              if (element) {
                olderPageRef.current = {
                  height: element.scrollHeight,
                  top: element.scrollTop,
                };
              }

              void fetchNextPage().then((result) => {
                if (result.isError) {
                  olderPageRef.current = null;
                }
              });
            }}
          />
        )}
      </div>

      <footer className="border-t border-gray-200 px-3 py-4 sm:px-6">
        <MessageComposer
          key={conversation.id}
          conversationId={conversation.id}
          recipientName={title}
          isTeam={conversation.type === "TEAM"}
        />
      </footer>
    </section>
  );
}
