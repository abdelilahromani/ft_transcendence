import { apiRequest } from "./apiClient";

export async function verifyEmail(token: string): Promise<void> {
  const response = await fetch("/api/auth/verify-email", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ token }),
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => null);

    throw new Error(
      typeof errorData?.message === "string"
        ? errorData.message
        : "Email verification failed"
    );
  }
}

export async function resendVerificationEmail(
  email: string
): Promise<void> {
  await apiRequest("/auth/resend-verification", {
    method: "POST",
    body: JSON.stringify({ email }),
  });
}