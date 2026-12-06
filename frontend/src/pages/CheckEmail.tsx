import { Link, Navigate, useLocation } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { currentUserQueryOptions } from "../hooks/useCurrentUser";
import { MailCheck } from "lucide-react";
import AuthLayout from "../components/AuthLayout";
import { useState } from "react";
import { resendVerificationEmail } from "../utils/emailVerificationApi";
import AuthField from "../components/auth/AuthField";
import { getApiFieldError, getApiFormError } from "../utils/apiClient";

export default function CheckEmail() {
  const location = useLocation();

  const initialEmail =
    typeof location.state?.email === "string" ? location.state.email : "";

  const [email, setEmail] = useState(initialEmail);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [emailError, setEmailError] = useState("");

  const { data: currentUser, isPending: isCheckingSession } = useQuery({
    ...currentUserQueryOptions,
    refetchInterval: false,
  });

  async function handleResend(event: React.SubmitEvent<HTMLFormElement>) {
    event.preventDefault();

    setLoading(true);
    setMessage("");
    setError("");
    setEmailError("");

    try {
      await resendVerificationEmail(email);

      setMessage(
        "If your account needs verification, a new email will be sent if eligible.",
      );
    } catch (err) {
      setEmailError(getApiFieldError(err, "email") ?? "");

      setError(
        getApiFormError(err, "Failed to resend verification email") ?? "",
      );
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
      title="Check your email"
      description="You're one step away from joining TeamRoom."
    >
      <div className="mt-8 text-center">
        <div className="mx-auto flex size-16 items-center justify-center rounded-full bg-brand-50">
          <MailCheck className="size-8 text-brand-500" />
        </div>

        <h2 className="mt-5 text-lg font-bold text-ink-900">
          Verify your email address
        </h2>

        <p className="mt-3 text-sm leading-6 text-ink-600">
          We've sent you a verification link. Open your inbox and click the link
          to activate your TeamRoom account.
        </p>

        <p className="mt-3 text-xs text-ink-500">
          Didn't receive it? Check your spam folder.
        </p>

        <form onSubmit={handleResend} noValidate className="mt-6 space-y-3">
          <div className="text-left">
            <AuthField
              id="verification-email"
              label="Email address"
              type="email"
              value={email}
              error={emailError}
              onChange={(event) => {
                setEmail(event.target.value);
                setEmailError("");
                setError("");
                setMessage("");
              }}
              autoComplete="email"
              required
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-md border border-ink-300 bg-white px-4 py-2 text-sm font-bold text-ink-900 hover:bg-ink-100 disabled:opacity-50"
          >
            {loading ? "Sending..." : "Resend verification email"}
          </button>

          {message && (
            <p role="status" className="text-sm text-green-600">
              {message}
            </p>
          )}

          {error && (
            <p role="alert" className="text-sm text-red-600">
              {error}
            </p>
          )}
        </form>

        <Link
          to="/login"
          className="mt-6 flex h-10 w-full items-center justify-center rounded-md bg-brand-500 text-sm font-bold text-ink-900 hover:bg-brand-600"
        >
          Back to sign in
        </Link>
      </div>
    </AuthLayout>
  );
}
