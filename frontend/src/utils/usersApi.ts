import { AuthenticationRequiredError } from "./authApi";
import { apiRequest } from "./apiClient";

export type PublicUser = {
  id: string;
  username: string;
  avatarUrl: string | null;
};

export async function getPlatformUsers(search = "") {
  const params = new URLSearchParams({ limit: "50" });
  const cleanSearch = search.trim();

  if (cleanSearch) {
    params.set("search", cleanSearch);
  }

  const result = await apiRequest<{ users: PublicUser[] }>(
    `/users?${params.toString()}`,
  );
  return result.users;
}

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
