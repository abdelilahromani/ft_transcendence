import assert from "node:assert/strict";
import test from "node:test";
import { GlobalRole } from "../src/generated/prisma/enums";
import {
  canAccessAdminConsole,
  canCreateTeams,
  canManagePlatformUsers,
  canRequestAdminAccess,
  canReviewAdminAccessRequests,
  getGlobalPermissions,
  isSystemAdmin,
} from "../src/services/global-permission.service";

test("global permissions separate SUPER_ADMIN, ADMIN, and USER accounts", () => {
  assert.deepEqual(getGlobalPermissions(GlobalRole.SUPER_ADMIN), {
    canRequestAdminAccess: false,
    canAccessAdminConsole: true,
    canReviewAdminAccessRequests: true,
    canManagePlatformUsers: true,
    canCreateTeams: true,
  });
  assert.equal(isSystemAdmin(GlobalRole.SUPER_ADMIN), true);
  assert.equal(canRequestAdminAccess(GlobalRole.SUPER_ADMIN), false);
  assert.equal(canAccessAdminConsole(GlobalRole.SUPER_ADMIN), true);
  assert.equal(canReviewAdminAccessRequests(GlobalRole.SUPER_ADMIN), true);
  assert.equal(canManagePlatformUsers(GlobalRole.SUPER_ADMIN), true);
  assert.equal(canCreateTeams(GlobalRole.SUPER_ADMIN), true);

  assert.deepEqual(getGlobalPermissions(GlobalRole.ADMIN), {
    canRequestAdminAccess: false,
    canAccessAdminConsole: false,
    canReviewAdminAccessRequests: false,
    canManagePlatformUsers: false,
    canCreateTeams: true,
  });
  assert.equal(isSystemAdmin(GlobalRole.ADMIN), false);
  assert.equal(canRequestAdminAccess(GlobalRole.ADMIN), false);
  assert.equal(canAccessAdminConsole(GlobalRole.ADMIN), false);
  assert.equal(canReviewAdminAccessRequests(GlobalRole.ADMIN), false);
  assert.equal(canManagePlatformUsers(GlobalRole.ADMIN), false);
  assert.equal(canCreateTeams(GlobalRole.ADMIN), true);

  assert.deepEqual(getGlobalPermissions(GlobalRole.USER), {
    canRequestAdminAccess: true,
    canAccessAdminConsole: false,
    canReviewAdminAccessRequests: false,
    canManagePlatformUsers: false,
    canCreateTeams: false,
  });
  assert.equal(isSystemAdmin(GlobalRole.USER), false);
  assert.equal(canRequestAdminAccess(GlobalRole.USER), true);
  assert.equal(canAccessAdminConsole(GlobalRole.USER), false);
  assert.equal(canReviewAdminAccessRequests(GlobalRole.USER), false);
  assert.equal(canManagePlatformUsers(GlobalRole.USER), false);
  assert.equal(canCreateTeams(GlobalRole.USER), false);
});

test("legacy global roles receive no advanced-permission capabilities", () => {
  for (const role of [GlobalRole.MODERATOR, GlobalRole.GUEST]) {
    assert.equal(isSystemAdmin(role), false);
    assert.equal(canRequestAdminAccess(role), false);
    assert.equal(canAccessAdminConsole(role), false);
    assert.equal(canReviewAdminAccessRequests(role), false);
    assert.equal(canManagePlatformUsers(role), false);
    assert.equal(canCreateTeams(role), false);
    assert.equal(
      Object.values(getGlobalPermissions(role)).some(Boolean),
      false,
    );
  }
});

test("the centralized permission matrix cannot be mutated at runtime", () => {
  const adminPermissions = getGlobalPermissions(GlobalRole.ADMIN);

  assert.equal(Object.isFrozen(adminPermissions), true);
  assert.throws(() => {
    Object.assign(adminPermissions, { canCreateTeams: false });
  }, TypeError);
  assert.equal(canCreateTeams(GlobalRole.ADMIN), true);
});
