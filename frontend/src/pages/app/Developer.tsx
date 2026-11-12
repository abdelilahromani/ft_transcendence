import EndpointCard from "../../components/EndpointCard";

export default function Developer() {
  return (
    <div className="min-h-screen">
      <section className="mx-auto max-w-[1000px] px-5 py-10">
        <p className="font-mono text-xs tracking-[0.2em]">
          DEVELOPERS · PUBLIC API
        </p>

        <h1 className="mt-5 text-2xl font-bold tracking-tight">Developer</h1>

        <p className="mt-2 max-w-xl text-sm text-gray-600">
          Use our REST API to search, create, update and manage tasks from your
          own applications.
        </p>
      </section>

      <main className="mx-auto max-w-5xl space-y-10 px-6 pb-10">
        <section>
          <h2 className="mb-3 text-2xl font-bold">Authentication</h2>

          <p className="mb-4 text-sm text-slate-600">
            All requests require a valid API key.
          </p>

          <pre className="overflow-x-auto rounded-xl bg-[#19192f] p-5 text-sm text-white">
            Authorization: Bearer YOUR_API_KEY
          </pre>
        </section>

        <section>
          <h2 className="mb-5 text-2xl font-bold">Task endpoints</h2>

          <div className="space-y-3">
            <EndpointCard
              method="GET"
              path="/api/public/tasks"
              description="List, search and filter tasks."
              inputs={[
                "search: string",
                "status: TODO | IN_PROGRESS | DONE",
                "teamId: UUID",
                "assigneeId: UUID",
                "deadlineFrom: ISO date",
                "sort: string",
                "order: asc | desc",
                "page: number",
                "limit: number (max 100)",
              ]}
            />

            <EndpointCard
              method="GET"
              path="/api/public/tasks/:id"
              description="Get a task by ID."
              inputs={["id: UUID (required)"]}
            />

            <EndpointCard
              method="POST"
              path="/api/public/tasks"
              description="Create a task."
              inputs={[
                "title: string (required)",
                "teamId: UUID (required)",
                "description: string",
                "status: TODO | IN_PROGRESS | DONE",
                "assigneeId: UUID",
                "deadline: ISO date",
              ]}
            />

            <EndpointCard
              method="PUT"
              path="/api/public/tasks/:id"
              description="Update a task."
              inputs={[
                "id: UUID (required)",
                "title: string",
                "description: string",
                "status: TODO | IN_PROGRESS | DONE",
                "assigneeId: UUID",
                "deadline: ISO date",
              ]}
            />

            <EndpointCard
              method="DELETE"
              path="/api/public/tasks/:id"
              description="Delete a task."
              inputs={["id: UUID (required)"]}
            />
          </div>
        </section>
      </main>
    </div>
  );
}
