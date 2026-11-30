import { NavLink } from "react-router-dom";
import { UserRound, UsersRound } from "lucide-react";
import type { Conversation } from "../../types/conversation";
import { useRealtime } from "../../realtime/useRealtime";
import NotificationBadge from "../layout/NotificationBadge";

type ConversationListProps = {
  conversations: Conversation[];
  currentUserId: string;
};

type ConversationDisplay = {
  name: string;
  avatarUrl: string | null;
  isTeam: boolean;
  otherUserId: string | null;
};

function getConversationDisplay(
  conversation: Conversation,
  currentUserId: string,
): ConversationDisplay {
  if (conversation.type === "TEAM") {
    return {
      name:
        conversation.team?.name ??
        conversation.name ??
        "Team conversation",
      avatarUrl: null,
      isTeam: true,
      otherUserId: null,
    };
  }

  const otherMember = conversation.members?.find(
    (member) => member.userId !== currentUserId,
  );

  return {
    name:
      otherMember?.user.username ??
      "Direct conversation",
    avatarUrl:
      otherMember?.user.avatarUrl ??
      null,
    isTeam: false,
    otherUserId: otherMember?.userId ?? null,
  };
}

export default function ConversationList({
  conversations,
  currentUserId,
}: ConversationListProps) {
  const { connectionStatus, isOnline } = useRealtime();

  if (conversations.length === 0) {
    return (
      <p className="mt-4 text-sm text-gray-500">
        No conversations yet.
      </p>
    );
  }

  return (
    <nav
      aria-label="Conversations"
      className="mt-4 space-y-1"
    >
      {conversations.map((conversation) => {
        const display = getConversationDisplay(
          conversation,
          currentUserId,
        );

        const showOnline =
          connectionStatus === "connected" &&
          display.otherUserId !== null &&
          isOnline(display.otherUserId);

        return (
          <NavLink
            key={conversation.id}
            to={
              conversation.type === "TEAM" && conversation.teamId
                ? `/app/teams/${conversation.teamId}/chat`
                : `/app/messages/${conversation.id}`
            }
            className={({ isActive }) =>
              [
                "flex items-center gap-3 rounded-lg px-3 py-2",
                "text-sm transition-colors",
                isActive
                  ? "bg-orange-50 font-semibold text-[#c2410c]"
                  : "text-[#5a5a72] hover:bg-gray-100",
              ].join(" ")
            }
          >
            <div className="relative size-10 shrink-0">
              <div className="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#1a1a2e] text-white">
                {display.avatarUrl ? (
                  <img
                    src={display.avatarUrl}
                    alt=""
                    className="size-full object-cover"
                  />
                ) : display.isTeam ? (
                  <UsersRound
                    className="size-5"
                    aria-hidden="true"
                  />
                ) : (
                  <UserRound
                    className="size-5"
                    aria-hidden="true"
                  />
                )}
              </div>
              {showOnline && (
                <span
                  className="absolute bottom-0 right-0 size-3 rounded-full border-2 border-white bg-emerald-500"
                  aria-hidden="true"
                />
              )}
            </div>

            <span className="min-w-0 flex-1 truncate">
              {display.name}
              {showOnline && <span className="sr-only"> (online)</span>}
            </span>
            <NotificationBadge count={conversation.unreadCount ?? 0} label="unread messages" />
          </NavLink>
        );
      })}
    </nav>
  );
}
