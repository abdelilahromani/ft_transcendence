import { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { loginUser } from "../utils/authApi";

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
    <div className="min-h-screen bg-[#f7f8fa] lg:grid lg:grid-cols-2">
      <aside className="hidden bg-[#19192f] p-12 text-white lg:flex lg:flex-col lg:justify-center">
        <h2 className="text-4xl font-bold">
          TeamRoom
        </h2>

        <p className="mt-4 text-lg text-gray-300">
          Collaborate, connect, and grow together.
        </p>
      </aside>

      <main className="flex min-h-screen items-center justify-center p-6">
        <div className="w-full max-w-md">
          <h1 className="text-3xl font-bold text-[#19192f]">
            Sign in to TeamRoom
          </h1>

          <p className="mt-2 text-gray-500">
            Welcome back! Enter your details to continue.
          </p>

          <form onSubmit={handleSubmit} className="mt-8 space-y-4">
            <div>
              <label
                htmlFor="email"
                className="mb-2 block text-sm font-medium"
              >
                Email
              </label>

              <input
                id="email"
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="Enter your email"
                autoComplete="email"
                required
                className="w-full rounded-lg border border-gray-300 bg-white px-4 py-3"
              />
            </div>

            <div>
              <label
                htmlFor="password"
                className="mb-2 block text-sm font-medium"
              >
                Password
              </label>

              <input
                id="password"
                type="password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder="Enter your password"
                autoComplete="current-password"
                required
                className="w-full rounded-lg border border-gray-300 bg-white px-4 py-3"
              />
            </div>

            {error && (
              <p role="alert" className="text-sm text-red-600">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-lg bg-[#19192f] px-4 py-3 font-semibold text-white disabled:opacity-50"
            >
              {loading ? "Signing in..." : "Sign in"}
            </button>
          </form>

          <a
            href="/api/auth/42"
            className="mt-4 block rounded-lg border border-gray-300 bg-white px-4 py-3 text-center font-medium text-[#19192f]"
          >
            Continue with 42
          </a>

          <p className="mt-6 text-center text-sm text-gray-600">
            Don't have an account?{" "}
            <Link to="/register" className="font-semibold text-[#19192f]">
              Create account
            </Link>
          </p>
        </div>
      </main>
    </div>
  );
}