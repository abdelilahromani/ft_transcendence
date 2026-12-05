import { Navigate, Outlet } from "react-router-dom";
import { useCurrentUser } from "../hooks/useCurrentUser";
import { AuthenticationRequiredError } from "../utils/authApi";
import { getGlobalPermissions } from "../utils/globalPermissions";

export default function AdminRoute() {
  const { data: user, isPending, error } = useCurrentUser();

  if (isPending) {
    return <p role="status">Checking Admin access...</p>;
  }

  if (error instanceof AuthenticationRequiredError || !user) {
    return <Navigate to="/login" replace />;
  }

  if (!getGlobalPermissions(user.globalRole).canAccessAdminConsole) {
    return <Navigate to="/app" replace />;
  }

  return <Outlet />;
}
