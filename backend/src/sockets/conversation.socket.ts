import type { Socket } from "socket.io";
import { z } from "zod";
import {
  ConversationAccessDeniedError,
  ConversationNotFoundError,
  requireConversationAccess,
} from "../services/conversation-access.service";

const joinConversationValidator = z
  .object({
    conversationId: z.string().uuid(),
  })
  .strict();

type JoinConversationResponse =
  | { ok: true }
  | { ok: false; message: string };

type JoinConversationAcknowledgement = (
  response: JoinConversationResponse,
) => void;

export function conversationRoom(conversationId: string) {
  return `conversation:${conversationId}`;
}

export function registerConversationSocket(socket: Socket) {
  socket.on(
    "conversation:join",
    async (
      payload: unknown,
      acknowledge?: JoinConversationAcknowledgement,
    ) => {
      const result = joinConversationValidator.safeParse(payload);

      if (!result.success) {
        acknowledge?.({
          ok: false,
          message: "Invalid conversation ID",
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
        await requireConversationAccess(
          result.data.conversationId,
          userId,
        );

        await socket.join(
          conversationRoom(result.data.conversationId),
        );

        acknowledge?.({
          ok: true,
        });
      } catch (error) {
        if (
          error instanceof ConversationNotFoundError ||
          error instanceof ConversationAccessDeniedError
        ) {
          acknowledge?.({
            ok: false,
            message: error.message,
          });
          return;
        }

        console.error("Failed to join conversation room", error);

        acknowledge?.({
          ok: false,
          message: "Unable to join conversation",
        });
      }
    },
  );

  socket.on(
    "conversation:leave",
    async (
      payload: unknown,
      acknowledge?: JoinConversationAcknowledgement,
    ) => {
      const result = joinConversationValidator.safeParse(payload);

      if (!result.success) {
        acknowledge?.({
          ok: false,
          message: "Invalid conversation ID",
        });
        return;
      }

      await socket.leave(
        conversationRoom(result.data.conversationId),
      );

      acknowledge?.({
        ok: true,
      });
    },
  );
}
