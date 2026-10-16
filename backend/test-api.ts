const BASE_URL = process.env.API_URL ?? "http://localhost:3000";

const API_KEY = "tr_test_ayoub_123456789";

const TEAMROOM_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const SIDE_PROJECT_ID = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";

const SARA_ID = "22222222-2222-4222-8222-222222222222";
const FAKE_USER_ID = "99999999-9999-4999-8999-999999999999";
const FAKE_TASK_ID = "99999999-9999-4999-8999-999999999999";

const GREEN = "\x1b[32m";
const RED = "\x1b[31m";
const YELLOW = "\x1b[33m";
const CYAN = "\x1b[36m";
const RESET = "\x1b[0m";

type TestContext = {
  createdTaskId: string | null;
};

type TestCase = {
  name: string;
  run: (ctx: TestContext) => Promise<void>;
};

const ctx: TestContext = {
  createdTaskId: null,
};

let passed = 0;
let total = 0;

function expect(condition: boolean, message: string) {
  if (!condition) {
    throw new Error(message);
  }
}

function authHeaders() {
  return {
    Authorization: `Bearer ${API_KEY}`,
    "Content-Type": "application/json",
  };
}

async function api(path: string, options: RequestInit = {}) {
  return fetch(`${BASE_URL}${path}`, options);
}

async function runTest(test: TestCase) {
  total++;

  try {
    await test.run(ctx);
    passed++;
    console.log(`${GREEN}[OK]${RESET} ${test.name}`);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);

    console.log(`${RED}[KO]${RESET} ${test.name}`);
    console.log(`     ${RED}${message}${RESET}`);
  }
}

