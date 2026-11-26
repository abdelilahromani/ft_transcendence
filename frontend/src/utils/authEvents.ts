export const LOGOUT_EVENT_KEY = "teamroom:logout";

export function broadcastLogout(): void {
  try {
    localStorage.setItem(
      LOGOUT_EVENT_KEY,
      crypto.randomUUID()
    );
  } catch {
    // Normal logout still works if localStorage is unavailable.
  }
}