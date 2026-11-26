
import { useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { CheckCircle2, XCircle, Loader2 } from "lucide-react";
import AuthLayout from "../components/AuthLayout";
import { verifyEmail } from "../utils/emailVerificationApi";

type VerificationStatus = "loading" | "success" | "error";

export default function VerifyEmail() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get("token");

  const startedToken = useRef<string | null>(null);
  const [status, setStatus] =
    useState<VerificationStatus>("loading");
  const [error, setError] = useState("");

  useEffect(() => {
    if (!token || startedToken.current === token) {
      return;
    }

    startedToken.current = token;

    verifyEmail(token)
      .then(() => {
        setStatus("success");
      })
      .catch((err: unknown) => {
        setError(
          err instanceof Error
            ? err.message
            : "Email verification failed"
        );
        setStatus("error");
      });
  }, [token]);

  return (
    <AuthLayout
      title="Email verification"
      description="Confirm your email to activate TeamRoom."
    >
      <div className="mt-8 text-center">
        {!token ? (
          <>
            <XCircle className="mx-auto size-12 text-red-500" />
            <p className="mt-4 text-sm text-red-600">
              Missing verification token.
            </p>
          </>
        ) : status === "loading" ? (
          <>
            <Loader2 className="mx-auto size-12 animate-spin text-[#FF6B35]" />
            <p role="status" className="mt-4 text-sm text-gray-600">
              Verifying your email...
            </p>
          </>
        ) : status === "success" ? (
          <>
            <CheckCircle2 className="mx-auto size-12 text-green-600" />
            <h2 className="mt-4 text-lg font-bold text-[#1a1a2e]">
              Email verified successfully!
            </h2>
            <p className="mt-2 text-sm text-gray-600">
              Your TeamRoom account is now activated.
              You can sign in.
            </p>
          </>
        ) : (
          <>
            <XCircle className="mx-auto size-12 text-red-500" />
            <p role="alert" className="mt-4 text-sm text-red-600">
              {error}
            </p>
          </>
        )}

        <Link
          to="/login"
          className="mt-6 flex h-10 w-full items-center justify-center rounded-md bg-[#FF6B35] text-sm font-bold text-[#1a1a2e] hover:bg-[#E85A2A]"
        >
          Go to sign in
        </Link>
      </div>
    </AuthLayout>
  );
}
