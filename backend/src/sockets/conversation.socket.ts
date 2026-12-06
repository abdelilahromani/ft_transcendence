import type { Socket } from "socket.io";
import { z } from "zod";
import {
  ConversationAccessDeniedError,
  ConversationNotFoundError,
  requireConversationAccess,
} from "../services/conversation-access.service";

const joinConversationValidator = z.strictObject({
  conversationId: z.uuid(),
});

type JoinConversationResponse =
  | { ok: true }
  | { ok: false; message: string };

function sendAcknowledgement(
  candidate: unknown,
  response: JoinConversationResponse,
): void {
  if (typeof candidate === "function") {
    candidate(response);
  }
}

export function conversationRoom(conversationId: string) {
  return `conversation:${conversationId}`;
}

export function registerConversationSocket(socket: Socket) {
  socket.on(
    "conversation:join",
    async (
      payload: unknown,
      acknowledge: unknown,
    ) => {
      const result = joinConversationValidator.safeParse(payload);
      if (!result.success) {
        sendAcknowledgement(acknowledge, {
          ok: false,
          message: "Invalid conversation ID",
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
        await requireConversationAccess(
          result.data.conversationId,
          userId,
        );

        await socket.join(
          conversationRoom(result.data.conversationId),
        );

        sendAcknowledgement(acknowledge, {
          ok: true,
        });
      } catch (error) {
        if (
          error instanceof ConversationNotFoundError ||
          error instanceof ConversationAccessDeniedError
        ) {
          sendAcknowledgement(acknowledge, {
            ok: false,
            message: error.message,
          });
          return;
        }

        console.error("Failed to join conversation room", error);

        sendAcknowledgement(acknowledge, {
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
      acknowledge: unknown,
    ) => {
      const result = joinConversationValidator.safeParse(payload);

      if (!result.success) {
        sendAcknowledgement(acknowledge, {
          ok: false,
          message: "Invalid conversation ID",
        });
        return;
      }

      await socket.leave(
        conversationRoom(result.data.conversationId),
      );

      sendAcknowledgement(acknowledge, {
        ok: true,
      });
    },
  );
}
