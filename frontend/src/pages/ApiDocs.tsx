import Header from "../components/Header";
import EndpointCard from "../components/EndpointCard";
import { Card, SectionLabel } from "../components/ui";

export default function ApiDocs() {
  return (
    <div className="min-h-screen bg-page text-ink">
      <Header>
        <section className="mx-auto max-w-[var(--tr-content-width)] px-5 pb-20 pt-14 sm:px-6 sm:pt-16 lg:px-8">
          <SectionLabel className="text-sky-300">Developers · Public API</SectionLabel>

          <h1 className="mt-6 text-4xl font-bold tracking-tight sm:text-5xl">
            Build with <span className="text-accent">TeamRoom.</span>
          </h1>

          <p className="mt-5 max-w-xl text-lg leading-8 text-slate-300">
            Use our REST API to search, create, update and manage tasks from
            your own applications.
          </p>
        </section>
      </Header>

      <main className="mx-auto max-w-[var(--tr-content-width)] space-y-12 px-5 py-14 sm:px-6 lg:px-8">
        <section>
          <SectionLabel>Getting started</SectionLabel>
          <h2 className="mb-3 mt-2 text-2xl font-bold">Authentication</h2>

          <p className="mb-4 text-sm text-muted">
            All requests require a valid API key.
          </p>

          <Card className="overflow-x-auto" padding="md" tone="dark">
            <code className="whitespace-nowrap font-mono text-sm">
              Authorization: Bearer YOUR_API_KEY
            </code>
          </Card>
        </section>

        <section>
          <SectionLabel>REST reference</SectionLabel>
          <h2 className="mb-5 mt-2 text-2xl font-bold">Task endpoints</h2>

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
