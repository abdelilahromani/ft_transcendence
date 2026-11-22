import { AuthenticationRequiredError } from "./authApi";

export type PublicUser = {
  id: string;
  username: string;
  avatarUrl: string | null;
};

export async function getUserProfile(
  userId: string
): Promise<PublicUser> {
  const response = await fetch(`/api/users/${userId}`, {
    method: "GET",
    credentials: "include",
  });

  if (response.status === 401) {
    throw new AuthenticationRequiredError();
  }

  if (!response.ok) {
    const errorData = await response.json().catch(() => null);

    throw new Error(
      typeof errorData?.message === "string"
        ? errorData.message
        : "Failed to fetch user profile"
    );
  }

  return (await response.json()) as PublicUser;
}