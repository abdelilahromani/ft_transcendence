import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate, Link, Navigate, useSearchParams } from "react-router-dom";
import { authKeys, loginUser, EmailNotVerifiedError } from "../utils/authApi";
import { getApiFieldErrors, getApiFormError } from "../utils/apiClient";
import AuthLayout from "../components/AuthLayout";
import AuthField from "../components/auth/AuthField";
import AuthSubmitButton from "../components/auth/AuthSubmitButton";
import { currentUserQueryOptions } from "../hooks/useCurrentUser";

const oauthErrorMessages: Record<string, string> = {
  invalid_callback: "The 42 sign-in response was incomplete. Please try again.",
  invalid_state:
    "Your 42 sign-in session expired or was invalid. Please try again.",
  account_conflict:
    "This 42 account conflicts with an existing TeamRoom account.",
  unavailable: "42 sign-in is temporarily unavailable.",
  oauth_failed: "42 sign-in failed. Please try again.",
};

type LoginField = "email" | "password";

type LoginFieldErrors = Partial<Record<LoginField, string>>;

export default function Login() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const [fieldErrors, setFieldErrors] = useState<LoginFieldErrors>({});

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [verificationEmail, setVerificationEmail] = useState<string | null>(
    null,
  );
  const [loading, setLoading] = useState(false);
  const { data: currentUser, isPending: isCheckingSession } = useQuery({
    ...currentUserQueryOptions,
    refetchInterval: false,
  });
  const oauthErrorCode = searchParams.get("oauthError");
  const oauthError = oauthErrorCode
    ? (oauthErrorMessages[oauthErrorCode] ??
      "42 sign-in could not be completed. Please try again.")
    : undefined;

  function clearOAuthError() {
    if (!oauthErrorCode) {
      return;
    }

    setSearchParams(
      (current) => {
        const next = new URLSearchParams(current);
        next.delete("oauthError");
        return next;
      },
      { replace: true },
    );
  }
  function clearFieldError(field: LoginField) {
    setFieldErrors((current) => ({
      ...current,
      [field]: undefined,
    }));

    setError("");
    setVerificationEmail(null);
  }

  async function handleSubmit(event: React.SubmitEvent<HTMLFormElement>) {
    event.preventDefault();

    setError("");
    setFieldErrors({});
    setVerificationEmail(null);
    setLoading(true);

    try {
      const user = await loginUser({ email, password });

      queryClient.clear();
      queryClient.setQueryData(authKeys.currentUser, user);

      navigate("/app");
    } catch (error) {
      if (error instanceof EmailNotVerifiedError) {
        setError(error.message);
        setVerificationEmail(email);
      } else {
        const backendFieldErrors = getApiFieldErrors(error);

        setFieldErrors({
          email: backendFieldErrors.email,
          password: backendFieldErrors.password,
        });

        setError(getApiFormError(error, "Login failed") ?? "");
      }
    } finally {
      setLoading(false);
    }
  }

  if (isCheckingSession) {
    return <p role="status">Checking your session...</p>;
  }

  if (currentUser) {
    return <Navigate to="/app" replace />;
  }

  return (
    <AuthLayout
      title="Sign in to TeamRoom"
      description="Pick up where your team left off."
    >
      <a
        href="/api/auth/42"
        onClick={clearOAuthError}
        className="mt-8 flex h-9 w-full items-center justify-center rounded-md border border-[#cfd3da] bg-white text-[14px] font-bold text-[#1a1a2e] hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-[#c2410c]/30"
      >
        Continue with 42
      </a>

      {oauthError && (
        <p role="alert" className="mt-2 text-[13px] text-red-600">
          {oauthError}
        </p>
      )}

      <div className="my-5 flex items-center gap-3">
        <div className="h-px flex-1 bg-[#e5e7eb]" />
        <span className="text-[12px] text-[#75758c]">
          or continue with email
        </span>
        <div className="h-px flex-1 bg-[#e5e7eb]" />
      </div>

      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <AuthField
          id="email"
          label="Email"
          type="email"
          value={email}
          error={fieldErrors.email}
          onChange={(event) => {
            setEmail(event.target.value);
            clearFieldError("email");
          }}
          autoComplete="email"
          required
        />

        <AuthField
          id="password"
          label="Password"
          type="password"
          value={password}
          error={fieldErrors.password}
          onChange={(event) => {
            setPassword(event.target.value);
            clearFieldError("password");
          }}
          autoComplete="current-password"
          required
        />
        <div className="text-right">
          <Link
            to="/forgot-password"
            className="text-[13px] font-medium text-[#E85A2A] hover:underline"
          >
            Forgot password?
          </Link>
        </div>

        {error && (
          <div className="space-y-1">
            <p role="alert" className="text-[13px] text-red-600">
              {error}
            </p>

            {verificationEmail && verificationEmail === email && (
              <Link
                to="/check-email"
                state={{ email: verificationEmail }}
                className="inline-block text-[13px] font-semibold text-[#E85A2A] hover:underline"
              >
                Verify your email
              </Link>
            )}
          </div>
        )}

        <AuthSubmitButton loading={loading} loadingLabel="Signing in...">
          Sign in
        </AuthSubmitButton>
      </form>

      <p className="mt-6 text-center text-[13px] text-[#5a5a72]">
        Don't have an account?{" "}
        <Link
          to="/register"
          className="font-bold text-[#E85A2A] hover:underline"
        >
          Create account
        </Link>
      </p>
    </AuthLayout>
  );
}
