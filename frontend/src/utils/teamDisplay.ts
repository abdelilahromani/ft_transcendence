import type { TeamRole } from "../types/team";

const teamColors = [
  "var(--color-brand-700)",
  "var(--color-ink-600)",
  "var(--color-id-blue)",
  "var(--color-id-teal)",
  "var(--color-id-purple)",
];
const avatarColors = [
  "var(--color-id-rose)",
  "var(--color-id-cyan)",
  "var(--color-id-violet)",
  "var(--color-id-green)",
  "var(--color-id-amber)",
  "var(--color-id-blue)",
  "var(--color-id-purple)",
];

export function getTeamColor(teamId: string) {
  return teamColors[getStablePaletteIndex(teamId, teamColors.length)];
}

export function getAvatarColor(value: string) {
  return avatarColors[getStablePaletteIndex(value, avatarColors.length)];
}

export function getTeamInitials(name: string) {
  return name
    .split(" ")
    .filter(Boolean)
    .map((word) => word[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

export function getTeamRoleStyle(role: TeamRole | "ADMIN") {
  if (role === "ADMIN") {
    return "border-brand-300 bg-brand-50 text-brand-700";
  }

  if (role === "MANAGER") {
    return "border-blue-200 bg-blue-50 text-blue-700";
  }

  return "border-ink-300 bg-white text-ink-600";
}

export function formatTeamDate(value: string) {
  return new Intl.DateTimeFormat("en", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date(value));
}

function getStablePaletteIndex(value: string, paletteLength: number) {
  let hash = 0;

  for (const character of value) {
    hash = (hash * 31 + character.charCodeAt(0)) >>> 0;
  }

  return hash % paletteLength;
}
