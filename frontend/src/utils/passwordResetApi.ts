export async function forgotPassword(
  email: string
): Promise<void> {
  const response = await fetch("/api/auth/forgot-password", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ email }),
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => null);

    throw new Error(
      typeof errorData?.message === "string"
        ? errorData.message
        : "Failed to request password reset"
    );
  }
}

export async function resetPassword(
  token: string,
  newPassword: string
): Promise<void> {
  const response = await fetch("/api/auth/reset-password", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      token,
      newPassword,
    }),
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => null);

    throw new Error(
      typeof errorData?.message === "string"
        ? errorData.message
        : "Failed to reset password"
    );
  }
}