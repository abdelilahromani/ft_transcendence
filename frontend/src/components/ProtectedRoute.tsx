import { useEffect, useState } from "react";
import { Navigate, Outlet } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { LOGOUT_EVENT_KEY } from "../utils/authEvents";
import { currentUserQueryOptions } from "../hooks/useCurrentUser";

import { AuthenticationRequiredError } from "../utils/authApi";

type AuthStatus =
  | "loading"
  | "authenticated"
  | "unauthenticated"
  | "error";

export default function ProtectedRoute() {
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<AuthStatus>("loading");

  useEffect(() => {
    let active = true;

    function handleStorage(event: StorageEvent) {
      if (
        event.key === LOGOUT_EVENT_KEY &&
        event.newValue !== null
      ) {
        active = false;
        queryClient.clear();
        setStatus("unauthenticated");
      }
    }

    window.addEventListener("storage", handleStorage);

    async function checkAuth() {
      try {
        await queryClient.ensureQueryData(currentUserQueryOptions);

        if (active) {
          setStatus("authenticated");
        }
      } catch (error) {
        if (!active) return;

        if (error instanceof AuthenticationRequiredError) {
          setStatus("unauthenticated");
        } else {
          setStatus("error");
        }
      }
    }

    void checkAuth();

    return () => {
      active = false;
      window.removeEventListener("storage", handleStorage);
    };
  }, [queryClient]);

  if (status === "loading") {
    return <p role="status">Checking your session...</p>;
  }

  if (status === "unauthenticated") {
    return <Navigate to="/login" replace />;
  }

  if (status === "error") {
    return (
      <p role="alert">
        Unable to verify your session. Please try again.
      </p>
    );
  }

  return <Outlet />;
}
