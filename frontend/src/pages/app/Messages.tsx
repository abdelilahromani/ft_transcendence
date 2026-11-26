import { useQuery } from "@tanstack/react-query";
import { useParams } from "react-router-dom";
import ConversationList from "../../components/chat/ConversationList";
import ConversationPanel from "../../components/chat/ConversationPanel";
import { getCurrentUser } from "../../utils/authApi";
import {
  useConversations,
  useCreateTeamConversation,
} from "../../hooks/useConversations";

export default function Messages() {
  const { conversationId, teamId } = useParams<{
    conversationId: string;
    teamId: string;
  }>();

  const {
    data: conversations = [],
    isPending: conversationsPending,
    isFetching: conversationsFetching,
    isError: conversationsError,
  } = useConversations();
  const createTeamConversation = useCreateTeamConversation();

  const {
    data: currentUser,
    isPending: currentUserPending,
    isError: currentUserError,
  } = useQuery({
    queryKey: ["auth", "currentUser"],
    queryFn: getCurrentUser,
    retry: false,
  });

  const selectedConversation =
    conversations.find((conversation) =>
      teamId
        ? conversation.type === "TEAM" && conversation.teamId === teamId
        : conversation.id === conversationId,
    ) ??
    (teamId && createTeamConversation.data?.teamId === teamId
      ? createTeamConversation.data
      : undefined);

  const hasChatRoute = Boolean(teamId || conversationId);
  const sidebarPending =
    conversationsPending || currentUserPending;
  const sidebarError =
    conversationsError || currentUserError;

  return (
    <section className="grid h-[calc(100dvh-3.5rem)] grid-cols-1 grid-rows-[minmax(0,1fr)] lg:h-dvh lg:grid-cols-[18rem_minmax(0,1fr)]">
      <aside
        className={`min-h-0 overflow-y-auto border-r border-gray-200 bg-white p-4 ${
          hasChatRoute ? "hidden lg:block" : "block"
        }`}
      >
        <h1 className="text-xl font-bold text-[#1a1a2e]">
          Conversations
        </h1>

        {sidebarPending && (
          <p role="status" className="mt-4 text-sm text-gray-500">
            Loading conversations...
          </p>
        )}

        {sidebarError && (
          <p role="alert" className="mt-4 text-sm text-red-600">
            Could not load chat information.
          </p>
        )}

        {!sidebarPending && !sidebarError && currentUser && (
          <ConversationList
            conversations={conversations}
            currentUserId={currentUser.id}
          />
        )}
      </aside>

      <div
        className={`min-h-0 min-w-0 ${
          hasChatRoute ? "block" : "hidden lg:block"
        }`}
      >
        {!hasChatRoute && (
          <div className="flex h-full items-center justify-center p-6">
            <p className="text-sm text-gray-500">
              Select a conversation to start chatting.
            </p>
          </div>
        )}

        {hasChatRoute &&
          selectedConversation &&
          currentUser && (
            <ConversationPanel
              conversation={selectedConversation}
              currentUserId={currentUser.id}
              backTo={teamId ? `/app/teams/${teamId}` : "/app/messages"}
              backLabel={teamId ? "Back to team overview" : "Back to conversations"}
            />
          )}

        {teamId &&
          !selectedConversation &&
          !conversationsError &&
          (conversationsPending ||
            conversationsFetching ||
            createTeamConversation.isPending) && (
            <div className="flex h-full items-center justify-center p-6">
              <p role="status" className="text-sm text-gray-500">
                Opening team chat...
              </p>
            </div>
          )}

        {teamId &&
          !selectedConversation &&
          !conversationsPending &&
          !conversationsFetching &&
          !conversationsError &&
          !createTeamConversation.isPending && (
            <div className="flex h-full flex-col items-center justify-center gap-3 p-6">
              <p className="text-sm text-gray-600">
                This team does not have a chat yet.
              </p>
              <button
                type="button"
                onClick={() => createTeamConversation.mutate({ teamId })}
                className="rounded-lg bg-orange-500 px-4 py-2 text-sm font-medium text-white hover:bg-orange-600"
              >
                Start team chat
              </button>
              {createTeamConversation.isError && (
                <p role="alert" className="text-sm text-red-600">
                  {createTeamConversation.error.message}
                </p>
              )}
            </div>
          )}

        {hasChatRoute && conversationsError && (
          <div className="flex h-full items-center justify-center p-6">
            <p role="alert" className="text-sm text-red-600">
              Could not load conversations.
            </p>
          </div>
        )}

        {hasChatRoute && !conversationsError && currentUserError && (
          <div className="flex h-full items-center justify-center p-6">
            <p role="alert" className="text-sm text-red-600">
              Could not verify your session.
            </p>
          </div>
        )}

        {conversationId &&
          !conversationsPending &&
          !conversationsFetching &&
          !conversationsError &&
          !selectedConversation && (
            <div className="flex h-full items-center justify-center p-6">
              <p role="alert" className="text-sm text-red-600">
                Conversation not found.
              </p>
            </div>
          )}
      </div>
    </section>
  );
}
