import { NavLink } from "react-router-dom";
import { UserRound, UsersRound } from "lucide-react";
import type { Conversation } from "../../types/conversation";

type ConversationListProps = {
  conversations: Conversation[];
  currentUserId: string;
};

type ConversationDisplay = {
  name: string;
  avatarUrl: string | null;
  isTeam: boolean;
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
  };
}

export default function ConversationList({
  conversations,
  currentUserId,
}: ConversationListProps) {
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

        return (
          <NavLink
            key={conversation.id}
            to={`/app/messages/${conversation.id}`}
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

            <span className="min-w-0 truncate">
              {display.name}
            </span>
          </NavLink>
        );
      })}
    </nav>
  );
}