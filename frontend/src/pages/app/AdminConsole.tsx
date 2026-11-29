import { ShieldCheck, UserRoundCog } from "lucide-react";
import { useSearchParams } from "react-router-dom";
import AdminAccessRequestsPanel from "../../components/admin/AdminAccessRequestsPanel";
import AdminUsersPanel from "../../components/admin/AdminUsersPanel";
import { useCurrentUser } from "../../hooks/useCurrentUser";
import { getGlobalPermissions } from "../../utils/globalPermissions";

type AdminConsoleTab = "requests" | "users";

export default function AdminConsole() {
  const { data: currentUser } = useCurrentUser();
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedTab = searchParams.get("tab");
  const permissions = getGlobalPermissions(currentUser?.globalRole);
  const activeTab: AdminConsoleTab =
    requestedTab === "users" && permissions.canManagePlatformUsers
      ? "users"
      : permissions.canReviewAdminAccessRequests
        ? "requests"
        : "users";

  function selectTab(tab: AdminConsoleTab) {
    if (
      (tab === "requests" && !permissions.canReviewAdminAccessRequests) ||
      (tab === "users" && !permissions.canManagePlatformUsers)
    ) {
      return;
    }

    setSearchParams(tab === "requests" ? {} : { tab });
  }

  return (
    <div className="mx-auto max-w-6xl px-6 py-10 sm:px-8">
      <header className="border-b border-gray-200 pb-8">
        <p className="font-mono text-xs uppercase tracking-[0.16em] text-[#c54c25]">
          System administration
        </p>
        <div className="mt-2 flex items-start gap-4">
          <span className="mt-1 hidden size-11 shrink-0 items-center justify-center rounded-xl bg-[#19192f] text-white sm:flex">
            <ShieldCheck size={21} aria-hidden="true" />
          </span>
          <div>
            <h1 className="text-4xl font-bold tracking-tight text-[#19192f]">
              Admin Console
            </h1>
            <p className="mt-3 max-w-2xl text-base leading-7 text-[#55556e]">
              Review Admin access requests and manage platform accounts. Team
              membership and team-level roles remain separate.
            </p>
          </div>
        </div>
      </header>

      <div
        role="tablist"
        aria-label="Admin Console sections"
        className="mt-7 flex gap-2 border-b border-gray-200"
      >
        {permissions.canReviewAdminAccessRequests && (
          <ConsoleTab
            active={activeTab === "requests"}
            icon={ShieldCheck}
            label="Access requests"
            onClick={() => selectTab("requests")}
          />
        )}
        {permissions.canManagePlatformUsers && (
          <ConsoleTab
            active={activeTab === "users"}
            icon={UserRoundCog}
            label="Platform users"
            onClick={() => selectTab("users")}
          />
        )}
      </div>

      <div
        role="tabpanel"
        aria-label={
          activeTab === "requests" ? "Access requests" : "Platform users"
        }
      >
        {activeTab === "requests" &&
        permissions.canReviewAdminAccessRequests ? (
          <AdminAccessRequestsPanel />
        ) : permissions.canManagePlatformUsers ? (
          <AdminUsersPanel />
        ) : null}
      </div>
    </div>
  );
}

function ConsoleTab({
  active,
  icon: Icon,
  label,
  onClick,
}: {
  active: boolean;
  icon: typeof ShieldCheck;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      onClick={onClick}
      className={`relative flex items-center gap-2 px-3 pb-3 text-sm font-bold transition-colors ${
        active ? "text-[#19192f]" : "text-[#77778c] hover:text-[#19192f]"
      }`}
    >
      <Icon size={16} aria-hidden="true" />
      {label}
      {active && (
        <span className="absolute inset-x-0 -bottom-px h-0.5 rounded-full bg-[#ff6836]" />
      )}
    </button>
  );
}
