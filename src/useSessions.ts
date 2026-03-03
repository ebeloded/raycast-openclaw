import { LocalStorage } from "@raycast/api";
import { randomUUID } from "crypto";
import { useCallback, useEffect, useRef, useState } from "react";
import { SessionMeta } from "./types";

const SESSIONS_KEY = "openclaw_sessions";
const OLD_EXCHANGES_KEY = "openclaw_exchanges";
const OLD_SESSION_KEY = "openclaw_session_id";

export function useSessions() {
  const [sessions, setSessions] = useState<SessionMeta[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const isLoadingRef = useRef(true);

  useEffect(() => {
    async function load() {
      const stored = await LocalStorage.getItem<string>(SESSIONS_KEY);
      if (stored) {
        setSessions(JSON.parse(stored) as SessionMeta[]);
      } else {
        // Migration: check for old single-session data
        const oldExchanges = await LocalStorage.getItem<string>(OLD_EXCHANGES_KEY);
        const oldSessionId = await LocalStorage.getItem<string>(OLD_SESSION_KEY);
        if (oldExchanges && oldSessionId) {
          const meta: SessionMeta = {
            id: oldSessionId,
            name: "Imported conversation",
            createdAt: Date.now(),
          };
          try {
            const exchanges = JSON.parse(oldExchanges);
            // Exchanges are stored newest-first; oldest question is at the end
            if (exchanges.length > 0) {
              meta.name = exchanges[exchanges.length - 1].question.slice(0, 50);
            }
          } catch {
            // ignore parse errors
          }
          await LocalStorage.setItem(`openclaw_session_${oldSessionId}`, oldExchanges);
          await LocalStorage.removeItem(OLD_EXCHANGES_KEY);
          await LocalStorage.removeItem(OLD_SESSION_KEY);
          const migrated = [meta];
          await LocalStorage.setItem(SESSIONS_KEY, JSON.stringify(migrated));
          setSessions(migrated);
        }
      }
      isLoadingRef.current = false;
      setIsLoading(false);
    }
    load();
  }, []);

  useEffect(() => {
    if (isLoadingRef.current) return;
    LocalStorage.setItem(SESSIONS_KEY, JSON.stringify(sessions));
  }, [sessions]);

  const createSession = useCallback((): SessionMeta => {
    const meta: SessionMeta = {
      id: randomUUID(),
      name: "New conversation",
      createdAt: Date.now(),
    };
    setSessions((prev) => [meta, ...prev]);
    return meta;
  }, []);

  const updateSession = useCallback((meta: SessionMeta) => {
    setSessions((prev) => prev.map((s) => (s.id === meta.id ? meta : s)));
  }, []);

  const deleteSession = useCallback(async (id: string) => {
    setSessions((prev) => prev.filter((s) => s.id !== id));
    await LocalStorage.removeItem(`openclaw_session_${id}`);
  }, []);

  return { sessions, isLoading, createSession, updateSession, deleteSession };
}
