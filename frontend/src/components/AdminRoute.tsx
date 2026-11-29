import { Navigate, Outlet } from "react-router-dom";
import { useCurrentUser } from "../hooks/useCurrentUser";
import { getGlobalPermissions } from "../utils/globalPermissions";

export default function AdminRoute() {
  const { data: user, isPending, isError } = useCurrentUser();

  if (isPending) {
    return <p role="status">Checking Admin access...</p>;
  }

  if (isError || !user) {
    return <Navigate to="/login" replace />;
  }

  if (!getGlobalPermissions(user.globalRole).canAccessAdminConsole) {
    return <Navigate to="/app" replace />;
  }

  return <Outlet />;
}
