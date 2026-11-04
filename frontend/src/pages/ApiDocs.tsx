import Header from "../components/Header";
import EndpointCard from "../components/EndpointCard";

export default function ApiDocs() {
  return (
    <div className="min-h-screen bg-[#f7f8fa] text-[#19192f]">
      <Header>
        <section className="mx-auto max-w-[1000px] px-5 pb-20 pt-16">
          <p className="font-mono text-xs tracking-[0.2em] text-yellow-400">
            DEVELOPERS · PUBLIC API
          </p>

          <h1 className="mt-6 text-5xl font-bold tracking-tight">
            Build with <span className="text-[#ff6836]">TeamRoom.</span>
          </h1>

          <p className="mt-5 max-w-xl text-lg leading-8 text-slate-300">
            Use our REST API to search, create, update and manage tasks from
            your own applications.
          </p>
        </section>
      </Header>

      <main className="mx-auto max-w-5xl space-y-10 px-6 py-14">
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
