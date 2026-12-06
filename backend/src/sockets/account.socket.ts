import type { Server } from "socket.io";
import type { deleteAccountInTransaction } from "../services/account-deletion.service";
import { emitFriendshipChanged } from "./friendship.socket";
import { emitNotificationCreated } from "./notification.socket";
import { emitTeamInvitationChanged } from "./team.socket";
import { userRoom } from "./presence.socket";

export function emitAccountDeleted(io: Server, userId: string, recipientIds: string[]) {
  if (recipientIds.length === 0) return;
  io.to(recipientIds.map(userRoom)).emit("account:deleted", { userId });
}

export function emitAccountDeletionUpdates(
  io: Server,
  deletion: Awaited<ReturnType<typeof deleteAccountInTransaction>>,
) {
  io.in(userRoom(deletion.userId)).disconnectSockets(true);
  emitAccountDeleted(io, deletion.userId, deletion.deletionRecipientIds);
  for (const friendship of deletion.pendingFriendships) {
    emitFriendshipChanged(io, friendship);
  }

  // Each team inbox needs one refresh, even when several invitations disappear.
  const inviteesByTeam = new Map<string, string[]>();
  for (const { teamId, inviteeId } of deletion.invitations) {
    const invitees = inviteesByTeam.get(teamId);
    if (invitees) invitees.push(inviteeId);
    else inviteesByTeam.set(teamId, [inviteeId]);
  }
  for (const [teamId, invitees] of inviteesByTeam) {
    emitTeamInvitationChanged(io, teamId, invitees);
  }
  for (const notification of deletion.notifications) {
    emitNotificationCreated(io, notification);
  }
}