const tests: TestCase[] = [
  {
    name: "Reject request without API key",
    run: async () => {
      const res = await api("/api/public/tasks");

      expect(res.status === 401, `Expected 401, got ${res.status}`);
    },
  },

  {
    name: "Reject invalid API key",
    run: async () => {
      const res = await api("/api/public/tasks", {
        headers: {
          Authorization: "Bearer invalid_key",
        },
      });

      expect(res.status === 401, `Expected 401, got ${res.status}`);
    },
  },

  {
    name: "Reject invalid authorization scheme",
    run: async () => {
      const res = await api("/api/public/tasks", {
        headers: {
          Authorization: `Basic ${API_KEY}`,
        },
      });

      expect(res.status === 401, `Expected 401, got ${res.status}`);
    },
  },

  {
    name: "GET accessible tasks",
    run: async () => {
      const res = await api("/api/public/tasks", {
        headers: authHeaders(),
      });

      const body = await res.json();

      expect(res.status === 200, `Expected 200, got ${res.status}`);
      expect(Array.isArray(body.tasks), "tasks should be an array");
      expect(body.pagination !== undefined, "pagination is missing");
    },
  },

  {
    name: "User cannot see tasks from inaccessible team",
    run: async () => {
      const res = await api(`/api/public/tasks?teamId=${SIDE_PROJECT_ID}`, {
        headers: authHeaders(),
      });

      const body = await res.json();

      expect(res.status === 200, `Expected 200, got ${res.status}`);
      expect(body.tasks.length === 0, "Expected 0 inaccessible tasks");
    },
  },

  {
    name: "Status filter works",
    run: async () => {
      const res = await api("/api/public/tasks?status=TODO", {
        headers: authHeaders(),
      });

      const body = await res.json();

      expect(res.status === 200, `Expected 200, got ${res.status}`);

      for (const task of body.tasks) {
        expect(task.status === "TODO", `Expected TODO, got ${task.status}`);
      }
    },
  },

  {
    name: "Team filter works",
    run: async () => {
      const res = await api(`/api/public/tasks?teamId=${TEAMROOM_ID}`, {
        headers: authHeaders(),
      });

      const body = await res.json();

      expect(res.status === 200, `Expected 200, got ${res.status}`);

      for (const task of body.tasks) {
        expect(task.teamId === TEAMROOM_ID, `Unexpected teamId ${task.teamId}`);
      }
    },
  },

  {
    name: "Assignee filter works",
    run: async () => {
      const res = await api(`/api/public/tasks?assigneeId=${SARA_ID}`, {
        headers: authHeaders(),
      });

      const body = await res.json();

      expect(res.status === 200, `Expected 200, got ${res.status}`);

      for (const task of body.tasks) {
        expect(
          task.assigneeId === SARA_ID,
          `Unexpected assignee ${task.assigneeId}`,
        );
      }
    },
  },

  {
    name: "Text search works",
    run: async () => {
      const res = await api("/api/public/tasks?search=nginx", {
        headers: authHeaders(),
      });

      const body = await res.json();

      expect(res.status === 200, `Expected 200, got ${res.status}`);
      expect(body.tasks.length > 0, "Expected at least one search result");

      for (const task of body.tasks) {
        const text = `${task.title} ${task.description ?? ""}`.toLowerCase();

        expect(
          text.includes("nginx"),
          `Task "${task.title}" does not match nginx`,
        );
      }
    },
  },

  {
    name: "Deadline filter works",
    run: async () => {
      const from = encodeURIComponent("2026-10-20T00:00:00Z");

      const res = await api(`/api/public/tasks?deadlineFrom=${from}`, {
        headers: authHeaders(),
      });

      const body = await res.json();

      expect(res.status === 200, `Expected 200, got ${res.status}`);

      for (const task of body.tasks) {
        expect(task.deadline !== null, "Task deadline should not be null");

        expect(
          new Date(task.deadline) >= new Date("2026-10-20T00:00:00Z"),
          `Unexpected deadline ${task.deadline}`,
        );
      }
    },
  },

  {
    name: "Sorting works",
    run: async () => {
      const res = await api(
        "/api/public/tasks?sort=title&order=asc&limit=100",
        {
          headers: authHeaders(),
        },
      );

      const body = await res.json();

      expect(res.status === 200, `Expected 200, got ${res.status}`);

      const titles = body.tasks.map((task: any) => task.title);
      const sorted = [...titles].sort((a, b) => a.localeCompare(b));

      expect(
        JSON.stringify(titles) === JSON.stringify(sorted),
        "Tasks are not sorted by title ascending",
      );
    },
  },

  {
    name: "Pagination works",
    run: async () => {
      const res = await api("/api/public/tasks?page=1&limit=2", {
        headers: authHeaders(),
      });

      const body = await res.json();

      expect(res.status === 200, `Expected 200, got ${res.status}`);
      expect(body.tasks.length <= 2, "Returned more than 2 tasks");
      expect(body.pagination.page === 1, "Expected page 1");
      expect(body.pagination.limit === 2, "Expected limit 2");
      expect(
        typeof body.pagination.total === "number",
        "pagination.total is missing",
      );
      expect(
        typeof body.pagination.totalPages === "number",
        "pagination.totalPages is missing",
      );
    },
  },

  {
    name: "Reject invalid status query",
    run: async () => {
      const res = await api("/api/public/tasks?status=HELLO", {
        headers: authHeaders(),
      });

      expect(res.status === 400, `Expected 400, got ${res.status}`);
    },
  },

  {
    name: "Reject creating task in inaccessible team",
    run: async () => {
      const res = await api("/api/public/tasks", {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({
          title: "Forbidden task",
          teamId: SIDE_PROJECT_ID,
        }),
      });

      expect(res.status === 403, `Expected 403, got ${res.status}`);
    },
  },

  {
    name: "Reject assignee who is not team member",
    run: async () => {
      const res = await api("/api/public/tasks", {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({
          title: "Invalid assignee task",
          teamId: TEAMROOM_ID,
          assigneeId: FAKE_USER_ID,
        }),
      });

      expect(res.status === 400, `Expected 400, got ${res.status}`);
    },
  },

  {
    name: "Create task",
    run: async (ctx) => {
      const res = await api("/api/public/tasks", {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({
          title: "Moulinette test task",
          description: "Temporary task created by test-api.ts",
          status: "TODO",
          deadline: "2026-10-30T18:00:00Z",
          teamId: TEAMROOM_ID,
          assigneeId: SARA_ID,
        }),
      });

      const body = await res.json();

      expect(res.status === 201, `Expected 201, got ${res.status}`);
      expect(body.task !== undefined, "Response has no task");
      expect(body.task.id !== undefined, "Created task has no id");
      expect(
        body.task.title === "Moulinette test task",
        "Unexpected task title",
      );

      ctx.createdTaskId = body.task.id;
    },
  },

  {
    name: "Get created task by ID",
    run: async (ctx) => {
      expect(ctx.createdTaskId !== null, "No task was created");

      const res = await api(`/api/public/tasks/${ctx.createdTaskId}`, {
        headers: authHeaders(),
      });

      const body = await res.json();

      expect(res.status === 200, `Expected 200, got ${res.status}`);
      expect(body.task.id === ctx.createdTaskId, "Wrong task returned");
    },
  },

  {
    name: "Update created task",
    run: async (ctx) => {
      expect(ctx.createdTaskId !== null, "No task was created");

      const res = await api(`/api/public/tasks/${ctx.createdTaskId}`, {
        method: "PUT",
        headers: authHeaders(),
        body: JSON.stringify({
          title: "Updated moulinette task",
          status: "IN_PROGRESS",
        }),
      });

      const body = await res.json();

      expect(res.status === 200, `Expected 200, got ${res.status}`);
      expect(
        body.task.title === "Updated moulinette task",
        "Task title was not updated",
      );
      expect(body.task.status === "IN_PROGRESS", "Task status was not updated");
    },
  },

  {
    name: "Get unknown task returns 404",
    run: async () => {
      const res = await api(`/api/public/tasks/${FAKE_TASK_ID}`, {
        headers: authHeaders(),
      });

      expect(res.status === 404, `Expected 404, got ${res.status}`);
    },
  },

  {
    name: "Delete created task",
    run: async (ctx) => {
      expect(ctx.createdTaskId !== null, "No task was created");

      const res = await api(`/api/public/tasks/${ctx.createdTaskId}`, {
        method: "DELETE",
        headers: authHeaders(),
      });

      expect(res.status === 200, `Expected 200, got ${res.status}`);
    },
  },

  {
    name: "Deleted task is no longer accessible",
    run: async (ctx) => {
      expect(ctx.createdTaskId !== null, "No task was created");

      const res = await api(`/api/public/tasks/${ctx.createdTaskId}`, {
        headers: authHeaders(),
      });

      expect(res.status === 404, `Expected 404, got ${res.status}`);

      ctx.createdTaskId = null;
    },
  },

  {
    name: "Rate limit allows requests before limit",
    run: async () => {
      const res = await api("/api/public/tasks", {
        headers: authHeaders(),
      });

      expect(res.status !== 429, "Rate limit triggered too early");
    },
  },

  {
    name: "Rate limit returns 429 after too many requests",
    run: async () => {
      let got429 = false;

      for (let i = 0; i < 70; i++) {
        const res = await api("/api/public/tasks", {
          headers: authHeaders(),
        });

        if (res.status === 429) {
          got429 = true;
          break;
        }
      }

      expect(got429, "Expected rate limiter to return 429");
    },
  },
];

async function main() {
  console.log();
  console.log(`${CYAN}========================================${RESET}`);
  console.log(`${CYAN}       TeamRoom Public API Tester       ${RESET}`);
  console.log(`${CYAN}========================================${RESET}`);
  console.log(`Target: ${BASE_URL}`);
  console.log();

  for (const test of tests) {
    await runTest(test);
  }

  console.log();
  console.log(`${CYAN}========================================${RESET}`);

  if (passed === total) {
    console.log(`${GREEN}           ALL TESTS PASSED             ${RESET}`);
  } else {
    console.log(`${RED}            TESTS FAILED                ${RESET}`);
  }

  console.log(`${CYAN}========================================${RESET}`);
  console.log(
    `Result: ${passed === total ? GREEN : YELLOW}${passed}/${total}${RESET} passed`,
  );
  console.log();

  process.exit(passed === total ? 0 : 1);
}

main();

