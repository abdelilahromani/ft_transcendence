import type { Socket } from "socket.io";
import { z } from "zod";
import {
  getTeamService,
  TeamAccessDeniedError,
  TeamNotFoundError,
} from "../services/team.service";

const teamRoomValidator = z
  .object({
    teamId: z.string().uuid(),
  })
  .strict();

type TeamRoomResponse =
  | { ok: true }
  | { ok: false; message: string };

type TeamRoomAcknowledgement = (
  response: TeamRoomResponse,
) => void;

export function teamRoom(teamId: string) {
  return `team:${teamId}`;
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
