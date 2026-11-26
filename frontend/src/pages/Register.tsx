import { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { registerUser } from "../utils/authApi";
import AuthLayout from "../components/AuthLayout";
import AuthField from "../components/auth/AuthField";
import AuthSubmitButton from "../components/auth/AuthSubmitButton";
import {
  getApiFieldErrors,
  getApiFormError,
} from "../utils/apiClient";

type RegisterField = "username" | "email" | "password";
type RegisterFieldErrors = Partial<Record<RegisterField, string>>;

export default function Register() {
  const navigate = useNavigate();

  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<RegisterFieldErrors>({});
  const [loading, setLoading] = useState(false);

  function clearFieldError(field: RegisterField) {
    setFieldErrors((current) => ({ ...current, [field]: undefined }));
    setError("");
  }

  async function handleSubmit(
    event: React.SubmitEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    setError("");
    setFieldErrors({});
    setLoading(true);

    try {
      await registerUser({ username, email, password });

      navigate("/check-email", {
        state: { email },
      });
    } catch (requestError) {
      const backendFieldErrors = getApiFieldErrors(requestError);
      setFieldErrors({
        username: backendFieldErrors.username,
        email: backendFieldErrors.email,
        password: backendFieldErrors.password,
      });
      setError(
        getApiFormError(requestError, "Registration failed") ?? "",
      );
    } finally {
      setLoading(false);
    }
  }
  return (
    <AuthLayout
      title="Create your account"
      description="It takes a minute. You can invite teammates afterwards."
    >
      <form onSubmit={handleSubmit} className="mt-8 space-y-4">
        <AuthField
          id="username"
          label="Username"
          value={username}
          error={fieldErrors.username}
          onChange={(event) => {
            setUsername(event.target.value);
            clearFieldError("username");
          }}
          autoComplete="username"
          minLength={3}
          maxLength={30}
          required
        />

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
          loadingLabel="Creating account..."
        >
          Create account
        </AuthSubmitButton>
      </form>

      <p className="mt-6 text-center text-sm text-gray-600">
        Already have an account?{" "}
        <Link to="/login" className="font-semibold text-[#E85A2A]">
          Sign in
        </Link>
      </p>
    </AuthLayout>
  );
}
