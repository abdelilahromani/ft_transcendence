import type { Server, Socket } from "socket.io";
import { z } from "zod";
import {
  getTeamService,
  TeamAccessDeniedError,
  TeamNotFoundError,
} from "../services/team.service";
import { userRoom } from "./presence.socket";

const teamRoomValidator = z.strictObject({
  teamId: z.uuid(),
});

type TeamRoomResponse =
  | { ok: true }
  | { ok: false; message: string };

type TeamRoomAcknowledgement = (
  response: TeamRoomResponse,
) => void;

export function teamRoom(teamId: string) {
  return `team:${teamId}`;
}

function teamEventRooms(teamId: string, userIds: string[]) {
  return [
    teamRoom(teamId),
    ...userIds.map((userId) => userRoom(userId)),
  ];
}

export function emitTeamUpdated(io: Server, teamId: string) {
  io.to(teamRoom(teamId)).emit("team:updated", { teamId });
}

export function emitTeamMembershipChanged(
  io: Server,
  teamId: string,
  affectedUserIds: string[] = [],
) {
  io.to(teamEventRooms(teamId, affectedUserIds)).emit(
    "team:membership-changed",
    { teamId },
  );
}

export function emitTeamInvitationChanged(
  io: Server,
  teamId: string,
  inviteeId: string,
) {
  io.to(teamEventRooms(teamId, [inviteeId])).emit(
    "team:invitation-changed",
    { teamId },
  );
}

export function registerTeamSocket(socket: Socket) {
  socket.on(
    "team:join",
    async (
      payload: unknown,
      acknowledge?: TeamRoomAcknowledgement,
    ) => {
      const result = teamRoomValidator.safeParse(payload);

      if (!result.success) {
        acknowledge?.({
          ok: false,
          message: "Invalid team ID",
        });
        return;
      }

      const userId = socket.data.userId;

      if (typeof userId !== "string") {
        acknowledge?.({
          ok: false,
          message: "Authentication required",
        });
        return;
      }

      try {
        await getTeamService(result.data.teamId, userId);

        await socket.join(
          teamRoom(result.data.teamId),
        );

        acknowledge?.({ ok: true });
      } catch (error) {
        if (
          error instanceof TeamNotFoundError ||
          error instanceof TeamAccessDeniedError
        ) {
          acknowledge?.({
            ok: false,
            message: error.message,
          });
          return;
        }

        console.error("Failed to join team room", error);

        acknowledge?.({
          ok: false,
          message: "Unable to join team",
        });
      }
    },
  );

  socket.on(
    "team:leave",
    async (
      payload: unknown,
      acknowledge?: TeamRoomAcknowledgement,
    ) => {
      const result = teamRoomValidator.safeParse(payload);

      if (!result.success) {
        acknowledge?.({
          ok: false,
          message: "Invalid team ID",
        });
        return;
      }

      await socket.leave(teamRoom(result.data.teamId));
      acknowledge?.({ ok: true });
    },
  );
}
