
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { LogOut } from "lucide-react";
import { logoutUser } from "../../utils/authApi";

export default function LogoutButton() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleLogout() {
    setLoading(true);
    setError("");

    try {
      await logoutUser();

      queryClient.clear();
      navigate("/login", { replace: true });
    } catch {
      setError("Failed to sign out. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="border-t border-gray-200 p-3">
      {error && (
        <p role="alert" className="mb-2 text-xs text-red-600">
          {error}
        </p>
      )}

      <button
        type="button"
        onClick={handleLogout}
        disabled={loading}
        className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-gray-600 hover:bg-gray-100 hover:text-[#E85A2A] disabled:opacity-50"
      >
        <LogOut size={18} aria-hidden="true" />
        {loading ? "Signing out..." : "Sign out"}
      </button>
    </div>
  );
}
