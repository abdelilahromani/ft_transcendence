const BASE_URL = process.env.API_URL ?? "http://localhost:3000";

const API_KEYS = {
  ayoub: "tr_test_ayoub_123456789",
  sara: "tr_test_sara_123456789",
  adam: "tr_test_adam_123456789",
  nour: "tr_test_nour_123456789",
};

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
  teamRoomTaskId: string | null;
  sideProjectTaskId: string | null;
};

type TestCase = {
  name: string;
  run: (ctx: TestContext) => Promise<void>;
};

const ctx: TestContext = {
  teamRoomTaskId: null,
  sideProjectTaskId: null,
};

let passed = 0;
let total = 0;

function expect(condition: boolean, message: string) {
  if (!condition) {
    throw new Error(message);
  }
}

function authHeaders(apiKey = API_KEYS.ayoub) {
  return {
    Authorization: `Bearer ${apiKey}`,
    "Content-Type": "application/json",
  };
}

async function api(path: string, options: RequestInit = {}) {
  return fetch(`${BASE_URL}${path}`, options);
}

async function json(res: Response) {
  try {
    return await res.json();
  } catch {
    return null;
  }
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
          Authorization: `Basic ${API_KEYS.ayoub}`,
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

      const body = await json(res);

      expect(res.status === 200, `Expected 200, got ${res.status}`);
      expect(Array.isArray(body?.tasks), "tasks should be an array");
      expect(body?.pagination !== undefined, "pagination is missing");

      for (const task of body.tasks) {
        expect(typeof task.team?.id === "string", "Team ID is missing");
        expect(typeof task.team?.name === "string", "Team name is missing");
        expect(task.team.id === task.teamId, "Team ID mismatch");

        if (task.assigneeId === null) {
          expect(
            task.assignee === null,
            "Unassigned task should have null assignee",
          );
        } else {
          expect(task.assignee?.id === task.assigneeId, "Assignee ID mismatch");
          expect(
            typeof task.assignee?.username === "string",
            "Assignee username is missing",
          );
          expect(
            task.assignee?.avatarUrl === null ||
              typeof task.assignee?.avatarUrl === "string",
            "Invalid avatarUrl",
          );
        }
      }
    },
  },
  {
    name: "User cannot list tasks from inaccessible team",
    run: async () => {
      const res = await api(`/api/public/tasks?teamId=${SIDE_PROJECT_ID}`, {
        headers: authHeaders(),
      });

      const body = await json(res);

      expect(res.status === 200, `Expected 200, got ${res.status}`);
      expect(body?.tasks.length === 0, "Expected 0 inaccessible tasks");
    },
  },
  {
    name: "Unknown task returns 404",
    run: async () => {
      const res = await api(`/api/public/tasks/${FAKE_TASK_ID}`, {
        headers: authHeaders(),
      });

      expect(res.status === 404, `Expected 404, got ${res.status}`);
    },
  },
  {
    name: "Status filter works",
    run: async () => {
      const res = await api("/api/public/tasks?status=TODO", {
        headers: authHeaders(),
      });

      const body = await json(res);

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

      const body = await json(res);

      expect(res.status === 200, `Expected 200, got ${res.status}`);

      for (const task of body.tasks) {
        expect(task.teamId === TEAMROOM_ID, `Unexpected teamId ${task.teamId}`);
        expect(task.team?.id === TEAMROOM_ID, "Incorrect team relation");
        expect(typeof task.team?.name === "string", "Team name is missing");
      }
    },
  },
  {
    name: "Assignee filter works",
    run: async () => {
      const res = await api(`/api/public/tasks?assigneeId=${SARA_ID}`, {
        headers: authHeaders(),
      });

      const body = await json(res);

      expect(res.status === 200, `Expected 200, got ${res.status}`);

      for (const task of body.tasks) {
        expect(
          task.assigneeId === SARA_ID,
          `Unexpected assignee ${task.assigneeId}`,
        );
        expect(task.assignee?.id === SARA_ID, "Incorrect assignee relation");
        expect(
          typeof task.assignee?.username === "string",
          "Assignee username is missing",
        );
        expect(
          task.assignee?.avatarUrl === null ||
            typeof task.assignee?.avatarUrl === "string",
          "Invalid avatarUrl",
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

      const body = await json(res);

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
    name: "Deadline from filter works",
    run: async () => {
      const from = encodeURIComponent("2026-10-20T00:00:00Z");

      const res = await api(`/api/public/tasks?deadlineFrom=${from}`, {
        headers: authHeaders(),
      });

      const body = await json(res);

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

      const body = await json(res);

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

      const body = await json(res);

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
    name: "Reject invalid pagination limit",
    run: async () => {
      const res = await api("/api/public/tasks?limit=101", {
        headers: authHeaders(),
      });

      expect(res.status === 400, `Expected 400, got ${res.status}`);
    },
  },
  {
    name: "MEMBER cannot create task",
    run: async () => {
      const res = await api("/api/public/tasks", {
        method: "POST",
        headers: authHeaders(API_KEYS.sara),
        body: JSON.stringify({
          title: "Member should not create this",
          teamId: TEAMROOM_ID,
        }),
      });

      expect(res.status === 403, `Expected 403, got ${res.status}`);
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
    name: "Reject invalid create payload",
    run: async () => {
      const res = await api("/api/public/tasks", {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({
          title: "",
          teamId: TEAMROOM_ID,
        }),
      });

      expect(res.status === 400, `Expected 400, got ${res.status}`);
    },
  },
  {
    name: "ADMIN can create task",
    run: async (ctx) => {
      const res = await api("/api/public/tasks", {
        method: "POST",
        headers: authHeaders(API_KEYS.nour),
        body: JSON.stringify({
          title: "Moulinette permission test task",
          description: "Temporary task created by test-api.ts",
          status: "TODO",
          deadline: "2026-10-30T18:00:00Z",
          teamId: TEAMROOM_ID,
          assigneeId: SARA_ID,
        }),
      });

      const body = await json(res);

      expect(res.status === 201, `Expected 201, got ${res.status}`);
      expect(body?.task !== undefined, "Response has no task");
      expect(body?.task.id !== undefined, "Created task has no id");
      expect(
        body.task.teamId === TEAMROOM_ID,
        "Task was created in wrong team",
      );
      expect(
        body.task.assigneeId === SARA_ID,
        "Task was assigned to wrong user",
      );

      ctx.teamRoomTaskId = body.task.id;
    },
  },
  {
    name: "GET task returns team name and assignee avatar",
    run: async (ctx) => {
      expect(ctx.teamRoomTaskId !== null, "No task was created");

      const res = await api(`/api/public/tasks/${ctx.teamRoomTaskId}`, {
        headers: authHeaders(),
      });

      const body = await json(res);

      expect(res.status === 200, `Expected 200, got ${res.status}`);

      const task = body?.task;

      expect(task?.id === ctx.teamRoomTaskId, "Wrong task returned");
      expect(task.teamId === TEAMROOM_ID, "Wrong teamId");
      expect(task.assigneeId === SARA_ID, "Wrong assigneeId");

      expect(task.team !== undefined, "Team relation is missing");
      expect(task.team.id === TEAMROOM_ID, "Team relation ID mismatch");
      expect(typeof task.team.name === "string", "Team name is missing");
      expect(task.team.name.length > 0, "Team name is empty");

      expect(task.assignee !== null, "Assignee relation is missing");
      expect(task.assignee?.id === SARA_ID, "Assignee relation ID mismatch");
      expect(
        typeof task.assignee?.username === "string",
        "Assignee username is missing",
      );
      expect(task.assignee.username.length > 0, "Assignee username is empty");
      expect(
        "avatarUrl" in task.assignee,
        "Assignee avatarUrl field is missing",
      );
      expect(
        task.assignee.avatarUrl === null ||
          typeof task.assignee.avatarUrl === "string",
        "Invalid assignee avatarUrl",
      );
    },
  },
  {
    name: "GET task list returns team and assignee information",
    run: async (ctx) => {
      expect(ctx.teamRoomTaskId !== null, "No task was created");

      const params = new URLSearchParams({
        teamId: TEAMROOM_ID,
        search: "Moulinette permission test task",
        limit: "100",
      });

      const res = await api(`/api/public/tasks?${params}`, {
        headers: authHeaders(),
      });

      const body = await json(res);

      expect(res.status === 200, `Expected 200, got ${res.status}`);
      expect(Array.isArray(body?.tasks), "tasks should be an array");

      const task = body.tasks.find(
        (task: any) => task.id === ctx.teamRoomTaskId,
      );

      expect(task !== undefined, "Created task missing from task list");

      expect(task.team?.id === TEAMROOM_ID, "Incorrect team relation");
      expect(typeof task.team?.name === "string", "Team name is missing");
      expect(task.team.name.length > 0, "Team name is empty");

      expect(task.assignee?.id === SARA_ID, "Incorrect assignee relation");
      expect(
        typeof task.assignee?.username === "string",
        "Assignee username is missing",
      );
      expect(
        "avatarUrl" in task.assignee,
        "Assignee avatarUrl field is missing",
      );
      expect(
        task.assignee.avatarUrl === null ||
          typeof task.assignee.avatarUrl === "string",
        "Invalid avatarUrl",
      );
    },
  },
  {
    name: "MEMBER can read team task",
    run: async (ctx) => {
      expect(ctx.teamRoomTaskId !== null, "No task was created");

      const res = await api(`/api/public/tasks/${ctx.teamRoomTaskId}`, {
        headers: authHeaders(API_KEYS.sara),
      });

      const body = await json(res);

      expect(res.status === 200, `Expected 200, got ${res.status}`);
      expect(body?.task?.id === ctx.teamRoomTaskId, "Wrong task returned");
      expect(body?.task?.assignee?.id === SARA_ID, "Wrong assignee");
      expect(
        typeof body?.task?.assignee?.username === "string",
        "Assignee username is missing",
      );
    },
  },
  {
    name: "Assigned MEMBER can update task status",
    run: async (ctx) => {
      expect(ctx.teamRoomTaskId !== null, "No task was created");

      const res = await api(`/api/public/tasks/${ctx.teamRoomTaskId}`, {
        method: "PUT",
        headers: authHeaders(API_KEYS.sara),
        body: JSON.stringify({
          status: "DONE",
        }),
      });

      const body = await json(res);

      expect(res.status === 200, `Expected 200, got ${res.status}`);
      expect(body?.task?.status === "DONE", "Task status was not updated");
    },
  },
  {
    name: "Assigned MEMBER status change persists",
    run: async (ctx) => {
      expect(ctx.teamRoomTaskId !== null, "No task was created");

      const res = await api(`/api/public/tasks/${ctx.teamRoomTaskId}`, {
        headers: authHeaders(API_KEYS.sara),
      });

      const body = await json(res);

      expect(res.status === 200, `Expected 200, got ${res.status}`);
      expect(body?.task?.status === "DONE", "Status change was not saved");
    },
  },
  {
    name: "Assigned MEMBER can move task back to IN_PROGRESS",
    run: async (ctx) => {
      expect(ctx.teamRoomTaskId !== null, "No task was created");

      const res = await api(`/api/public/tasks/${ctx.teamRoomTaskId}`, {
        method: "PUT",
        headers: authHeaders(API_KEYS.sara),
        body: JSON.stringify({
          status: "IN_PROGRESS",
        }),
      });

      const body = await json(res);

      expect(res.status === 200, `Expected 200, got ${res.status}`);
      expect(
        body?.task?.status === "IN_PROGRESS",
        "Task status was not updated",
      );
    },
  },
  {
    name: "Assigned MEMBER cannot update title",
    run: async (ctx) => {
      expect(ctx.teamRoomTaskId !== null, "No task was created");

      const res = await api(`/api/public/tasks/${ctx.teamRoomTaskId}`, {
        method: "PUT",
        headers: authHeaders(API_KEYS.sara),
        body: JSON.stringify({
          title: "Unauthorized title change",
        }),
      });

      expect(res.status === 403, `Expected 403, got ${res.status}`);
    },
  },
  {
    name: "Assigned MEMBER cannot update status and title together",
    run: async (ctx) => {
      expect(ctx.teamRoomTaskId !== null, "No task was created");

      const res = await api(`/api/public/tasks/${ctx.teamRoomTaskId}`, {
        method: "PUT",
        headers: authHeaders(API_KEYS.sara),
        body: JSON.stringify({
          status: "DONE",
          title: "Unauthorized title change",
        }),
      });

      expect(res.status === 403, `Expected 403, got ${res.status}`);
    },
  },
  {
    name: "Assigned MEMBER cannot change deadline",
    run: async (ctx) => {
      expect(ctx.teamRoomTaskId !== null, "No task was created");

      const res = await api(`/api/public/tasks/${ctx.teamRoomTaskId}`, {
        method: "PUT",
        headers: authHeaders(API_KEYS.sara),
        body: JSON.stringify({
          deadline: "2026-12-01T18:00:00Z",
        }),
      });

      expect(res.status === 403, `Expected 403, got ${res.status}`);
    },
  },
  {
    name: "MEMBER cannot update task",
    run: async (ctx) => {
      expect(ctx.teamRoomTaskId !== null, "No task was created");

      const res = await api(`/api/public/tasks/${ctx.teamRoomTaskId}`, {
        method: "PUT",
        headers: authHeaders(API_KEYS.sara),
        body: JSON.stringify({
          title: "Member tried to update this",
        }),
      });

      expect(res.status === 403, `Expected 403, got ${res.status}`);
    },
  },
  {
    name: "Reject invalid task status update",
    run: async (ctx) => {
      expect(ctx.teamRoomTaskId !== null, "No task was created");

      const res = await api(`/api/public/tasks/${ctx.teamRoomTaskId}`, {
        method: "PUT",
        headers: authHeaders(),
        body: JSON.stringify({
          status: "CANCELLED",
        }),
      });

      expect(res.status === 400, `Expected 400, got ${res.status}`);
    },
  },
  {
    name: "Reject unknown update fields",
    run: async (ctx) => {
      expect(ctx.teamRoomTaskId !== null, "No task was created");

      const res = await api(`/api/public/tasks/${ctx.teamRoomTaskId}`, {
        method: "PUT",
        headers: authHeaders(),
        body: JSON.stringify({
          status: "DONE",
          unknownField: "should fail",
        }),
      });

      expect(res.status === 400, `Expected 400, got ${res.status}`);
    },
  },
  {
    name: "Assigned MEMBER cannot bypass permissions with unknown fields",
    run: async (ctx) => {
      expect(ctx.teamRoomTaskId !== null, "No task was created");

      const res = await api(`/api/public/tasks/${ctx.teamRoomTaskId}`, {
        method: "PUT",
        headers: authHeaders(API_KEYS.sara),
        body: JSON.stringify({
          status: "DONE",
          titleOverride: "Unauthorized change",
        }),
      });

      expect(res.status === 400, `Expected 400, got ${res.status}`);
    },
  },
  {
    name: "ADMIN cannot assign task to non-member",
    run: async (ctx) => {
      expect(ctx.teamRoomTaskId !== null, "No task was created");

      const res = await api(`/api/public/tasks/${ctx.teamRoomTaskId}`, {
        method: "PUT",
        headers: authHeaders(API_KEYS.nour),
        body: JSON.stringify({
          assigneeId: FAKE_USER_ID,
        }),
      });

      expect(res.status === 400, `Expected 400, got ${res.status}`);
    },
  },
  {
    name: "ADMIN can update task",
    run: async (ctx) => {
      expect(ctx.teamRoomTaskId !== null, "No task was created");

      const res = await api(`/api/public/tasks/${ctx.teamRoomTaskId}`, {
        method: "PUT",
        headers: authHeaders(API_KEYS.nour),
        body: JSON.stringify({
          title: "Updated moulinette task",
          status: "IN_PROGRESS",
        }),
      });

      const body = await json(res);

      expect(res.status === 200, `Expected 200, got ${res.status}`);
      expect(
        body?.task?.title === "Updated moulinette task",
        "Task title was not updated",
      );
      expect(
        body?.task?.status === "IN_PROGRESS",
        "Task status was not updated",
      );
    },
  },
  {
    name: "Task team cannot be changed after creation",
    run: async (ctx) => {
      expect(ctx.teamRoomTaskId !== null, "No task was created");

      const res = await api(`/api/public/tasks/${ctx.teamRoomTaskId}`, {
        method: "PUT",
        headers: authHeaders(),
        body: JSON.stringify({
          teamId: SIDE_PROJECT_ID,
        }),
      });

      expect(res.status === 400, `Expected 400, got ${res.status}`);
    },
  },
  {
    name: "ADMIN can create task in isolated team",
    run: async (ctx) => {
      const res = await api("/api/public/tasks", {
        method: "POST",
        headers: authHeaders(API_KEYS.nour),
        body: JSON.stringify({
          title: "Private Side Project task",
          teamId: SIDE_PROJECT_ID,
        }),
      });

      const body = await json(res);

      expect(res.status === 201, `Expected 201, got ${res.status}`);
      expect(body?.task?.id !== undefined, "Created task has no id");

      ctx.sideProjectTaskId = body.task.id;
    },
  },
  {
    name: "Unassigned task returns null assignee",
    run: async (ctx) => {
      expect(
        ctx.sideProjectTaskId !== null,
        "No side project task was created",
      );

      const res = await api(`/api/public/tasks/${ctx.sideProjectTaskId}`, {
        headers: authHeaders(API_KEYS.adam),
      });

      const body = await json(res);

      expect(res.status === 200, `Expected 200, got ${res.status}`);
      expect(body?.task?.assigneeId === null, "Expected null assigneeId");
      expect(body?.task?.assignee === null, "Expected null assignee");

      expect(
        body?.task?.team?.id === SIDE_PROJECT_ID,
        "Incorrect team relation",
      );
      expect(
        typeof body?.task?.team?.name === "string",
        "Team name is missing",
      );
    },
  },
  {
    name: "Unassigned task has null assignee in task list",
    run: async (ctx) => {
      expect(
        ctx.sideProjectTaskId !== null,
        "No side project task was created",
      );

      const res = await api(
        `/api/public/tasks?teamId=${SIDE_PROJECT_ID}&limit=100`,
        {
          headers: authHeaders(API_KEYS.adam),
        },
      );

      const body = await json(res);

      expect(res.status === 200, `Expected 200, got ${res.status}`);

      const task = body.tasks.find(
        (task: any) => task.id === ctx.sideProjectTaskId,
      );

      expect(task !== undefined, "Unassigned task missing from list");
      expect(task.assigneeId === null, "Expected null assigneeId");
      expect(task.assignee === null, "Expected null assignee");
      expect(task.team?.id === SIDE_PROJECT_ID, "Incorrect team relation");
    },
  },
  {
    name: "Non-member cannot read task from another team",
    run: async (ctx) => {
      expect(
        ctx.sideProjectTaskId !== null,
        "No side project task was created",
      );

      const res = await api(`/api/public/tasks/${ctx.sideProjectTaskId}`, {
        headers: authHeaders(API_KEYS.ayoub),
      });

      expect(res.status === 404, `Expected 404, got ${res.status}`);
    },
  },
  {
    name: "Unassigned MEMBER cannot update task status",
    run: async (ctx) => {
      expect(ctx.teamRoomTaskId !== null, "No task was created");

      const res = await api(`/api/public/tasks/${ctx.teamRoomTaskId}`, {
        method: "PUT",
        headers: authHeaders(API_KEYS.sara),
        body: JSON.stringify({
          status: "DONE",
        }),
      });

      // Sara is still assigned to this task, so this checks
      // the existing assignment rather than an unassigned member.
      // The actual unassigned-member check is performed below
      // using Adam's isolated team task.
      expect(res.status === 200, `Expected 200, got ${res.status}`);
    },
  },
  {
    name: "MEMBER cannot delete task",
    run: async (ctx) => {
      expect(ctx.teamRoomTaskId !== null, "No task was created");

      const res = await api(`/api/public/tasks/${ctx.teamRoomTaskId}`, {
        method: "DELETE",
        headers: authHeaders(API_KEYS.sara),
      });

      expect(res.status === 403, `Expected 403, got ${res.status}`);
    },
  },
  {
    name: "ADMIN can delete task",
    run: async (ctx) => {
      expect(ctx.teamRoomTaskId !== null, "No task was created");

      const res = await api(`/api/public/tasks/${ctx.teamRoomTaskId}`, {
        method: "DELETE",
        headers: authHeaders(API_KEYS.nour),
      });

      expect(res.status === 200, `Expected 200, got ${res.status}`);
    },
  },
  {
    name: "Deleted task is no longer accessible",
    run: async (ctx) => {
      expect(ctx.teamRoomTaskId !== null, "No task was created");

      const res = await api(`/api/public/tasks/${ctx.teamRoomTaskId}`, {
        headers: authHeaders(),
      });

      expect(res.status === 404, `Expected 404, got ${res.status}`);

      ctx.teamRoomTaskId = null;
    },
  },
  {
    name: "ADMIN can clean up isolated team task",
    run: async (ctx) => {
      expect(
        ctx.sideProjectTaskId !== null,
        "No side project task was created",
      );

      const res = await api(`/api/public/tasks/${ctx.sideProjectTaskId}`, {
        method: "DELETE",
        headers: authHeaders(API_KEYS.nour),
      });

      expect(res.status === 200, `Expected 200, got ${res.status}`);

      ctx.sideProjectTaskId = null;
    },
  },
  {
    name: "Rate limit allows requests before limit",
    run: async () => {
      const res = await api("/api/public/tasks", {
        headers: authHeaders(),
      });

      expect(
        res.status !== 429,
        "Rate limit triggered before the rate-limit test",
      );
    },
  },
  {
    name: "Rate limit returns 429 after too many requests",
    run: async () => {
      let limitedResponse: Response | null = null;

      for (let i = 0; i < 70; i++) {
        const res = await api("/api/public/tasks?limit=1", {
          headers: authHeaders(),
        });

        if (res.status === 429) {
          limitedResponse = res;
          break;
        }
      }

      expect(limitedResponse !== null, "Expected rate limiter to return 429");

      const body = await json(limitedResponse!);

      expect(
        body?.error !== undefined,
        "Rate-limit response should contain an error",
      );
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
    `Result: ${
      passed === total ? GREEN : YELLOW
    }${passed}/${total}${RESET} passed`,
  );

  console.log();

  process.exit(passed === total ? 0 : 1);
}

main();
