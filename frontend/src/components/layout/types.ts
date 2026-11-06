import type { GlobalRole } from "../ui";

export type AppShellUser = {
  username: string;
  email?: string;
  avatarUrl?: string | null;
  globalRole: GlobalRole;
};

export type AppShellTeam = {
  id: string;
  name: string;
  colour?: string;
};
