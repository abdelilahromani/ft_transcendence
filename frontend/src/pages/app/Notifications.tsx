import { useState } from "react";
import { Bell } from "lucide-react";
import { useNavigate } from "react-router-dom";
import {
  useMarkNotificationRead,
  useNotifications,
} from "../../hooks/useNotification";

export default function Notifications() {
  const [page, setPage] = useState(1);
  const notificationsQuery = useNotifications(page);
  const markRead = useMarkNotificationRead();
  const navigate = useNavigate();
  const notifications = notificationsQuery.data?.notifications ?? [];

  async function openRelatedItem(
    notificationId: string,
    targetPath: string,
    isUnread: boolean,
  ) {
    markRead.reset();

    if (isUnread) {
      try {
        await markRead.mutateAsync(notificationId);
      } catch {
        return;
      }
    }

    navigate(targetPath);
  }

  return (
    <div className="mx-auto max-w-5xl px-6 py-10 sm:px-8">
      <header className="border-b border-gray-200 pb-8">
        <p className="font-mono text-xs uppercase tracking-[0.16em] text-[#c54c25]">
          Your updates
        </p>
        <h1 className="mt-2 text-4xl font-bold text-[#19192f]">
          Notifications
        </h1>
        {!notificationsQuery.isPending && !notificationsQuery.isError && (
          <p className="mt-3 text-[#55556e]">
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
        <p className="mt-8 text-[#55556e]">Loading notifications…</p>
      ) : notificationsQuery.isError ? (
        <div className="mt-8">
          <p role="alert">Could not load notifications.</p>
          <button
            type="button"
            onClick={() => void notificationsQuery.refetch()}
            className="mt-3 font-semibold text-[#c54c25]"
          >
            Retry
          </button>
        </div>
      ) : notifications.length === 0 ? (
        <div className="mt-8 rounded-xl border border-gray-200 bg-white p-10 text-center">
          <Bell className="mx-auto text-gray-400" aria-hidden="true" />
          <p className="mt-3 text-[#55556e]">No notifications yet.</p>
        </div>
      ) : (
        <ul className="mt-8 space-y-3">
          {notifications.map((notification) => (
            <li
              key={notification.id}
              className={`rounded-xl border p-5 ${
                notification.readAt === null
                  ? "border-orange-200 bg-[#fff8f3]"
                  : "border-gray-200 bg-white"
              }`}
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="font-semibold text-[#19192f]">
                    {notification.title}
                  </h2>
                  <p className="mt-1 text-sm text-[#55556e]">
                    {notification.body}
                  </p>
                  <time
                    dateTime={notification.createdAt}
                    className="mt-2 block text-xs text-[#77778c]"
                  >
                    {new Date(notification.createdAt).toLocaleString()}
                  </time>
                </div>

                {notification.readAt === null && (
                  <button
                    type="button"
                    disabled={markRead.isPending}
                    onClick={() => markRead.mutate(notification.id)}
                    className="text-sm font-semibold text-[#c54c25] disabled:opacity-50"
                  >
                    Mark as read
                  </button>
                )}
              </div>

              {notification.targetPath && (
                <button
                  type="button"
                  disabled={markRead.isPending}
                  onClick={() =>
                    void openRelatedItem(
                      notification.id,
                      notification.targetPath ?? "/app",
                      notification.readAt === null,
                    )
                  }
                  className="mt-4 inline-block text-sm font-semibold text-[#c54c25] disabled:opacity-50"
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
              className="font-semibold text-[#c54c25] disabled:opacity-50"
            >
              Previous
            </button>
            <span className="text-sm text-[#55556e]">
              Page {page} of {notificationsQuery.data?.pagination.totalPages}
            </span>
            <button
              type="button"
              disabled={page >= (notificationsQuery.data?.pagination.totalPages ?? 0)}
              onClick={() => setPage((current) => current + 1)}
              className="font-semibold text-[#c54c25] disabled:opacity-50"
            >
              Next
            </button>
          </nav>
        )}
    </div>
  );
}
