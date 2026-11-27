import { z } from "zod";

export const registerSchema = z.object({
  username: z.string().min(3).max(30),
  email: z.email(),
  password: z.string().min(8),
});

export const loginSchema = z.object({
  email: z.email(),
  password: z.string().min(1),
});

export const tokenResponseSchema = z.object({
  access_token: z.string().min(1)
});

export const user42ProfileSchema = z.object({
  id: z.number().int().positive(),
  login: z.string().min(1),
  email: z.email(),
  image: z.object({
    link: z.url({ protocol: /^https$/ }).nullish().catch(undefined),
  }).nullish().catch(undefined),
  image_url: z.url({ protocol: /^https$/ }).nullish().catch(undefined),
});

export type RegisterInput = z.infer<typeof registerSchema>
export type LoginInput = z.infer<typeof loginSchema>
export type TokenResponseInput = z.infer<typeof tokenResponseSchema>
export type User42Profile = z.infer<typeof user42ProfileSchema>