import { useQuery, useMutation, useQueryClient  } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { UserRound } from "lucide-react";
import {
  getFriends,
  getPendingFriendRequests,
  acceptFriendRequest,
  rejectFriendRequest,
  removeFriend
} from "../../utils/friendsApi";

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

  const queryClient = useQueryClient();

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

  if (friendsLoading || requestsLoading) {
    return <p role="status">Loading people...</p>;
  }

  if (friendsError || requestsError) {
    return <p role="alert">Failed to load friends or requests.</p>;
  }

  return (
    <section className="mx-auto max-w-5xl p-6">
      <h1 className="text-2xl font-bold text-[#1a1a2e]">
        People
      </h1>

      <p className="mt-2 text-sm text-[#5a5a72]">
        {friends.length} friends · {requests.length} incoming requests
      </p>

      
      <section className="mt-8">
        <h2 className="mb-4 text-lg font-bold text-[#1a1a2e]">
          Friends ({friends.length})
        </h2>

        {friends.length === 0 ? (
          <div className="rounded-lg border border-gray-200 bg-white p-6 text-center">
            <UserRound className="mx-auto size-8 text-gray-400" />
            <p className="mt-2 text-sm text-gray-500">
              You haven't added any friends yet.
            </p>
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {friends.map((friend) => (
              <div
                key={friend.id}
                className="flex items-center gap-3 rounded-lg border border-gray-200 bg-white p-4"
              >
                <div className="flex size-11 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#1a1a2e] text-white">
                  {friend.avatarUrl ? (
                    <img
                      src={friend.avatarUrl}
                      alt=""
                      className="size-full object-cover"
                    />
                  ) : (
                    <UserRound className="size-5" />
                  )}
                </div>

                
                <div className="min-w-0 flex-1">
                  <Link
                    to={`/app/people/${friend.id}`}
                    className="block truncate font-semibold text-[#1a1a2e] hover:text-[#c2410c] hover:underline"
                  >
                    {friend.username}
                  </Link>
                </div>

                <button
                  type="button"
                  onClick={() => removeMutation.mutate(friend.id)}
                  disabled={removeMutation.isPending}
                  className="shrink-0 rounded-md border border-red-200 bg-white px-3 py-2 text-[13px] font-bold text-red-600 hover:bg-red-50 disabled:opacity-50"
                >
                  {removeMutation.isPending &&
                  removeMutation.variables === friend.id
                    ? "Removing..."
                    : "Remove friend"}
                </button>

              </div>
            ))}
          </div>
        )}
        {removeMutation.isError && (
          <p role="alert" className="mt-3 text-sm text-red-600">
            {removeMutation.error.message}
          </p>
        )}
      </section>

      
      <section className="mt-8">
        <h2 className="mb-4 text-lg font-bold text-[#1a1a2e]">
          Friend requests ({requests.length})
        </h2>

        {requests.length === 0 ? (
          <div className="rounded-lg border border-gray-200 bg-white p-6 text-center">
            <p className="text-sm text-gray-500">
              No incoming friend requests.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {requests.map((request) => (
              <div
                key={request.id}
                className="flex items-center gap-3 rounded-lg border border-gray-200 bg-white p-4"
              >
                {/* Avatar */}
                <div className="flex size-11 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#1a1a2e] text-white">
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

                {/* Username and description */}
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold text-[#1a1a2e]">
                    {request.requestor.username}
                  </p>

                  <p className="text-xs text-gray-500">
                    Sent you a friend request
                  </p>
                </div>
                
                <div className="flex shrink-0 items-center gap-2">
                  {/* Accept */}
                  <button
                    type="button"
                    onClick={() => acceptMutation.mutate(request.id)}
                    disabled={
                      acceptMutation.isPending ||
                      rejectMutation.isPending
                    }
                    className="rounded-md bg-[#FF6B35] px-3 py-2 text-[13px] font-bold text-[#1a1a2e] hover:bg-[#E85A2A] disabled:opacity-50"
                  >
                    {acceptMutation.isPending &&
                    acceptMutation.variables === request.id
                      ? "Accepting..."
                      : "Accept"}
                  </button>

                  {/* Reject */}
                  <button
                    type="button"
                    onClick={() => rejectMutation.mutate(request.id)}
                    disabled={
                      rejectMutation.isPending ||
                      acceptMutation.isPending
                    }
                    className="rounded-md border border-[#cfd3da] bg-white px-3 py-2 text-[13px] font-bold text-[#1a1a2e] hover:bg-gray-100 disabled:opacity-50"
                  >
                    {rejectMutation.isPending &&
                    rejectMutation.variables === request.id
                      ? "Rejecting..."
                      : "Reject"}
                  </button>
                </div>

              </div>
            ))}
          </div>
        )}

        {/* Error displayed once, outside the loop */}
        {acceptMutation.isError && (
          <p role="alert" className="mt-3 text-sm text-red-600">
            {acceptMutation.error.message}
          </p>
        )}
        {rejectMutation.isError && (
          <p role="alert" className="mt-3 text-sm text-red-600">
            {rejectMutation.error.message}
          </p>
        )}
        
      </section>


    </section>
  );
}