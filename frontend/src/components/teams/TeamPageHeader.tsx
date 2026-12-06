import type { ReactNode } from "react";
import type { Team } from "../../types/team";
import { formatTeamDate } from "../../utils/teamDisplay";

type Props = {
  team: Pick<Team, "id" | "name" | "createdAt">;
  sectionLabel: string;
  title: string;
  description: string;
  action?: ReactNode;
};

export default function TeamPageHeader({
  team,
  sectionLabel,
  title,
  description,
  action,
}: Props) {
  return (
    <header className="border-b border-ink-200 pb-8">
      <div className="flex flex-col gap-6 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <p className="flex items-center gap-2 font-mono text-xs uppercase tracking-[0.18em] text-ink-500">
            {sectionLabel} · Since {formatTeamDate(team.createdAt)}
          </p>

          <h1 className="mt-4 wrap-anywhere text-4xl font-bold tracking-tight text-ink-900">
            {title}
          </h1>

          <p className="mt-3 max-w-3xl text-lg text-ink-600">
            {description}
          </p>
        </div>

        {action && <div className="shrink-0 sm:pt-1">{action}</div>}
      </div>
    </header>
  );
}
