import { useState } from "react";
import { useNavigate } from "react-router-dom";

export default function DevLogin() {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);

  async function login() {
    setLoading(true);

    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        credentials: "include",
        body: JSON.stringify({
          email: "ayoub@teamroom.test",
          password: "Teamroom123$",
        }),
      });

      if (!res.ok) {
        throw new Error("Login failed");
      }

      navigate("/app");
    } catch (error) {
      console.error(error);
      alert("Login failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <button
      onClick={login}
      disabled={loading}
      className="rounded-lg bg-orange-500 px-5 py-3 font-medium text-white disabled:opacity-50"
    >
      {loading ? "Logging in..." : "Dev Login"}
    </button>
  );
}
