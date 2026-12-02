import type { NotificationListResponse } from "../types/notification";
import { apiRequest } from "./apiClient";

export function getNotifications(page = 1) {
  return apiRequest<NotificationListResponse>(`/notifications?page=${page}`);
}

export function markNotificationRead(notificationId: string) {
  return apiRequest<void>(`/notifications/${notificationId}/read`, {
    method: "PATCH",
  });
}
