
const BASE_URL = process.env.BASE_URL || "https://localhost:8443";
const API_KEY = process.env.TEAMROOM_API_KEY || "tr_e8fef49e779b3c86abc278dbe0527c0f082ccec97c4ccfdb1b9c100e4eca9b1a";
const RUN_WRITES = process.env.RUN_WRITES === "1";

if (!API_KEY) {
  console.error("Missing TEAMROOM_API_KEY");
  process.exit(1);
}

async function request(method, path, body) {
  const res = await fetch(`${BASE_URL}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${API_KEY}`,
      ...(body ? { "Content-Type": "application/json" } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });

  const raw = await res.text();
  let data;

  try {
    data = JSON.parse(raw);
  } catch {
    data = raw;
  }

  console.log(`\n=== ${method} ${path} ===`);
  console.log(`Status: ${res.status}`);
  console.log("Response:");
  console.log(JSON.stringify(data, null, 2));

  const rateHeaders = {};

  for (const [name, value] of res.headers) {
    if (/ratelimit|retry-after/i.test(name)) {
      rateHeaders[name] = value;
    }
  }

  if (Object.keys(rateHeaders).length) {
    console.log("Rate-limit headers:", rateHeaders);
  }

  return { ok: res.ok, data };
}

async function main() {
  const list = await request(
    "GET",
    "/api/public/tasks?page=1&limit=2",
  );

  const tasks = Array.isArray(list.data?.tasks)
    ? list.data.tasks
    : Array.isArray(list.data?.data)
      ? list.data.data
      : Array.isArray(list.data?.data?.tasks)
        ? list.data.data.tasks
        : [];

  const firstTask = tasks[0];

  if (firstTask?.id) {
    await request("GET", `/api/public/tasks/${firstTask.id}`);
  } else {
    console.log("\nNo existing task found for GET by ID.");
  }

  if (!RUN_WRITES) {
    console.log("\nPOST, PUT and DELETE skipped.");
    console.log("Run with RUN_WRITES=1 to test them.");
    return;
  }

  const teams = list.data?.filters?.teams ?? [];
  const team = teams.find(
    (t) => t.role === "OWNER" || t.role === "MANAGER",
  );

  const teamId = process.env.TEAM_ID || team?.id;

  if (!teamId) {
    console.log("\nNo writable team found.");
    console.log("Set TEAM_ID to a team where you can create tasks.");
    return;
  }

  let createdTaskId;

  try {
    const created = await request("POST", "/api/public/tasks", {
      title: "Temporary API documentation test",
      description: "Created by test-public-api.mjs",
      teamId,
      status: "TODO",
    });

    createdTaskId =
      created.data?.task?.id ??
      created.data?.data?.id ??
      created.data?.data?.task?.id ??
      created.data?.id;

    if (!created.ok || !createdTaskId) {
      console.log("\nCould not create a test task.");
      return;
    }

    await request(
      "PUT",
      `/api/public/tasks/${createdTaskId}`,
      { status: "IN_PROGRESS" },
    );
  } finally {
    if (createdTaskId) {
      await request(
        "DELETE",
        `/api/public/tasks/${createdTaskId}`,
      );
    }
  }
}

main().catch((error) => {
  console.error("Test failed:", error.message);
  process.exitCode = 1;
});
