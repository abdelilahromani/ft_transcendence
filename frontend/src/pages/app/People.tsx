import { useQuery, useMutation, useQueryClient  } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { useRealtime } from "../../realtime/useRealtime";
import {
  UserRound,
  UsersRound,
  UserPlus,
  UserMinus,
  Search,
  Clock,
  Check,
  X,
} from "lucide-react";
import {
  getFriends,
  getPendingFriendRequests,
  acceptFriendRequest,
  rejectFriendRequest,
  removeFriend,
  getOutgoingFriendRequests,
  sendFriendRequest,
  cancelFriendRequest,
} from "../../utils/friendsApi";
import { useState } from "react";
import { platformUserKeys } from "../../hooks/usePlatformUsers";
import { getPlatformUsers } from "../../utils/usersApi";


export default function People() {
  const {
    data: friends = [],
    isPending: friendsLoading,
    isError: friendsError,
  } = useQuery({
    queryKey: ["friends"],
    queryFn: getFriends,
  });

  const {
    data: requests = [],
    isPending: requestsLoading,
    isError: requestsError,
  } = useQuery({
    queryKey: ["friendRequests"],
    queryFn: getPendingFriendRequests,
  });

  const [activeTab, setActiveTab] =
  useState<"everyone" | "friends">("everyone");

  const [search, setSearch] = useState("");
  const { presenceReady, isOnline } = useRealtime();
  

  const queryClient = useQueryClient();
  const {
    data: members = [],
    isPending: membersLoading,
    isError: membersError,
  } = useQuery({
    queryKey: platformUserKeys.search(search.trim()),
    queryFn: () => getPlatformUsers(search),
  });

  const {
    data: outgoingRequests = [],
    isPending: outgoingLoading,
    isError: outgoingError,
  } = useQuery({
    queryKey: ["outgoingFriendRequests"],
    queryFn: getOutgoingFriendRequests,
  });

  const acceptMutation = useMutation({
    mutationFn: acceptFriendRequest,

    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ["friends"],
      });

      queryClient.invalidateQueries({
        queryKey: ["friendRequests"],
      });
    },
  });

  const rejectMutation = useMutation({
  mutationFn: rejectFriendRequest,

  onSuccess: () => {
    queryClient.invalidateQueries({
        queryKey: ["friendRequests"],
      });
    },
  });
  const removeMutation = useMutation({
    mutationFn: removeFriend,

    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ["friends"],
      });
    },
  });

  const sendMutation = useMutation({
    mutationFn: sendFriendRequest,

    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: ["outgoingFriendRequests"],
      });
    },
  });
  const cancelMutation = useMutation({
    mutationFn: cancelFriendRequest,

    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: ["outgoingFriendRequests"],
      });
    },
  });
  function getFriendshipStatus(userId: string) {
    if (friends.some((friend) => friend.id === userId)) {
      return "FRIEND";
    }

    if (
      requests.some(
        (request) => request.requestor.id === userId
      )
    ) {
      return "INCOMING";
    }

    if (
      outgoingRequests.some(
        (request) => request.receiver.id === userId
      )
    ) {
      return "PENDING";
    }

    return "NONE";
  }
  const visibleMembers =
    activeTab === "everyone"
      ? members
      : friends.filter((friend) =>
          friend.username
            .toLowerCase()
            .includes(search.trim().toLowerCase())
        );

  if (
    friendsLoading ||
    requestsLoading ||
    outgoingLoading
  ) {
    return <p role="status">Loading people...</p>;
  }
  if (friendsError || requestsError || outgoingError) {
    return <p role="alert">Failed to load friendship data.</p>;
  }

  return (
    <section className="mx-auto max-w-7xl p-6">
      <header className="border-b border-ink-200 pb-5">
        <h1 className="text-2xl font-bold text-ink-900">
          People
        </h1>

        <p className="mt-1 text-sm text-ink-600">
          Discover members and connect with your friends.
        </p>
      </header>

      {requests.length > 0 && (
        <section
          id="friend-requests"
          className="mt-6 rounded-lg border border-amber-300 bg-amber-50 p-4"
        >
          <h2 className="mb-3 text-sm font-bold text-ink-900">
            Friend requests ({requests.length})
          </h2>

          <div className="space-y-3">
            {requests.map((request) => (
              <div
                key={request.id}
                className="flex flex-wrap items-center gap-3"
              >
                <div className="flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-full bg-ink-900 text-white">
                  {request.requestor.avatarUrl ? (
                    <img
                      src={request.requestor.avatarUrl}
                      alt=""
                      className="size-full object-cover"
                    />
                  ) : (
                    <UserRound className="size-5" />
                  )}
                </div>

                <p className="min-w-0 flex-1 text-sm text-ink-900">
                  <Link
                    to={`/app/people/${request.requestor.id}`}
                    className="font-semibold hover:underline"
                  >
                    {request.requestor.username}
                  </Link>{" "}
                  wants to add you as a friend.
                </p>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      acceptMutation.mutate(request.id)
                    }
                    disabled={
                      acceptMutation.isPending ||
                      rejectMutation.isPending
                    }
                    className="inline-flex items-center gap-2 rounded-md bg-brand-500 px-3 py-2 text-sm font-semibold text-ink-900 hover:bg-brand-600 disabled:opacity-50"
                  >
                    <Check className="size-4" />

                    {acceptMutation.isPending &&
                    acceptMutation.variables === request.id
                      ? "Accepting..."
                      : "Accept"}
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      rejectMutation.mutate(request.id)
                    }
                    disabled={
                      rejectMutation.isPending ||
                      acceptMutation.isPending
                    }
                    className="rounded-md border border-amber-300 p-2 text-ink-600 hover:bg-amber-100 disabled:opacity-50"
                    aria-label={`Reject request from ${request.requestor.username}`}
                    title="Reject request"
                  >
                    <X className="size-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      <div className="mt-6 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-1 rounded-lg border border-ink-200 bg-white p-1">
          <button
            type="button"
            aria-pressed={activeTab === "everyone"}
            onClick={() => setActiveTab("everyone")}
            className={`rounded-md px-4 py-2 text-sm font-semibold transition ${
              activeTab === "everyone"
                ? "bg-ink-900 text-white"
                : "text-ink-600 hover:bg-ink-100"
            }`}
          >
            Everyone
          </button>

          <button
            type="button"
            aria-pressed={activeTab === "friends"}
            onClick={() => setActiveTab("friends")}
            className={`rounded-md px-4 py-2 text-sm font-semibold transition ${
              activeTab === "friends"
                ? "bg-ink-900 text-white"
                : "text-ink-600 hover:bg-ink-100"
            }`}
          >
            Friends ({friends.length})
          </button>
        </div>

        <div className="flex w-full items-center gap-2 rounded-lg border border-ink-200 bg-white px-3 py-2 sm:w-72">
          <Search className="size-4 shrink-0 text-ink-600" />

          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search members..."
            aria-label="Search members by username"
            maxLength={50}
            className="w-full bg-transparent text-sm text-ink-900 outline-none placeholder:text-ink-400"
          />
        </div>
      </div>

      {[
        sendMutation.error,
        acceptMutation.error,
        rejectMutation.error,
        removeMutation.error,
        cancelMutation.error,
      ].map((error, index) =>
        error ? (
          <p
            key={index}
            role="alert"
            className="mt-3 text-sm text-red-600"
          >
            {error.message}
          </p>
        ) : null
      )}

      <section className="mt-5 overflow-hidden rounded-xl border border-ink-200 bg-white">
        {activeTab === "everyone" && membersLoading ? (
          <p
            role="status"
            className="p-8 text-center text-sm text-ink-500"
          >
            Loading members...
          </p>
        ) : activeTab === "everyone" && membersError ? (
          <p
            role="alert"
            className="p-8 text-center text-sm text-red-600"
          >
            Failed to load members.
          </p>
        ) : visibleMembers.length === 0 ? (
          <div className="p-10 text-center">
            <UsersRound className="mx-auto size-9 text-ink-400" />

            <p className="mt-3 text-sm text-ink-500">
              {search.trim()
                ? "No matching members found."
                : activeTab === "friends"
                  ? "You haven't added any friends yet."
                  : "No members found."}
            </p>
          </div>
        ) : (
          <div className="grid gap-px bg-ink-200 lg:grid-cols-2">
            {visibleMembers.map((member) => {
              const status = getFriendshipStatus(member.id);
              const online =
                status === "FRIEND" && presenceReady
                  ? isOnline(member.id)
                  : null;
              const outgoingRequest = outgoingRequests.find(
                (request) => request.receiver.id === member.id
              );
              const incomingRequest = requests.find(
                (request) => request.requestor.id === member.id
              );

              return (
                <article
                  key={member.id}
                  className="flex flex-wrap items-center gap-3 bg-white p-5"
                >
                  <div className="relative shrink-0">
                    <Link
                      to={`/app/people/${member.id}`}
                      aria-label={`View ${member.username}'s profile`}
                      className="flex size-12 items-center justify-center overflow-hidden rounded-full bg-ink-900 text-white"
                    >
                      {member.avatarUrl ? (
                        <img
                          src={member.avatarUrl}
                          alt=""
                          className="size-full object-cover"
                        />
                      ) : (
                        <UserRound className="size-6" />
                      )}
                    </Link>

                    {online !== null && (
                      <span
                        aria-hidden="true"
                        className={`absolute bottom-0 right-0 size-3.5 rounded-full border-2 border-white ${
                          online ? "bg-green-600" : "bg-ink-400"
                        }`}
                      />
                    )}
                  </div>

                  <div className="min-w-0 flex-1">
                    <Link
                      to={`/app/people/${member.id}`}
                      className="block truncate text-sm font-bold text-ink-900 hover:text-brand-700 hover:underline"
                    >
                      {member.username}
                    </Link>

                    <p className="mt-1 text-xs text-ink-600">
                      TeamRoom member
                    </p>

                    {status === "FRIEND" && (
                      <div className="mt-1 flex items-center gap-2 text-xs">
                        {online !== null && (
                          <>
                            <span
                              className={`flex items-center gap-1 ${
                                online ? "text-green-700" : "text-ink-600"
                              }`}
                            >
                              <span
                                className={`size-2 rounded-full ${
                                  online
                                    ? "bg-green-600"
                                    : "border border-ink-400"
                                }`}
                              />

                              {online ? "Online" : "Offline"}
                            </span>

                            <span className="text-brand-700">·</span>
                          </>
                        )}

                        <span className="font-medium text-brand-700">
                          Friend
                        </span>
                      </div>
                    )}
                  </div>

                  {status === "FRIEND" ? (
                    <button
                      type="button"
                      onClick={() =>
                        removeMutation.mutate(member.id)
                      }
                      disabled={removeMutation.isPending}
                      className="inline-flex shrink-0 items-center gap-2 rounded-md border border-ink-200 px-3 py-2 text-xs font-semibold text-ink-600 hover:border-red-200 hover:bg-red-50 hover:text-red-600 disabled:opacity-50"
                    >
                      <UserMinus className="size-4" />

                      {removeMutation.isPending &&
                      removeMutation.variables === member.id
                        ? "Removing..."
                        : "Remove"}
                    </button>
                  ) : status === "PENDING" ? (
                    <div className="flex shrink-0 flex-col items-end gap-2">
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-ink-500">
                        <Clock className="size-3" />
                        Pending
                      </span>

                      <button
                        type="button"
                        onClick={() => {
                          if (outgoingRequest) {
                            cancelMutation.mutate(outgoingRequest.id);
                          }
                        }}
                        disabled={
                          cancelMutation.isPending || !outgoingRequest
                        }
                        className="inline-flex items-center gap-2 rounded-md border border-ink-300 px-3 py-2 text-xs font-semibold text-ink-600 hover:border-red-200 hover:bg-red-50 hover:text-red-600 disabled:opacity-50"
                      >
                        <X className="size-4" />

                        {cancelMutation.isPending &&
                        cancelMutation.variables === outgoingRequest?.id
                          ? "Cancelling..."
                          : "Cancel request"}
                      </button>
                    </div>
                  ) : status === "INCOMING" ? (
                    <div className="flex shrink-0 items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          if (incomingRequest) {
                            acceptMutation.mutate(incomingRequest.id);
                          }
                        }}
                        disabled={
                          acceptMutation.isPending ||
                          rejectMutation.isPending ||
                          !incomingRequest
                        }
                        className="inline-flex items-center gap-2 rounded-md bg-brand-500 px-3 py-2 text-xs font-semibold text-ink-900 hover:bg-brand-600 disabled:opacity-50"
                      >
                        <Check className="size-4" />

                        {acceptMutation.isPending &&
                        acceptMutation.variables === incomingRequest?.id
                          ? "Accepting..."
                          : "Accept"}
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          if (incomingRequest) {
                            rejectMutation.mutate(incomingRequest.id);
                          }
                        }}
                        disabled={
                          acceptMutation.isPending ||
                          rejectMutation.isPending ||
                          !incomingRequest
                        }
                        aria-label={`Reject request from ${member.username}`}
                        title="Reject request"
                        className="rounded-md border border-ink-300 p-2 text-ink-600 hover:border-red-200 hover:bg-red-50 hover:text-red-600 disabled:opacity-50"
                      >
                        <X className="size-4" />
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() =>
                        sendMutation.mutate(member.id)
                      }
                      disabled={sendMutation.isPending}
                      className="inline-flex shrink-0 items-center gap-2 rounded-md border border-ink-300 px-3 py-2 text-xs font-semibold text-ink-900 hover:border-brand-500 hover:bg-brand-50 disabled:opacity-50"
                    >
                      <UserPlus className="size-4" />

                      {sendMutation.isPending &&
                      sendMutation.variables === member.id
                        ? "Sending..."
                        : "Add friend"}
                    </button>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>
    </section>
  );
}
