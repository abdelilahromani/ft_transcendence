
import {
  Link,
  useNavigate,
  useParams,
} from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowLeft,
  MessageSquare,
  UserRound,
} from "lucide-react";
import { getUserProfile } from "../../utils/usersApi";
import LegalLinks from "../../components/LegalLinks";
import {
  useCreateDirectConversation,
} from "../../hooks/useConversations";

export default function PersonProfile() {
  const { userId } = useParams<{ userId: string }>();
  const navigate = useNavigate();
  const createDirectConversation = useCreateDirectConversation();

  const {
    data: user,
    isPending,
    isError,
    error,
  } = useQuery({
    queryKey: ["userProfile", userId],
    queryFn: () => getUserProfile(userId!),
    enabled: Boolean(userId),
    retry: false,
  });

  function handleMessageClick() {
    if (!userId) {
      return;
    }
    createDirectConversation.mutate(
      {
        recipientId: userId,
      },
      {
        onSuccess: (conversation) => {
          navigate(
            `/app/messages/${conversation.id}`,
          );
        },
      },
    );
  }

  if (!userId) {
    return <p role="alert">Invalid user ID.</p>;
  }

  if (isPending) {
    return <p role="status">Loading profile...</p>;
  }

  if (isError) {
    return (
      <p role="alert">
        {error.message}
      </p>
    );
  }

  return (
    <section className="mx-auto max-w-5xl p-6">
      <Link
        to="/app/people"
        className="inline-flex items-center gap-2 text-sm text-ink-600 hover:text-brand-700"
      >
        <ArrowLeft className="size-4" />
        Back to People
      </Link>

      <header className="mt-6 border-b border-ink-200 pb-5">
        <p className="text-xs font-bold uppercase tracking-widest text-ink-500">
          TeamRoom People
        </p>

        <h1 className="mt-1 text-2xl font-bold text-ink-900">
          User profile
        </h1>
      </header>

      <div className="mt-6 rounded-xl border border-ink-200 bg-white p-6">
        <div className="flex items-center gap-5">
          <div className="flex size-20 shrink-0 items-center justify-center overflow-hidden rounded-full bg-ink-900 text-white">
            {user.avatarUrl ? (
              <img
                src={user.avatarUrl}
                alt={`${user.username}'s avatar`}
                className="size-full object-cover"
              />
            ) : (
              <UserRound className="size-9" />
            )}
          </div>

          <div className="min-w-0">
            <h2 className="truncate text-xl font-bold text-ink-900">
              {user.username}
            </h2>

            <p className="mt-1 text-sm text-ink-600">
              TeamRoom member
            </p>
          </div>

          <button
            type="button"
            onClick={handleMessageClick}
            disabled={createDirectConversation.isPending}
            className="ml-auto inline-flex items-center gap-2 rounded-lg bg-brand-500 px-4 py-2 text-sm font-semibold text-ink-900 transition hover:bg-brand-600 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <MessageSquare
              className="size-4"
              aria-hidden="true"
            />

            {createDirectConversation.isPending
              ? "Opening..."
              : "Message"}
          </button>
        </div>

        {createDirectConversation.isError && (
          <p
            role="alert"
            className="mt-4 text-sm text-red-600"
          >
            {createDirectConversation.error.message}
          </p>
        )}
      </div>
      <div className="mt-8 border-t border-ink-200 pt-5">
        <LegalLinks />
      </div>
    </section>
  );
}
