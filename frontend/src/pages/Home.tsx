import { Link } from "react-router-dom";
import Header from "../components/Header";
import { Badge, Card, RoleBadge, SectionLabel } from "../components/ui";

const features = [
  {
    title: "A room for every team",
    description:
      "Keep members, roles, tasks, and conversations connected to the same team space.",
  },
  {
    title: "Permissions people understand",
    description:
      "Owners, managers, and members see clear actions that match their responsibilities.",
  },
  {
    title: "Work stays visible",
    description:
      "Follow team activity, task progress, and live conversations without losing context.",
  },
];

export default function Home() {
  return (
    <div className="min-h-screen bg-page text-ink">
      <Header>
        <section className="mx-auto max-w-[var(--tr-content-width)] px-5 pb-20 pt-14 sm:px-6 sm:pb-24 sm:pt-20 lg:px-8">
          <SectionLabel className="text-sky-300">
            Team collaboration, organised
          </SectionLabel>
          <h1 className="mt-6 max-w-4xl text-4xl font-bold tracking-tight sm:text-6xl">
            Bring the team together.
            <span className="block text-accent">Keep the work moving.</span>
          </h1>
          <p className="mt-6 max-w-2xl text-base leading-7 text-slate-300 sm:text-lg sm:leading-8">
            TeamRoom gives every group a clear place to manage members,
            permissions, tasks, and conversations.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link
              to="/login"
              className="inline-flex h-11 items-center rounded-md bg-brand px-5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-brand-hover"
            >
              Get started
            </Link>
            <Link
              to="/docs/api"
              className="inline-flex h-11 items-center rounded-md border border-white/25 px-5 text-sm font-semibold text-white transition-colors hover:bg-white/10"
            >
              Read API docs
            </Link>
          </div>
        </section>
      </Header>

      <main>
        <section
          id="features"
          className="mx-auto max-w-[var(--tr-content-width)] scroll-mt-8 px-5 py-16 sm:px-6 sm:py-20 lg:px-8"
        >
          <div className="max-w-2xl">
            <SectionLabel>Built around the team</SectionLabel>
            <h2 className="mt-3 text-3xl font-bold tracking-tight">
              One place, fewer loose ends.
            </h2>
            <p className="mt-3 text-sm leading-6 text-muted sm:text-base">
              Every part of TeamRoom shares the same structure, so people know
              where to look and what they can do.
            </p>
          </div>

          <div className="mt-8 grid gap-4 md:grid-cols-3">
            {features.map((feature, index) => (
              <Card key={feature.title} padding="lg" elevated={index === 1}>
                <Badge tone={index === 1 ? "accent" : "brand"}>
                  {index === 0 ? "Teams" : index === 1 ? "Roles" : "Activity"}
                </Badge>
                <h3 className="mt-5 text-lg font-semibold">{feature.title}</h3>
                <p className="mt-2 text-sm leading-6 text-muted">
                  {feature.description}
                </p>
              </Card>
            ))}
          </div>
        </section>

        <section className="border-y border-border bg-surface">
          <div className="mx-auto grid max-w-[var(--tr-content-width)] gap-10 px-5 py-16 sm:px-6 lg:grid-cols-[0.8fr_1.2fr] lg:px-8 lg:py-20">
            <div>
              <SectionLabel>Team roles</SectionLabel>
              <h2 className="mt-3 text-3xl font-bold tracking-tight">
                Responsibility without confusion.
              </h2>
              <p className="mt-3 text-sm leading-6 text-muted">
                Each team role has a focused job. The interface only exposes
                actions the current member can actually use.
              </p>
            </div>

            <div className="space-y-3">
              <Card className="flex items-start gap-4" padding="md">
                <RoleBadge role="OWNER" />
                <p className="text-sm leading-6 text-muted">
                  Controls team details, roles, ownership, and deletion.
                </p>
              </Card>
              <Card className="flex items-start gap-4" padding="md">
                <RoleBadge role="MANAGER" />
                <p className="text-sm leading-6 text-muted">
                  Adds members and helps manage regular team membership.
                </p>
              </Card>
              <Card className="flex items-start gap-4" padding="md">
                <RoleBadge role="MEMBER" />
                <p className="text-sm leading-6 text-muted">
                  Participates in the team, tasks, and conversations.
                </p>
              </Card>
            </div>
          </div>
        </section>
      </main>

      <footer className="bg-shell px-5 py-8 text-slate-400">
        <div className="mx-auto flex max-w-[var(--tr-content-width)] flex-col gap-3 text-xs sm:flex-row sm:items-center sm:justify-between">
          <p>TeamRoom · ft_transcendence</p>
          <div className="flex gap-4">
            <Link to="/privacy" className="hover:text-white">
              Privacy
            </Link>
            <Link to="/terms" className="hover:text-white">
              Terms
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
