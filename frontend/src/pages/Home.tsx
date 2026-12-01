import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import Header from "../components/Header";
import { currentUserQueryOptions } from "../hooks/useCurrentUser";

const features = [
  {
    number: "01",
    title: "Teams and invitations",
    description:
      "Bring people into a team, manage membership, and keep work together.",
    preview: "TEAM SPACE",
    color: "bg-orange-100 text-orange-700",
  },
  {
    number: "02",
    title: "Tasks you can track",
    description:
      "Create, assign, search, filter, and update tasks as work progresses.",
    preview: "TODO  →  IN PROGRESS  →  DONE",
    color: "bg-blue-100 text-blue-800",
  },
  {
    number: "03",
    title: "Chat beside the work",
    description:
      "Use direct and team conversations with saved message history and live updates.",
    preview: "DIRECT MESSAGE  •  TEAM CHAT",
    color: "bg-yellow-100 text-yellow-800",
  },
  {
    number: "04",
    title: "People and presence",
    description:
      "Find people, manage friendships, and see when a friend is online.",
    preview: "FRIENDS  •  ONLINE STATUS",
    color: "bg-slate-100 text-slate-700",
  },
  {
    number: "05",
    title: "Administration",
    description:
      "Admin accounts manage users while regular users focus on their teams and work.",
    preview: "ADMIN  •  USER",
    color: "bg-slate-100 text-slate-700",
  },
  {
    number: "06",
    title: "Developer API",
    description:
      "Create an API key and use the available task endpoints from your own tools.",
    preview: "API KEY  •  TASK ENDPOINTS",
    color: "bg-slate-100 text-slate-700",
  },
];

