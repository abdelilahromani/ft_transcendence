import {
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { useQueryClient } from "@tanstack/react-query";

import {
  addMessageToHistory,
  messageKeys,
} from "../hooks/useMessages";
import { conversationKeys } from "../hooks/useConversations";
import { notificationKeys } from "../hooks/useNotification";
import type { Message } from "../types/message";
import type { AppNotification } from "../types/notification";
import { platformUserKeys } from "../hooks/usePlatformUsers";
import { adminAccessRequestKeys } from "../queryKeys/adminAccessRequestQueryKeys";
import { adminUserKeys } from "../queryKeys/adminUserQueryKeys";
import {
  RealtimeContext,
  type ConnectionStatus,
} from "./realtimeContext";
import { socket } from "./socket";
import {
  teamInvitationKeys,
  teamKeys,
} from "../queryKeys/teamQueryKeys";
import { authKeys } from "../utils/authApi";

type RealtimeProviderProps = {
  children: ReactNode;
};

export function RealtimeProvider({
  children,
}: RealtimeProviderProps) {
  const queryClient = useQueryClient();

  const [connectionStatus, setConnectionStatus] =
    useState<ConnectionStatus>("connecting");

  const [onlineUserIds, setOnlineUserIds] =
    useState<Set<string>>(() => new Set());

  const [presenceReady, setPresenceReady] = useState(false);

  useEffect(() => {
    function handleConnect() {
      setConnectionStatus("connected");
      setPresenceReady(false);

      // Re-fetch data that may have changed while disconnected.
      void queryClient.invalidateQueries({
        queryKey: conversationKeys.all,
      });
      void queryClient.invalidateQueries({
        queryKey: messageKeys.all,
      });
      void queryClient.invalidateQueries({
        queryKey: notificationKeys.all,
      });
      void queryClient.invalidateQueries({
        queryKey: adminAccessRequestKeys.all,
      });
      void queryClient.invalidateQueries({
        queryKey: adminUserKeys.details(),
      });
      void queryClient.invalidateQueries({
        queryKey: ["tasks"],
      });
      void queryClient.invalidateQueries({
        queryKey: teamKeys.all,
      });
      void queryClient.invalidateQueries({
        queryKey: teamInvitationKeys.all,
      });
      void queryClient.invalidateQueries({ queryKey: ["friends"] });
      void queryClient.invalidateQueries({ queryKey: ["friendRequests"] });
      void queryClient.invalidateQueries({ queryKey: platformUserKeys.all });
      void queryClient.invalidateQueries({
        queryKey: ["outgoingFriendRequests"],
      });
    }

    function handleDisconnect() {
      setConnectionStatus("disconnected");
      setPresenceReady(false);

      // Presence data may be stale until the next snapshot arrives.
      setOnlineUserIds(new Set());
    }

    function handleConnectError(error: Error) {
      setConnectionStatus("disconnected");
      setPresenceReady(false);
      console.error("Socket connection failed:", error.message);
    }

    function handleMessageCreated(message: Message) {
      addMessageToHistory(queryClient, message);

      // A new message can affect conversation ordering.
      void queryClient.invalidateQueries({
        queryKey: conversationKeys.list(),
      });
    }

    function handleConversationCreated() {
      void queryClient.invalidateQueries({
        queryKey: conversationKeys.list(),
      });
    }

    function handleFriendshipChanged() {
      void queryClient.invalidateQueries({ queryKey: ["friends"] });
      void queryClient.invalidateQueries({ queryKey: ["friendRequests"] });
      void queryClient.invalidateQueries({ queryKey: platformUserKeys.all });
      void queryClient.invalidateQueries({
        queryKey: ["outgoingFriendRequests"],
      });
      void queryClient.invalidateQueries({ queryKey: notificationKeys.all });
    }

    function handleTeamDeleted(data: { teamId: string }) {
      queryClient.removeQueries({
        queryKey: teamKeys.detail(data.teamId),
      });

      void queryClient.invalidateQueries({
        queryKey: teamKeys.all,
      });

      void queryClient.invalidateQueries({
        queryKey: teamInvitationKeys.all,
      });

      void queryClient.invalidateQueries({
        queryKey: conversationKeys.all,
      });
    }

    function handleTeamUpdated() {
      void queryClient.invalidateQueries({
        queryKey: teamKeys.all,
      });
    }

    function handleTeamMembershipChanged() {
      void queryClient.invalidateQueries({
        queryKey: teamKeys.all,
      });
      void queryClient.invalidateQueries({
        queryKey: teamInvitationKeys.all,
      });
      void queryClient.invalidateQueries({
        queryKey: conversationKeys.all,
      });
      void queryClient.invalidateQueries({
        queryKey: ["tasks"],
      });
      void queryClient.invalidateQueries({
        queryKey: authKeys.currentUser,
        exact: true,
      });
    }

    function handleTeamInvitationChanged() {
      void queryClient.invalidateQueries({
        queryKey: teamInvitationKeys.all,
      });
      void queryClient.invalidateQueries({ queryKey: platformUserKeys.all });
    }

    function handlePresenceSnapshot(data: {
      onlineUserIds: string[];
    }) {
      setOnlineUserIds(new Set(data.onlineUserIds));
      setPresenceReady(true);

      // Friendship may have changed since it was last fetched.
      void queryClient.invalidateQueries({
        queryKey: ["friends"],
      });
    }

    function handlePresenceChanged(data: {
      userId: string;
      status: "online" | "offline";
    }) {
      setOnlineUserIds((currentIds) => {
        const nextIds = new Set(currentIds);

        if (data.status === "online") {
          nextIds.add(data.userId);
        } else {
          nextIds.delete(data.userId);
        }

        return nextIds;
      });
    }

    function handleTaskChanged() {
      void queryClient.invalidateQueries({
        queryKey: ["tasks"],
      });
    }

    function refreshNotifications() {
      void queryClient.invalidateQueries({
        queryKey: notificationKeys.all,
      });
    }

    function handleNotificationCreated(notification: AppNotification) {
      refreshNotifications();
      if (notification.eventType.startsWith("ADMIN_ACCESS_")) {
        void queryClient.invalidateQueries({
          queryKey: adminAccessRequestKeys.all,
        });
      }
      if (notification.eventType === "GLOBAL_ROLE_UPDATED") {
        void queryClient.invalidateQueries({
          queryKey: adminAccessRequestKeys.mine(),
        });
      }
      if (
        notification.eventType === "ADMIN_ACCESS_APPROVED" ||
        notification.eventType === "GLOBAL_ROLE_UPDATED" ||
        notification.eventType === "ACCOUNT_UPDATED_BY_ADMIN"
      ) {
        void queryClient.invalidateQueries({ queryKey: authKeys.currentUser });
      }
    }

    function handleAccountDeleted() {
      const queryKeys = [
        teamKeys.all,
        teamInvitationKeys.all,
        conversationKeys.all,
        messageKeys.all,
        ["tasks"],
        ["friends"],
        ["friendRequests"],
        ["outgoingFriendRequests"],
        platformUserKeys.all,
        ["userProfile"],
        adminUserKeys.all,
        adminAccessRequestKeys.lists(),
        adminAccessRequestKeys.reviewTargets(),
      ];

      for (const queryKey of queryKeys) {
        void queryClient.invalidateQueries({ queryKey });
      }
    }

    function handleAdminAccessRequestChanged() {
      void queryClient.invalidateQueries({
        queryKey: adminAccessRequestKeys.all,
      });
    }

    // Register listeners before connecting.
    socket.on("connect", handleConnect);
    socket.on("disconnect", handleDisconnect);
    socket.on("connect_error", handleConnectError);
    socket.on("message:created", handleMessageCreated);
    socket.on("conversation:created", handleConversationCreated);
    socket.on("friendship:changed", handleFriendshipChanged);
    socket.on("presence:snapshot", handlePresenceSnapshot);
    socket.on("presence:changed", handlePresenceChanged);
    socket.on("task:created", handleTaskChanged);
    socket.on("task:updated", handleTaskChanged);
    socket.on("task:deleted", handleTaskChanged);
    socket.on("team:deleted", handleTeamDeleted);
    socket.on("team:updated", handleTeamUpdated);
    socket.on("team:membership-changed", handleTeamMembershipChanged);
    socket.on("team:invitation-changed", handleTeamInvitationChanged);
    socket.on("notification:created", handleNotificationCreated);
    socket.on("notification:read", refreshNotifications);
    socket.on("admin-access-request:changed", handleAdminAccessRequestChanged);
    socket.on("account:deleted", handleAccountDeleted);

    socket.connect();

    // Remove these exact handlers when the provider unmounts.
    return () => {
      socket.off("connect", handleConnect);
      socket.off("disconnect", handleDisconnect);
      socket.off("connect_error", handleConnectError);
      socket.off("message:created", handleMessageCreated);
      socket.off("conversation:created", handleConversationCreated);
      socket.off("friendship:changed", handleFriendshipChanged);
      socket.off("presence:snapshot", handlePresenceSnapshot);
      socket.off("presence:changed", handlePresenceChanged);
      socket.off("task:created", handleTaskChanged);
      socket.off("task:updated", handleTaskChanged);
      socket.off("task:deleted", handleTaskChanged);
      socket.off("team:deleted", handleTeamDeleted);
      socket.off("team:updated", handleTeamUpdated);
      socket.off("team:membership-changed", handleTeamMembershipChanged);
      socket.off("team:invitation-changed", handleTeamInvitationChanged);
      socket.off("notification:created", handleNotificationCreated);
      socket.off("notification:read", refreshNotifications);
      socket.off("admin-access-request:changed", handleAdminAccessRequestChanged);
      socket.off("account:deleted", handleAccountDeleted);

      socket.disconnect();
    };
  }, [queryClient]);

  const contextValue = useMemo(
    () => ({
      connectionStatus,
      presenceReady,
      onlineUserIds,
      isOnline: (userId: string) => onlineUserIds.has(userId),
    }),
    [connectionStatus, presenceReady, onlineUserIds],
  );

  return (
    <RealtimeContext.Provider value={contextValue}>
      {children}
    </RealtimeContext.Provider>
  );
}
