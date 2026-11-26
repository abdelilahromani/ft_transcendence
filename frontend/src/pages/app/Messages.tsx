import { useQuery } from "@tanstack/react-query";
import { useParams } from "react-router-dom";
import ConversationList from "../../components/chat/ConversationList";
import ConversationPanel from "../../components/chat/ConversationPanel";
import { useConversations } from "../../hooks/useConversations";
import { getCurrentUser } from "../../utils/authApi";

export default function Messages() {
  const { conversationId } = useParams<{
    conversationId: string;
  }>();

  const {
    data: conversations = [],
    isPending: conversationsPending,
    isError: conversationsError,
  } = useConversations();

  const {
    data: currentUser,
    isPending: currentUserPending,
    isError: currentUserError,
  } = useQuery({
    queryKey: ["auth", "currentUser"],
    queryFn: getCurrentUser,
    retry: false,
  });

  const selectedConversation = conversations.find(
    (conversation) => conversation.id === conversationId,
  );

  const sidebarPending =
    conversationsPending || currentUserPending;
  const sidebarError =
    conversationsError || currentUserError;

  return (
    <section className="grid min-h-screen grid-cols-1 lg:grid-cols-[18rem_minmax(0,1fr)]">
      <aside
        className={`border-r border-gray-200 bg-white p-4 ${
          conversationId ? "hidden lg:block" : "block"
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
        className={`min-w-0 ${
          conversationId ? "block" : "hidden lg:block"
        }`}
      >
        {!conversationId && (
          <div className="flex h-screen items-center justify-center p-6">
            <p className="text-sm text-gray-500">
              Select a conversation to start chatting.
            </p>
          </div>
        )}

        {conversationId &&
          selectedConversation &&
          currentUser && (
            <ConversationPanel
              conversation={selectedConversation}
              currentUserId={currentUser.id}
            />
          )}

        {conversationId &&
          !conversationsPending &&
          !conversationsError &&
          !selectedConversation && (
            <div className="flex h-screen items-center justify-center p-6">
              <p role="alert" className="text-sm text-red-600">
                Conversation not found.
              </p>
            </div>
          )}
      </div>
    </section>
  );
}
