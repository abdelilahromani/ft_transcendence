export class PresenceStore {
  private readonly socketsByUser = new Map<string, Set<string>>();

  connect(userId: string, socketId: string): boolean {
    const existingSockets = this.socketsByUser.get(userId);

    if (existingSockets) {
      existingSockets.add(socketId);
      return false;
    }

    this.socketsByUser.set(userId, new Set([socketId]));
    return true;
  }

  disconnect(userId: string, socketId: string): boolean {
    const sockets = this.socketsByUser.get(userId);

    if (!sockets || !sockets.delete(socketId)) {
      return false;
    }

    if (sockets.size > 0) {
      return false;
    }

    this.socketsByUser.delete(userId);
    return true;
  }

  isOnline(userId: string) {
    return (this.socketsByUser.get(userId)?.size ?? 0) > 0;
  }

  getOnlineUserIds(userIds: string[]) {
    return userIds.filter((userId) => this.isOnline(userId));
  }
}
