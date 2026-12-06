import type { Server, Socket } from "socket.io";
import { z } from "zod";
import { teamIdValidator } from "../validators/team.validator";
import {
  getTeamService,
  TeamAccessDeniedError,
  TeamNotFoundError,
} from "../services/team.service";
import { userRoom } from "./presence.socket";

const teamRoomValidator = z.strictObject({
  teamId: teamIdValidator,
});

type TeamRoomResponse =
  | { ok: true }
  | { ok: false; message: string };

function sendAcknowledgement(
  candidate: unknown,
  response: TeamRoomResponse,
): void {
  if (typeof candidate === "function") {
    candidate(response);
  }
}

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
  invitees: string | string[],
) {
  const inviteeIds = typeof invitees === "string" ? [invitees] : invitees;
  io.to(teamEventRooms(teamId, inviteeIds)).emit(
    "team:invitation-changed",
    { teamId },
  );
}

export function registerTeamSocket(socket: Socket) {
  socket.on(
    "team:join",
    async (
      payload: unknown,
      acknowledge: unknown,
    ) => {
      const result = teamRoomValidator.safeParse(payload);

      if (!result.success) {
        sendAcknowledgement(acknowledge, {
          ok: false,
          message: "Invalid team ID",
        });
        return;
      }

      const userId = socket.data.userId;

      if (typeof userId !== "string") {
        sendAcknowledgement(acknowledge, {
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

        sendAcknowledgement(acknowledge, { ok: true });
      } catch (error) {
        if (
          error instanceof TeamNotFoundError ||
          error instanceof TeamAccessDeniedError
        ) {
          sendAcknowledgement(acknowledge, {
            ok: false,
            message: error.message,
          });
          return;
        }

        console.error("Failed to join team room", error);

        sendAcknowledgement(acknowledge, {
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
      acknowledge: unknown,
    ) => {
      const result = teamRoomValidator.safeParse(payload);

      if (!result.success) {
        sendAcknowledgement(acknowledge, {
          ok: false,
          message: "Invalid team ID",
        });
        return;
      }

      await socket.leave(teamRoom(result.data.teamId));
      sendAcknowledgement(acknowledge, { ok: true });
    },
  );
}
