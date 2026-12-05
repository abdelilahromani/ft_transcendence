import { useState } from "react";
import { Bell } from "lucide-react";
import { useNavigate } from "react-router-dom";
import type { AppNotification } from "../../types/notification";
import {
  useMarkNotificationRead,
  useNotifications,
} from "../../hooks/useNotification";

function getRelatedItemPath({ eventType, targetPath }: AppNotification) {
  // Older decision notifications linked to the profile without a request ID.
  if (targetPath === "/app/profile") {
    if (eventType === "ADMIN_ACCESS_APPROVED") {
      return "/app/profile/admin-access?status=APPROVED";
    }
    if (eventType === "ADMIN_ACCESS_REJECTED") {
      return "/app/profile/admin-access?status=REJECTED";
    }
  }
  return targetPath;
}

export default function Notifications() {
  const [page, setPage] = useState(1);
  const notificationsQuery = useNotifications(page);
  const markRead = useMarkNotificationRead();
  const navigate = useNavigate();
  const notifications = notificationsQuery.data?.notifications ?? [];

  function openRelatedItem(notification: AppNotification) {
    const targetPath = getRelatedItemPath(notification);
    if (!targetPath) return;

    markRead.reset();

    if (notification.readAt === null) {
      markRead.mutate(notification.id);
    }

    navigate(targetPath);
  }

  return (
    <div className="mx-auto max-w-5xl px-6 py-10 sm:px-8">
      <header className="border-b border-ink-200 pb-8">
        <p className="font-mono text-xs uppercase tracking-[0.16em] text-brand-700">
          Your updates
        </p>
        <h1 className="mt-2 text-4xl font-bold text-ink-900">
          Notifications
        </h1>
        {!notificationsQuery.isPending && !notificationsQuery.isError && (
          <p className="mt-3 text-ink-600">
            {notificationsQuery.data?.unreadCount ?? 0} unread
          </p>
        )}
      </header>

      {markRead.isError && (
        <p role="alert" className="mt-6 text-sm text-red-700">
          Could not mark the notification as read. Please try again.
        </p>
      )}

      {notificationsQuery.isPending ? (
        <p className="mt-8 text-ink-600">Loading notifications…</p>
      ) : notificationsQuery.isError ? (
        <div className="mt-8">
          <p role="alert">Could not load notifications.</p>
          <button
            type="button"
            onClick={() => void notificationsQuery.refetch()}
            className="mt-3 font-semibold text-brand-700"
          >
            Retry
          </button>
        </div>
      ) : notifications.length === 0 ? (
        <div className="mt-8 rounded-xl border border-ink-200 bg-white p-10 text-center">
          <Bell className="mx-auto text-ink-400" aria-hidden="true" />
          <p className="mt-3 text-ink-600">No notifications yet.</p>
        </div>
      ) : (
        <ul className="mt-8 space-y-3">
          {notifications.map((notification) => (
            <li
              key={notification.id}
              className={`rounded-xl border p-5 ${
                notification.readAt === null
                  ? "border-brand-200 bg-brand-50"
                  : "border-ink-200 bg-white"
              }`}
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="font-semibold text-ink-900">
                    {notification.title}
                  </h2>
                  <p className="mt-1 text-sm text-ink-600">
                    {notification.body}
                  </p>
                  <time
                    dateTime={notification.createdAt}
                    className="mt-2 block text-xs text-ink-500"
                  >
                    {new Date(notification.createdAt).toLocaleString()}
                  </time>
                </div>

                {notification.readAt === null && (
                  <button
                    type="button"
                    disabled={markRead.isPending}
                    onClick={() => markRead.mutate(notification.id)}
                    className="text-sm font-semibold text-brand-700 disabled:opacity-50"
                  >
                    Mark as read
                  </button>
                )}
              </div>

              {notification.targetPath && (
                <button
                  type="button"
                  onClick={() => openRelatedItem(notification)}
                  className="mt-4 inline-block text-sm font-semibold text-brand-700"
                >
                  View related item →
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {!notificationsQuery.isError &&
        !notificationsQuery.isPending &&
        (notificationsQuery.data?.pagination.totalPages ?? 0) > 1 && (
          <nav aria-label="Notification pages" className="mt-6 flex items-center justify-between">
            <button
              type="button"
              disabled={page === 1}
              onClick={() => setPage((current) => current - 1)}
              className="font-semibold text-brand-700 disabled:opacity-50"
            >
              Previous
            </button>
            <span className="text-sm text-ink-600">
              Page {page} of {notificationsQuery.data?.pagination.totalPages}
            </span>
            <button
              type="button"
              disabled={page >= (notificationsQuery.data?.pagination.totalPages ?? 0)}
              onClick={() => setPage((current) => current + 1)}
              className="font-semibold text-brand-700 disabled:opacity-50"
            >
              Next
            </button>
          </nav>
        )}
    </div>
  );
}
