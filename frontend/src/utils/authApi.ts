import { broadcastLogout } from "./authEvents";
import { apiRequest } from "./apiClient";

export type LoginInput = {
  email: string;
  password: string;
};

export type RegisterInput = {
  username: string;
  email: string;
  password: string;
};

export type UpdatedProfile = Pick<
  AuthUser,
  "id" | "username" | "email" | "avatarUrl"
>;

export type AuthUser = {
  id: string;
  username: string;
  email: string;
  avatarUrl: string | null;
  globalRole: "SUPER_ADMIN" | "ADMIN" | "MODERATOR" | "USER" | "GUEST";
};

export const authKeys = {
  currentUser: ["auth", "currentUser"] as const,
};

export type UpdateProfileInput = {
  username: string;
};

export class AuthenticationRequiredError extends Error {
  constructor() {
    super("Authentication required");
    this.name = "AuthenticationRequiredError";
  }
}

export class EmailNotVerifiedError extends Error {
  constructor() {
    super("Please verify your email before signing in");
    this.name = "EmailNotVerifiedError";
  }
}

export async function loginUser(
  data: LoginInput
): Promise<AuthUser> {
  const response = await fetch("/api/auth/login", {
    method: "POST",
    credentials: "include",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify(data)
  });

  if (response.status === 403) {
    throw new EmailNotVerifiedError();
  }

  if (!response.ok) {
    const errorData = await response.json().catch(() => null);

    throw new Error(
      typeof errorData?.message === "string"
        ? errorData.message
        : "Login failed"
    );
  }

  return (await response.json()) as AuthUser;
}

export async function registerUser(
  data: RegisterInput
): Promise<AuthUser> {
  return apiRequest<AuthUser>("/auth/register", {
    method: "POST",
    body: JSON.stringify(data),
  });
}

export async function getCurrentUser(): Promise<AuthUser> {
  const response = await fetch("/api/auth/me", {
    method: "GET",
    credentials: "include"
  });

  if (response.status === 401) {
    throw new AuthenticationRequiredError();
  }

  if (!response.ok) {
    throw new Error("Failed to fetch current user");
  }

  return (await response.json()) as AuthUser;
}

export async function logoutUser(): Promise<void> {
  const response = await fetch("/api/auth/logout", {
    method: "POST",
    credentials: "include",
  });

  if (!response.ok) {
    throw new Error("Failed to logout");
  }
  broadcastLogout();
}

export async function updateProfile(
  data: UpdateProfileInput
): Promise<UpdatedProfile> {
  const response = await fetch("/api/users/me", {
    method: "PATCH",
    credentials: "include",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify(data)
  });
  if (!response.ok) {
    const errorData = await response.json().catch(() => null);

    throw new Error(
      typeof errorData?.message === "string"
        ? errorData.message
        : "Update profile failed"
    );
  }
  return (await response.json()) as UpdatedProfile;
}

export async function uploadAvatar(
  file: File
): Promise<UpdatedProfile> {
  const formData = new FormData();

  formData.append("avatar", file);

  const response = await fetch("/api/users/me/avatar", {
    method: "POST",
    credentials: "include",
    body: formData
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => null);

    throw new Error(
      typeof errorData?.message === "string"
        ? errorData.message
        : "Avatar upload failed"
    );
  }

  return (await response.json()) as UpdatedProfile;
}
