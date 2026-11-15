import { z } from "zod";

export const sendFriendRequestSchema = z.object({
    receiverId: z.uuid()
});

export type SendFriendRequestInput = z.infer<typeof sendFriendRequestSchema>;