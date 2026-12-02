export type AppNotification = {
  id: string;
  recipientId: string;
  actorId: string | null;
  eventType: string;
  title: string;
  body: string;
  targetPath: string | null;
  readAt: string | null;
  createdAt: string;
};

export type NotificationListResponse = {
  notifications: AppNotification[];
  unreadCount: number;
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
};
