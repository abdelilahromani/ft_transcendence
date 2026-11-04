import assert from "node:assert/strict";
import test from "node:test";
import { PresenceStore } from "../src/sockets/presence.store";

test("presence store tracks a user across multiple sockets", () => {
  const presenceStore = new PresenceStore();

  assert.equal(presenceStore.connect("user-1", "socket-1"), true);
  assert.equal(presenceStore.isOnline("user-1"), true);

  assert.equal(presenceStore.connect("user-1", "socket-2"), false);
  assert.equal(presenceStore.connect("user-1", "socket-2"), false);

  assert.equal(presenceStore.disconnect("user-1", "unknown"), false);
  assert.equal(presenceStore.disconnect("user-1", "socket-1"), false);
  assert.equal(presenceStore.isOnline("user-1"), true);

  assert.equal(presenceStore.disconnect("user-1", "socket-2"), true);
  assert.equal(presenceStore.isOnline("user-1"), false);
  assert.equal(presenceStore.disconnect("user-1", "socket-2"), false);
});

test("presence store returns only online users", () => {
  const presenceStore = new PresenceStore();

  presenceStore.connect("user-1", "socket-1");
  presenceStore.connect("user-3", "socket-3");

  assert.deepEqual(
    presenceStore.getOnlineUserIds(["user-1", "user-2", "user-3"]),
    ["user-1", "user-3"],
  );
});
