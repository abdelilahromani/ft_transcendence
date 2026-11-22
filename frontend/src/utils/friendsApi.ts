import { AuthenticationRequiredError } from "./authApi";

export type Friend = {
  id: string;
  username: string;
  avatarUrl: string | null;
};

export type IncomingFriendRequest = {
  id: string;
  requestor: Friend;
};

export async function getFriends(): Promise<Friend[]> {
  const response = await fetch("/api/friends", {
    method: "GET",
    credentials: "include"
  });

  if (response.status === 401) {
    throw new AuthenticationRequiredError();
  }

  if (!response.ok) {
    const errorData = await response.json().catch(() => null);

    throw new Error(
      typeof errorData?.message === "string"
        ? errorData.message
        : "Failed to fetch friends"
    );
  }

  const data = (await response.json()) as {
    friends: Friend[];
  };

  return data.friends;
}

export async function getPendingFriendRequests(): Promise<
  IncomingFriendRequest[]
> {
  const response = await fetch("/api/friends/requests", {
    method: "GET",
    credentials: "include"
  });

  if (response.status === 401) {
    throw new AuthenticationRequiredError();
  }

  if (!response.ok) {
    const errorData = await response.json().catch(() => null);

    throw new Error(
      typeof errorData?.message === "string"
        ? errorData.message
        : "Failed to fetch friend requests"
    );
  }

  const data = (await response.json()) as {
    requests: IncomingFriendRequest[];
  };

  return data.requests;
}

export async function acceptFriendRequest(
  friendshipId: string
): Promise<void> {
  const response = await fetch(
    `/api/friends/requests/${friendshipId}/accept`,
    {
      method: "PATCH",
      credentials: "include"
    }
  );

  if (response.status === 401) {
    throw new AuthenticationRequiredError();
  }

  if (!response.ok) {
    const errorData = await response.json().catch(() => null);

    throw new Error(
      typeof errorData?.message === "string"
        ? errorData.message
        : "Failed to accept friend request"
    );
  }
}

export async function rejectFriendRequest(
  friendshipId: string
): Promise<void> {
  const response = await fetch(
    `/api/friends/requests/${friendshipId}`,
    {
      method: "DELETE",
      credentials: "include",
    }
  );

  if (response.status === 401) {
    throw new AuthenticationRequiredError();
  }

  if (!response.ok) {
    const errorData = await response.json().catch(() => null);

    throw new Error(
      typeof errorData?.message === "string"
        ? errorData.message
        : "Failed to reject friend request"
    );
  }
}

export async function removeFriend(
  userId: string
): Promise<void> {
  const response = await fetch(`/api/friends/${userId}`, {
    method: "DELETE",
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
        : "Failed to remove friend"
    );
  }
}