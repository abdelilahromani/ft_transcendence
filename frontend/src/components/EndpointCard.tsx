import { Badge, Card, type BadgeTone } from "./ui";

type Props = {
  method: string;
  path: string;
  description: string;
  inputs?: string[];
};

const methodTones: Record<string, BadgeTone> = {
  GET: "brand",
  POST: "success",
  PUT: "warning",
  PATCH: "warning",
  DELETE: "danger",
};

export default function EndpointCard({
  method,
  path,
  description,
  inputs = [],
}: Props) {
  return (
    <Card>
      <div className="flex flex-wrap items-center gap-3">
        <Badge tone={methodTones[method] ?? "neutral"} className="font-mono">
          {method}
        </Badge>
        <code className="break-all text-sm font-semibold text-ink">{path}</code>
      </div>

      <p className="mt-3 text-sm leading-6 text-muted">{description}</p>

      {inputs.length > 0 && (
        <div className="mt-4 border-t border-border pt-4">
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-ink">
            Inputs
          </p>
          <ul className="space-y-1.5 text-muted">
            {inputs.map((input) => (
              <li key={input} className="font-mono text-xs leading-5">
                {input}
              </li>
            ))}
          </ul>
        </div>
      )}
    </Card>
  );
}
