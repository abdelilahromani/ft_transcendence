import { z } from "zod";

export const adminUserIdValidator = z.string().uuid();
