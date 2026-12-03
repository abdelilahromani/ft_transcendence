import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { CheckCircle2 } from "lucide-react";
import AuthLayout from "../components/AuthLayout";
import AuthField from "../components/auth/AuthField";
import AuthSubmitButton from "../components/auth/AuthSubmitButton";
import { resetPassword } from "../utils/passwordResetApi";
import { getApiFieldError, getApiFormError } from "../utils/apiClient";

export default function ResetPassword() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get("token");
  const [passwordError, setPasswordError] = useState("");
  const [confirmPasswordError, setConfirmPasswordError] = useState("");

  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(event: React.SubmitEvent<HTMLFormElement>) {
    event.preventDefault();

    setError("");
    setPasswordError("");
    setConfirmPasswordError("");

    if (!token) {
      setError("Missing password reset token");
      return;
    }

    if (password !== confirmPassword) {
      setConfirmPasswordError("Passwords do not match");
      return;
    }

    setLoading(true);

    try {
      await resetPassword(token, password);

      setPassword("");
      setConfirmPassword("");
      setSuccess(true);
    } catch (err) {
      setPasswordError(getApiFieldError(err, "newPassword") ?? "");

      setError(
        getApiFieldError(err, "token") ??
          getApiFormError(err, "Failed to reset password") ??
          "",
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthLayout
      title={success ? "Password updated" : "Reset your password"}
      description={
        success
          ? "You can now sign in with your new password."
          : "Choose a new password for your TeamRoom account."
      }
    >
      {success ? (
        <div className="mt-8 text-center">
          <CheckCircle2 className="mx-auto size-14 text-green-600" />

          <p role="status" className="mt-4 text-sm text-[#5a5a72]">
            Your password has been reset successfully.
          </p>
        </div>
      ) : !token || !/^[a-f0-9]{64}$/.test(token) ? (
        <div className="mt-8 text-center">
          <p role="alert" className="text-sm text-red-600">
            Invalid or missing password reset token.
          </p>

          <Link
            to="/forgot-password"
            className="mt-4 inline-block text-sm font-bold text-[#E85A2A] hover:underline"
          >
            Request a new reset link
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit} noValidate className="mt-8 space-y-4">
          <AuthField
            id="password"
            label="New password"
            type="password"
            value={password}
            error={passwordError}
            onChange={(event) => {
              setPassword(event.target.value);
              setPasswordError("");
              setConfirmPasswordError("");
            }}
            autoComplete="new-password"
            minLength={8}
            required
          />

          <AuthField
            id="confirm-password"
            label="Confirm new password"
            type="password"
            value={confirmPassword}
            error={confirmPasswordError}
            onChange={(event) => {
              setConfirmPassword(event.target.value);
              setConfirmPasswordError("");
            }}
            autoComplete="new-password"
            minLength={8}
            required
          />

          {error && (
            <p role="alert" className="text-sm text-red-600">
              {error}
            </p>
          )}

          <AuthSubmitButton
            loading={loading}
            loadingLabel="Resetting password..."
          >
            Reset password
          </AuthSubmitButton>

          <Link
            to="/forgot-password"
            className="block text-center text-xs text-[#5a5a72] hover:underline"
          >
            Request a new reset link
          </Link>
        </form>
      )}

      <Link
        to="/login"
        className="mt-6 block text-center text-sm font-bold text-[#E85A2A] hover:underline"
      >
        Back to sign in
      </Link>
    </AuthLayout>
  );
}
