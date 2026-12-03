import { useState } from "react";
import { Link } from "react-router-dom";
import { MailCheck } from "lucide-react";
import AuthLayout from "../components/AuthLayout";
import AuthField from "../components/auth/AuthField";
import AuthSubmitButton from "../components/auth/AuthSubmitButton";
import { forgotPassword } from "../utils/passwordResetApi";
import { getApiFieldError, getApiFormError } from "../utils/apiClient";

export default function ForgotPassword() {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const [emailError, setEmailError] = useState("");
  const [error, setError] = useState("");

  async function handleSubmit(event: React.SubmitEvent<HTMLFormElement>) {
    event.preventDefault();

    setLoading(true);
    setError("");
    setEmailError("");

    try {
      await forgotPassword(email);
      setSuccess(true);
    } catch (err) {
      setEmailError(getApiFieldError(err, "email") ?? "");

      setError(getApiFormError(err, "Failed to request password reset") ?? "");
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthLayout
      title={success ? "Check your email" : "Recover password"}
      description={
        success
          ? "Follow the instructions in your email."
          : "Enter your email to reset your password."
      }
    >
      {success ? (
        <div className="mt-8 text-center">
          <div className="mx-auto flex size-16 items-center justify-center rounded-full bg-orange-50">
            <MailCheck className="size-8 text-[#FF6B35]" />
          </div>

          <p role="status" className="mt-5 text-sm leading-6 text-[#5a5a72]">
            If an eligible account exists, a password reset link will be sent to
            your email address.
          </p>

          <p className="mt-3 text-xs text-gray-500">
            Check your inbox and spam folder. The link expires in 15 minutes.
          </p>

          <button
            type="button"
            onClick={() => setSuccess(false)}
            className="mt-5 text-sm font-bold text-[#E85A2A] hover:underline"
          >
            Try again
          </button>
        </div>
      ) : (
        <form onSubmit={handleSubmit} noValidate className="mt-8 space-y-4">
          <AuthField
            id="email"
            label="Email address"
            type="email"
            value={email}
            error={emailError}
            onChange={(event) => {
              setEmail(event.target.value);
              setEmailError("");
              setError("");
            }}
            autoComplete="email"
            required
          />

          {error && (
            <p role="alert" className="text-sm text-red-600">
              {error}
            </p>
          )}

          <AuthSubmitButton loading={loading} loadingLabel="Sending...">
            Send reset link
          </AuthSubmitButton>
        </form>
      )}

      <p className="mt-6 text-center text-sm text-[#5a5a72]">
        <Link to="/login" className="font-bold text-[#E85A2A] hover:underline">
          Back to sign in
        </Link>
      </p>
    </AuthLayout>
  );
}