export default function Home() {
  const { data: currentUser, isPending } = useQuery({
    ...currentUserQueryOptions,
    refetchInterval: false,
  });

  return (
    <div className="min-h-screen bg-[#f7f8fa] text-[#19192f]">
      <Header isAuthenticated={Boolean(currentUser)} isCheckingSession={isPending}>
        <section className="mx-auto grid max-w-6xl items-center gap-12 px-5 pb-20 pt-14 md:grid-cols-2 md:pb-24 md:pt-20">
          <div>
            <p className="mb-5 text-xs font-semibold uppercase tracking-[0.25em] text-yellow-300">
              Tasks · Team chat · Handoffs
            </p>

            <h1 className="max-w-xl text-5xl font-bold leading-[1.05] tracking-tight sm:text-6xl">
              The work and the conversation,{" "}
              <span className="text-[#ff7547]">in one room.</span>
            </h1>

            <p className="mt-6 max-w-lg text-base leading-7 text-slate-200">
              TeamRoom brings tasks, teams, and conversations
              together so everyone can see what needs doing and
              keep the discussion close to the work.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-4">
              {!isPending && (
                <>
                  <Link
                    to={currentUser ? "/app" : "/register"}
                    className="rounded-md bg-[#ff7547] px-5 py-3 text-sm font-semibold text-[#19192f] transition hover:bg-orange-300"
                  >
                    {currentUser ? "Open dashboard →" : "Create your account →"}
                  </Link>
                  {!currentUser && (
                    <Link
                      to="/login"
                      className="text-sm font-semibold text-white underline-offset-4 hover:underline"
                    >
                      Already have an account? Sign in
                    </Link>
                  )}
                </>
              )}
            </div>
          </div>

          {/* Static illustration of the product, not live task data. */}
          <div
            aria-label="Illustration of a TeamRoom task list and conversation"
            className="overflow-hidden rounded-xl border border-white/20 bg-white text-[#19192f] shadow-2xl"
          >
            <div className="flex items-center gap-2 border-b bg-slate-50 px-4 py-3">
              <span className="size-2 rounded-full bg-slate-300" />
              <span className="size-2 rounded-full bg-slate-300" />
              <span className="size-2 rounded-full bg-slate-300" />
              <span className="ml-3 text-xs text-slate-500">
                TeamRoom / My tasks
              </span>
            </div>

            <div className="grid grid-cols-[5rem_1fr] sm:grid-cols-[8rem_1fr]">
              <div className="space-y-3 border-r bg-slate-50 p-3 text-xs text-slate-500">
                <p className="font-bold text-[#19192f]">Workspace</p>
                <p>Home</p>
                <p className="text-orange-600">My tasks</p>
                <p>Teams</p>
                <p>Messages</p>
              </div>

              <div className="min-w-0 p-4">
                <p className="text-xs uppercase tracking-widest text-slate-400">
                  Your work
                </p>
                <h2 className="mt-1 text-lg font-bold">Tasks</h2>

                <div className="mt-4 space-y-2">
                  {[
                    ["Prepare the project plan", "TODO"],
                    ["Review team updates", "IN PROGRESS"],
                    ["Share the final notes", "DONE"],
                  ].map(([task, status]) => (
                    <div
                      key={task}
                      className="flex flex-wrap justify-between gap-2 rounded-lg border border-slate-200 p-3 text-xs"
                    >
                      <span className="font-medium">{task}</span>
                      <span className="text-slate-500">{status}</span>
                    </div>
                  ))}
                </div>

                <div className="mt-4 rounded-lg border-l-4 border-[#ff7547] bg-orange-50 p-3 text-xs">
                  <span className="font-bold">Team chat</span>
                  <p className="mt-1 text-slate-600">
                    Let’s review the next step together.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>
      </Header>

      <main>
        <section
          id="features"
          className="mx-auto grid max-w-6xl gap-12 px-5 py-20 lg:grid-cols-[0.85fr_1.15fr]"
        >
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-orange-600">
              What’s inside
            </p>
            <h2 className="mt-3 max-w-sm text-4xl font-bold leading-tight tracking-tight">
              Everything a small team passes between hands.
            </h2>
            <p className="mt-5 max-w-sm leading-7 text-slate-600">
              Plan the task, bring in the team, and continue the
              conversation in the same workspace.
            </p>
          </div>

          <div className="grid overflow-hidden rounded-xl border border-slate-200 bg-white sm:grid-cols-2">
            {features.map((feature) => (
              <article
                key={feature.number}
                className="border-b border-slate-200 p-6 sm:odd:border-r"
              >
                <div className="flex items-center justify-between">
                  <span
                    className={`rounded-lg px-3 py-2 text-xs font-bold ${feature.color}`}
                  >
                    {feature.number}
                  </span>
                  <span className="text-xs text-slate-400">
                    {feature.number}
                  </span>
                </div>

                <h3 className="mt-6 text-lg font-bold">
                  {feature.title}
                </h3>
                <p className="mt-2 leading-6 text-slate-600">
                  {feature.description}
                </p>
                <p className="mt-5 text-xs font-medium tracking-wide text-slate-500">
                  {feature.preview}
                </p>
              </article>
            ))}
          </div>
        </section>

        <section id="roles" className="bg-[#075286] text-white">
          <div className="mx-auto grid max-w-6xl gap-10 px-5 py-20 lg:grid-cols-2">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-yellow-300">
                Account roles
              </p>
              <h2 className="mt-3 max-w-lg text-4xl font-bold">
                One sign-in. A role that fits your work.
              </h2>
              <p className="mt-5 max-w-lg leading-7 text-blue-100">
                People sign in through the same app. Their account
                role controls which administrative actions they
                can access.
              </p>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-xl bg-[#033b67] p-6">
                <p className="text-sm font-bold text-yellow-300">
                  ADMIN
                </p>
                <p className="mt-3 leading-6">
                  Manages users and account roles.
                </p>
              </div>

              <div className="rounded-xl bg-[#033b67] p-6">
                <p className="text-sm font-bold text-yellow-300">
                  USER
                </p>
                <p className="mt-3 leading-6">
                  Works with teams, tasks, people, and chat.
                </p>
              </div>
            </div>
          </div>
        </section>

        <section id="about" className="mx-auto max-w-6xl px-5 py-20">
          <div className="grid gap-8 border-t-4 border-[#ff7547] pt-9 md:grid-cols-2">
            <h2 className="text-4xl font-bold">About TeamRoom</h2>
            <div className="space-y-4 leading-7 text-slate-600">
              <p>
                TeamRoom combines team membership, task tracking,
                direct messages, and team conversations in one app.
              </p>
              <p>
                Messages have saved history, while live events keep
                open conversations and friend presence up to date.
              </p>
              <Link
                to={currentUser ? "/app" : "/register"}
                className="inline-block font-semibold text-orange-700 hover:underline"
              >
                {currentUser ? "Open dashboard →" : "Get started →"}
              </Link>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-200 bg-white px-5 py-6">
        <div className="mx-auto flex max-w-6xl flex-col gap-4 text-sm sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-3">
            <Link
              to="/"
              className="inline-flex items-center gap-2 font-bold text-[#19192f]"
            >
              <img
                src="/favicon.svg"
                alt=""
                aria-hidden="true"
                className="size-5"
              />
              <span>TeamRoom</span>
            </Link>
            <span className="text-slate-500">
              Tasks and conversations, together.
            </span>
          </div>

          <nav
            aria-label="Legal information"
            className="flex flex-wrap gap-5 sm:justify-end"
          >
            <Link
              to="/privacy"
              className="text-slate-600 hover:text-orange-700"
            >
              Privacy Policy
            </Link>
            <Link
              to="/terms"
              className="text-slate-600 hover:text-orange-700"
            >
              Terms of Service
            </Link>
          </nav>
        </div>
      </footer>
    </div>
  );
}
