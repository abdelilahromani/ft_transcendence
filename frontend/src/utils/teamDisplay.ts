import type { TeamRole } from "../types/team";

const teamColors = ["#ff6836", "#55556e", "#2563eb", "#15847b", "#9333ea"];

export function getTeamColor(teamId: string) {
  const value = [...teamId].reduce(
    (total, char) => total + char.charCodeAt(0),
    0,
  );

  return teamColors[value % teamColors.length];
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

export function getTeamRoleStyle(role: TeamRole) {
  if (role === "OWNER") {
    return "border-[#ff9b77] bg-[#fff7f3] text-[#c53c08]";
  }

  if (role === "MANAGER") {
    return "border-blue-200 bg-blue-50 text-blue-700";
  }

  return "border-gray-300 bg-white text-[#55556e]";
}

export function formatTeamDate(value: string) {
  return new Intl.DateTimeFormat("en", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date(value));
}
