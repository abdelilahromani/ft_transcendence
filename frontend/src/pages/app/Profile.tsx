
import { getCurrentUser, updateProfile } from "../../utils/authApi";
import { useState } from "react";
import { useMutation, useQueryClient, useQuery } from "@tanstack/react-query";
import { useRef } from "react";
import { UserRound } from "lucide-react";
import { uploadAvatar } from "../../utils/authApi";
import type { AuthUser } from "../../utils/authApi";

export default function Profile() {
  const {
    data: user,
    isPending,
    isError,
  } = useQuery({
    queryKey: ["auth", "currentUser"],
    queryFn: getCurrentUser,
    retry: false,
  });

  const [draftUsername, setDraftUsername] = useState<string | null>(null);

  const username = draftUsername ?? user?.username ?? "";

  const queryClient = useQueryClient();

  const mutation = useMutation({
    mutationFn: updateProfile,

    onSuccess: (updatedUser) => {
      queryClient.setQueryData<AuthUser>(
        ["auth", "currentUser"],
        (currentUser) =>
          currentUser
            ? { ...currentUser, ...updatedUser }
            : currentUser
      );

      setDraftUsername(null);
    },
  });

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [avatarError, setAvatarError] = useState("");

  const avatarMutation = useMutation({
    mutationFn: uploadAvatar,
    onSuccess: (updatedUser) => {
      queryClient.setQueryData<AuthUser>(
        ["auth", "currentUser"],
        (currentUser) =>
          currentUser
            ? { ...currentUser, ...updatedUser }
            : currentUser
      );
    },
  });

  function handleAvatarChange(file: File | undefined) {
    if (!file) return;

    setAvatarError("");
    avatarMutation.reset();

    const allowedTypes = [
      "image/jpeg",
      "image/png",
      "image/webp",
    ];

    if (!allowedTypes.includes(file.type)) {
      setAvatarError("Choose a JPG, PNG, or WebP image.");
      return;
    }

    if (file.size > 2 * 1024 * 1024) {
      setAvatarError("The image must be smaller than 2 MB.");
      return;
    }

    avatarMutation.mutate(file);
  }

  if (isPending) {
    return <p role="status">Loading profile...</p>;
  }

  if (isError) {
    return <p role="alert">Failed to load profile.</p>;
  }

  return (
    <section className="mx-auto w-full max-w-5xl p-6">
      <header className="border-b border-gray-200 pb-5">
        <p className="text-xs font-bold uppercase tracking-widest text-[#c2410c]">
          Your account
        </p>

        <h1 className="mt-1 text-2xl font-bold text-[#1a1a2e]">
          Profile
        </h1>

        <p className="mt-1 text-sm text-[#5a5a72]">
          This is how teammates see you across TeamRoom.
        </p>
      </header>
      <div className="mt-6 grid gap-6 lg:grid-cols-[280px_minmax(0,1fr)]">
        <aside className="rounded-xl border border-gray-200 bg-white p-5">
          <div className="flex flex-col items-center gap-4 text-center">
            <div className="flex size-28 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#1a1a2e] text-white">
              {user.avatarUrl ? (
                <img
                  src={user.avatarUrl}
                  alt="Your profile avatar"
                  className="size-full object-cover"
                />
              ) : (
                <UserRound className="size-7" aria-hidden="true" />
              )}
            </div>

            <div>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="hidden"
                onChange={(event) => {
                  handleAvatarChange(event.target.files?.[0]);
                  event.target.value = "";
                }}
              />

              <button
                type="button"
                disabled={avatarMutation.isPending}
                onClick={() => fileInputRef.current?.click()}
                className="rounded-md border border-[#cfd3da] bg-white px-3 py-2 text-[13px] font-bold text-[#1a1a2e] hover:bg-gray-50 disabled:opacity-50"
              >
                {avatarMutation.isPending
                  ? "Uploading..."
                  : "Change photo"}
              </button>

              <p className="mt-1 text-xs text-gray-500">
                JPG, PNG, or WebP. Maximum 2 MB.
              </p>
            </div>
          </div>

          {avatarError && (
            <p role="alert" className="mt-2 text-sm text-red-600">
              {avatarError}
            </p>
          )}

          {avatarMutation.isError && (
            <p role="alert" className="mt-2 text-sm text-red-600">
              {avatarMutation.error.message}
            </p>
          )}

          {avatarMutation.isSuccess && (
            <p role="status" className="mt-2 text-sm text-green-700">
              Profile photo updated successfully.
            </p>
          )}
        </aside>
        <div className="rounded-xl border border-gray-200 bg-white p-5">
          <form
            onSubmit={(event) => {
              event.preventDefault();
              mutation.mutate({ username: username.trim() });
            }}
            className="max-w-md space-y-4"
          >
            <div className="flex flex-col gap-1">
              <label
                htmlFor="username"
                className="text-[13px] font-bold text-[#1a1a2e]"
              >
                Username
              </label>

              <input
                id="username"
                type="text"
                value={username}
                onChange={(event) => {
                  setDraftUsername(event.target.value);
                  mutation.reset();
                }}
                minLength={3}
                maxLength={30}
                required
                className="h-9 w-full rounded-md border border-[#cfd3da] bg-white px-2.5 text-sm focus:border-[#c2410c] focus:outline-none"
              />
            </div>

            <div>
              <p className="text-[13px] font-bold">Email</p>
              <p className="mt-1 text-sm text-gray-600">{user.email}</p>
            </div>

            {mutation.isError && (
              <p role="alert" className="text-sm text-red-600">
                {mutation.error.message}
              </p>
            )}

            {mutation.isSuccess && !mutation.isPending && (
              <p role="status" className="text-sm text-green-700">
                Profile updated successfully.
              </p>
            )}

            <button
              type="submit"
              disabled={
                mutation.isPending ||
                username.trim().length < 3 ||
                username.trim() === user.username
              }
              className="h-9 rounded-md bg-[#FF6B35] px-4 text-sm font-bold text-[#1a1a2e] hover:bg-[#E85A2A] disabled:opacity-50"
            >
              {mutation.isPending ? "Saving..." : "Save profile"}
            </button>
          </form>
        </div>
      </div>
    </section>
  );
}