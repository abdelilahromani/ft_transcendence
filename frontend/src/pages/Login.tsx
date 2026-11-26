import { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { loginUser } from "../utils/authApi";
import AuthLayout from "../components/AuthLayout";
import AuthField from "../components/auth/AuthField";
import AuthSubmitButton from "../components/auth/AuthSubmitButton";

export default function Login() {
  const navigate = useNavigate();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

    async function handleSubmit(
    event: React.SubmitEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    setError("");
    setLoading(true);

    try {
      await loginUser({ email, password });

      navigate("/app");
    } catch (error) {
      if (error instanceof Error) {
        setError(error.message);
      } else {
        setError("Login failed");
      }
    } finally {
      setLoading(false);
    }
  }
    
  return (
    <AuthLayout
      title="Sign in to TeamRoom"
      description="Pick up where your team left off."
    >
      <a
        href="/api/auth/42"
        className="mt-8 flex h-9 w-full items-center justify-center rounded-md border border-[#cfd3da] bg-white text-[14px] font-bold text-[#1a1a2e] hover:bg-gray-50"
      >
        Continue with 42
      </a>

      <div className="my-5 flex items-center gap-3">
        <div className="h-px flex-1 bg-[#e5e7eb]" />
        <span className="text-[12px] text-[#75758c]">
          or continue with email
        </span>
        <div className="h-px flex-1 bg-[#e5e7eb]" />
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        <AuthField
          id="email"
          label="Email"
          type="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          autoComplete="email"
          required
        />

        <AuthField
          id="password"
          label="Password"
          type="password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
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
          <p role="alert" className="text-[13px] text-red-600">
            {error}
          </p>
        )}

        <AuthSubmitButton
          loading={loading}
          loadingLabel="Signing in..."
        >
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