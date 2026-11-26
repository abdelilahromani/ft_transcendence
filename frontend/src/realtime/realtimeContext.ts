import { createContext } from "react";

export type ConnectionStatus =
  | "connecting"
  | "connected"
  | "disconnected";

export type RealtimeContextValue = {
  connectionStatus: ConnectionStatus;
  onlineUserIds: ReadonlySet<string>;
  isOnline: (userId: string) => boolean;
  presenceReady: boolean;
};

export const RealtimeContext =
  createContext<RealtimeContextValue | null>(null);
