import { useEffect, useState } from "react";
import { Navigate, Outlet } from "react-router-dom";

import {
  getCurrentUser,
  AuthenticationRequiredError
} from "../utils/authApi";

type AuthStatus =
  | "loading"
  | "authenticated"
  | "unauthenticated"
  | "error";

export default function ProtectedRoute() {
  const [status, setStatus] = useState<AuthStatus>("loading");

  useEffect(() => {
    let active = true;

    async function checkAuth() {
      try {
        await getCurrentUser();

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
    };
  }, []);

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