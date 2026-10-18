import argon2 from "argon2";
import { prisma } from "../utils/prisma";
import type {
  RegisterInput,
} from "../validators/auth.validator";

export class UserAlreadyExistsError extends Error {
  constructor() {
    super("Username or email already in use");
    this.name = "UserAlreadyExistsError";
  }
}

export async function registerService(data: RegisterInput) {
	const user = await prisma.user.findFirst({ where: { 
			OR: [
				{ username: data.username },
				{ email: data.email },
			],
		}
	})

	if (user) {
		throw new UserAlreadyExistsError()
	}

	const hash = await argon2.hash(data.password);
	return prisma.user.create({
		data: {
				username: data.username,
				email: data.email,
				passwordHash: hash
		},
		select: {
				id: true,
				username: true,
				email: true,
				avatarUrl: true,
				globalRole: true,
				createdAt: true
		},
	}); 
}



