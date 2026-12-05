import type { KeyboardEvent } from "react";
import { ShieldCheck, UserRoundCog } from "lucide-react";
import { useSearchParams } from "react-router-dom";
import AdminAccessRequestsPanel from "../../components/admin/AdminAccessRequestsPanel";
import AdminUsersPanel from "../../components/admin/AdminUsersPanel";
import { useCurrentUser } from "../../hooks/useCurrentUser";
import { getGlobalPermissions } from "../../utils/globalPermissions";

const consoleTabs = [
  {
    id: "requests",
    label: "Access requests",
    icon: ShieldCheck,
    permission: "canReviewAdminAccessRequests",
  },
  {
    id: "users",
    label: "Platform users",
    icon: UserRoundCog,
    permission: "canManagePlatformUsers",
  },
] as const;

type AdminConsoleTab = (typeof consoleTabs)[number]["id"];

export default function AdminConsole() {
  const { data: currentUser } = useCurrentUser();
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedTab = searchParams.get("tab");
  const permissions = getGlobalPermissions(currentUser?.globalRole);
  const tabs = consoleTabs.filter(({ permission }) => permissions[permission]);
  const activeTab = tabs.find(({ id }) => id === requestedTab)?.id ?? tabs[0]?.id;

  function selectTab(tab: AdminConsoleTab) {
    setSearchParams(tab === "requests" ? {} : { tab });
  }

  function onTabKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    let nextIndex: number;
    switch (event.key) {
      case "ArrowLeft":
        nextIndex = (index + tabs.length - 1) % tabs.length;
        break;
      case "ArrowRight":
        nextIndex = (index + 1) % tabs.length;
        break;
      case "Home":
        nextIndex = 0;
        break;
      case "End":
        nextIndex = tabs.length - 1;
        break;
      default:
        return;
    }
    event.preventDefault();
    const nextTab = tabs[nextIndex].id;
    document.getElementById(`admin-tab-${nextTab}`)?.focus();
    if (nextTab !== activeTab) selectTab(nextTab);
  }

  return (
    <div className="mx-auto max-w-6xl px-6 py-10 sm:px-8">
      <header className="border-b border-ink-200 pb-8">
        <p className="font-mono text-xs uppercase tracking-[0.16em] text-brand-700">
          System administration
        </p>
        <div className="mt-2 flex items-start gap-4">
          <span className="mt-1 hidden size-11 shrink-0 items-center justify-center rounded-xl bg-ink-900 text-white sm:flex">
            <ShieldCheck size={21} aria-hidden="true" />
          </span>
          <div>
            <h1 className="text-4xl font-bold tracking-tight text-ink-900">
              Admin Console
            </h1>
            <p className="mt-3 max-w-2xl text-base leading-7 text-ink-600">
              Review Admin access requests and manage platform accounts. Team
              membership and team-level roles remain separate.
            </p>
          </div>
        </div>
      </header>

      <div
        role="tablist"
        aria-label="Admin Console sections"
        className="mt-7 flex gap-2 border-b border-ink-200"
      >
        {tabs.map(({ id, icon, label }, index) => (
          <ConsoleTab
            key={id}
            id={id}
            active={activeTab === id}
            icon={icon}
            label={label}
            onClick={() => selectTab(id)}
            onKeyDown={(event) => onTabKeyDown(event, index)}
          />
        ))}
      </div>

      {tabs.map(({ id }) => (
        <div
          key={id}
          id={`admin-panel-${id}`}
          role="tabpanel"
          aria-labelledby={`admin-tab-${id}`}
          hidden={activeTab !== id}
        >
          {activeTab === id &&
            (id === "requests" ? <AdminAccessRequestsPanel /> : <AdminUsersPanel />)}
        </div>
      ))}
    </div>
  );
}

function ConsoleTab({
  id,
  active,
  icon: Icon,
  label,
  onClick,
  onKeyDown,
}: {
  id: AdminConsoleTab;
  active: boolean;
  icon: typeof ShieldCheck;
  label: string;
  onClick: () => void;
  onKeyDown: (event: KeyboardEvent<HTMLButtonElement>) => void;
}) {
  return (
    <button
      type="button"
      role="tab"
      id={`admin-tab-${id}`}
      aria-controls={`admin-panel-${id}`}
      aria-selected={active}
      tabIndex={active ? 0 : -1}
      onClick={onClick}
      onKeyDown={onKeyDown}
      className={`relative flex items-center gap-2 px-3 pb-3 text-sm font-bold transition-colors ${
        active ? "text-ink-900" : "text-ink-500 hover:text-ink-900"
      }`}
    >
      <Icon size={16} aria-hidden="true" />
      {label}
      {active && (
        <span className="absolute inset-x-0 -bottom-px h-0.5 rounded-full bg-brand-500" />
      )}
    </button>
  );
}
