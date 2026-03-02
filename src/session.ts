import { LocalStorage } from "@raycast/api";

const SESSION_KEY = "openclaw_session_id";

export async function getOrCreateSession(): Promise<string> {
  const existing = await LocalStorage.getItem<string>(SESSION_KEY);
  if (existing) return existing;
  const id = crypto.randomUUID();
  await LocalStorage.setItem(SESSION_KEY, id);
  return id;
}

export async function clearSession(): Promise<void> {
  await LocalStorage.removeItem(SESSION_KEY);
}
