import Badge, { type BadgeTone } from "./Badge";

export type PermissionLevel = "allowed" | "limited" | "denied";

export type PermissionAccess = {
  level: PermissionLevel;
  note?: string;
};

export type PermissionRole<Role extends string> = {
  key: Role;
  label: string;
  description?: string;
  tone?: BadgeTone;
};

export type PermissionRow<Role extends string> = {
  key: string;
  label: string;
  description?: string;
  access: Record<Role, PermissionAccess>;
};

type PermissionMatrixProps<Role extends string> = {
  caption: string;
  roles: PermissionRole<Role>[];
  permissions: PermissionRow<Role>[];
  className?: string;
};

const accessStyles: Record<PermissionLevel, string> = {
  allowed: "bg-success-soft text-success",
  limited: "bg-warning-soft text-warning",
  denied: "bg-surface-muted text-muted",
};

const accessLabels: Record<PermissionLevel, string> = {
  allowed: "Allowed",
  limited: "Limited",
  denied: "Not allowed",
};

function AccessMark({
  access,
  showLabel = false,
}: {
  access: PermissionAccess;
  showLabel?: boolean;
}) {
  return (
    <span
      className="inline-flex items-center gap-2"
      title={access.note ?? accessLabels[access.level]}
    >
      <span
        className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${accessStyles[access.level]}`}
        aria-hidden="true"
      >
        {access.level === "allowed" && (
          <svg className="h-3.5 w-3.5" viewBox="0 0 16 16" fill="none">
            <path d="m3.5 8 3 3 6-6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        )}
        {access.level === "limited" && (
          <svg className="h-3.5 w-3.5" viewBox="0 0 16 16" fill="none">
            <path d="M4 8h8" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          </svg>
        )}
        {access.level === "denied" && (
          <svg className="h-3.5 w-3.5" viewBox="0 0 16 16" fill="none">
            <path d="m5 5 6 6M11 5l-6 6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          </svg>
        )}
      </span>

      {showLabel ? (
        <span className="text-xs text-muted">
          {access.note ?? accessLabels[access.level]}
        </span>
      ) : (
        <span className="sr-only">
          {access.note ?? accessLabels[access.level]}
        </span>
      )}
    </span>
  );
}

export default function PermissionMatrix<Role extends string>({
  caption,
  roles,
  permissions,
  className = "",
}: PermissionMatrixProps<Role>) {
  return (
    <div className={className}>
      <div className="hidden overflow-hidden rounded-lg border border-border bg-surface shadow-sm sm:block">
        <table className="w-full border-collapse">
          <caption className="sr-only">{caption}</caption>
          <thead className="bg-surface-muted">
            <tr>
              <th
                scope="col"
                className="px-4 py-3 text-left font-mono text-[11px] font-semibold uppercase tracking-[var(--tr-tracking-label)] text-muted"
              >
                Permission
              </th>
              {roles.map((role) => (
                <th key={role.key} scope="col" className="px-4 py-3 text-center">
                  <Badge tone={role.tone ?? "neutral"}>{role.label}</Badge>
                  {role.description && (
                    <span className="mt-1.5 block text-[11px] font-normal text-muted">
                      {role.description}
                    </span>
                  )}
                </th>
              ))}
            </tr>
          </thead>

          <tbody className="divide-y divide-border">
            {permissions.map((permission) => (
              <tr key={permission.key} className="hover:bg-surface-muted/40">
                <th scope="row" className="px-4 py-3 text-left">
                  <span className="block text-sm font-medium text-ink">
                    {permission.label}
                  </span>
                  {permission.description && (
                    <span className="mt-0.5 block text-xs font-normal leading-5 text-muted">
                      {permission.description}
                    </span>
                  )}
                </th>
                {roles.map((role) => (
                  <td key={role.key} className="px-4 py-3 text-center">
                    <AccessMark access={permission.access[role.key]} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="space-y-3 sm:hidden">
        <p className="sr-only">{caption}</p>
        {permissions.map((permission) => (
          <section
            key={permission.key}
            className="rounded-lg border border-border bg-surface p-4 shadow-sm"
          >
            <h3 className="text-sm font-semibold text-ink">{permission.label}</h3>
            {permission.description && (
              <p className="mt-1 text-xs leading-5 text-muted">
                {permission.description}
              </p>
            )}

            <div className="mt-3 divide-y divide-border">
              {roles.map((role) => (
                <div
                  key={role.key}
                  className="grid grid-cols-[6.5rem_minmax(0,1fr)] items-start gap-3 py-2.5"
                >
                  <Badge tone={role.tone ?? "neutral"}>{role.label}</Badge>
                  <AccessMark
                    access={permission.access[role.key]}
                    showLabel
                  />
                </div>
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
