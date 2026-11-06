import type {
  PermissionRole,
  PermissionRow,
} from "./PermissionMatrix";

export type TeamPermissionRole = "OWNER" | "MANAGER" | "MEMBER";

export const teamPermissionRoles: PermissionRole<TeamPermissionRole>[] = [
  {
    key: "OWNER",
    label: "Owner",
    description: "Full control",
    tone: "accent",
  },
  {
    key: "MANAGER",
    label: "Manager",
    description: "Member support",
    tone: "brand",
  },
  {
    key: "MEMBER",
    label: "Member",
    description: "Team access",
    tone: "neutral",
  },
];

export const teamPermissionRows: PermissionRow<TeamPermissionRole>[] = [
  {
    key: "view-team",
    label: "View team and members",
    access: {
      OWNER: { level: "allowed" },
      MANAGER: { level: "allowed" },
      MEMBER: { level: "allowed" },
    },
  },
  {
    key: "invite-members",
    label: "Add members",
    description: "Add an existing user to the team.",
    access: {
      OWNER: { level: "allowed" },
      MANAGER: { level: "allowed" },
      MEMBER: { level: "denied" },
    },
  },
  {
    key: "remove-members",
    label: "Remove members",
    access: {
      OWNER: {
        level: "allowed",
        note: "Can remove managers and members.",
      },
      MANAGER: {
        level: "limited",
        note: "Can remove members only.",
      },
      MEMBER: { level: "denied" },
    },
  },
  {
    key: "change-roles",
    label: "Change member roles",
    description: "Promote a member or change a manager back to member.",
    access: {
      OWNER: { level: "allowed" },
      MANAGER: { level: "denied" },
      MEMBER: { level: "denied" },
    },
  },
  {
    key: "edit-team",
    label: "Edit team details",
    access: {
      OWNER: { level: "allowed" },
      MANAGER: { level: "denied" },
      MEMBER: { level: "denied" },
    },
  },
  {
    key: "transfer-ownership",
    label: "Transfer ownership",
    access: {
      OWNER: { level: "allowed" },
      MANAGER: { level: "denied" },
      MEMBER: { level: "denied" },
    },
  },
  {
    key: "delete-team",
    label: "Delete team",
    access: {
      OWNER: { level: "allowed" },
      MANAGER: { level: "denied" },
      MEMBER: { level: "denied" },
    },
  },
  {
    key: "leave-team",
    label: "Leave team",
    description: "The owner must transfer ownership or delete the team first.",
    access: {
      OWNER: { level: "denied" },
      MANAGER: { level: "allowed" },
      MEMBER: { level: "allowed" },
    },
  },
];
