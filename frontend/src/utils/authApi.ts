export type LoginInput = {
  email: string;
  password: string;
};

export type RegisterInput = {
  username: string;
  email: string;
  password: string;
};

export type AuthUser = {
  id: string;
  username: string;
  email: string;
  avatarUrl: string | null;
};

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
  const response = await fetch("/api/auth/register", {
    method: "POST",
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
        : "Registration failed"
    );
  }

  return (await response.json()) as AuthUser;
}