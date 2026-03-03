import { LocalStorage, getPreferenceValues, showToast, Toast } from "@raycast/api";
import { useCallback, useEffect, useRef, useState } from "react";
import { streamDeltas } from "./sse";
import { Exchange, Preferences } from "./types";

export function useChat(sessionId: string, onNameUpdate: (name: string) => void) {
  const [exchanges, setExchanges] = useState<Exchange[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const abortRef = useRef<AbortController | null>(null);
  const onNameUpdateRef = useRef(onNameUpdate);

  useEffect(() => {
    onNameUpdateRef.current = onNameUpdate;
  }, [onNameUpdate]);

  const storageKey = `openclaw_session_${sessionId}`;

  useEffect(() => {
    setIsLoading(true);
    LocalStorage.getItem<string>(storageKey)
      .then((stored) => {
        if (stored) {
          const parsed = JSON.parse(stored) as Exchange[];
          setExchanges(parsed.map((ex) => ({ ...ex, streaming: false })));
        } else {
          setExchanges([]);
        }
      })
      .finally(() => setIsLoading(false));
  }, [storageKey]);

  const isStreaming = exchanges.some((ex) => ex.streaming);
  useEffect(() => {
    if (isLoading || isStreaming) return;
    if (exchanges.length > 0) {
      LocalStorage.setItem(storageKey, JSON.stringify(exchanges));
    } else {
      LocalStorage.removeItem(storageKey);
    }
  }, [exchanges, isLoading, isStreaming, storageKey]);

  const sendMessage = useCallback(
    async (text: string, id: string) => {
      const prefs = getPreferenceValues<Preferences>();

      const history = [...exchanges]
        .reverse()
        .filter((ex) => !ex.streaming && !ex.error)
        .flatMap((ex) => [
          { role: "user" as const, content: ex.question },
          { role: "assistant" as const, content: ex.response },
        ]);
      history.push({ role: "user" as const, content: text });

      // Set name from first message
      if (exchanges.length === 0) {
        onNameUpdateRef.current(text.slice(0, 50));
      }

      // Prepend before any await so this batches with setSelectedId in the caller
      setExchanges((prev) => [{ id, question: text, response: "", streaming: true }, ...prev]);

      const baseUrl = (prefs.gatewayUrl || "http://localhost:18789").replace(/\/$/, "");
      const abortController = new AbortController();
      abortRef.current = abortController;

      try {
        const response = await fetch(`${baseUrl}/v1/chat/completions`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${prefs.authToken}`,
            "x-openclaw-agent-id": prefs.agentId || "main",
          },
          body: JSON.stringify({
            model: "gpt-4o",
            messages: history,
            stream: true,
            user: sessionId,
          }),
          signal: abortController.signal,
        });

        if (!response.ok || !response.body) {
          const errText = await response.text().catch(() => "");
          throw new Error(`Gateway error ${response.status}: ${errText}`);
        }

        let accumulated = "";
        let lastFlush = Date.now();
        for await (const delta of streamDeltas(response.body)) {
          accumulated += delta;
          const now = Date.now();
          if (now - lastFlush >= 50) {
            const snapshot = accumulated;
            setExchanges((prev) =>
              prev.map((ex) => (ex.id === id ? { ...ex, response: snapshot } : ex)),
            );
            lastFlush = now;
          }
        }

        setExchanges((prev) =>
          prev.map((ex) => (ex.id === id ? { ...ex, response: accumulated, streaming: false } : ex)),
        );
      } catch (err) {
        if ((err as Error).name === "AbortError") return;

        setExchanges((prev) =>
          prev.map((ex) => (ex.id === id ? { ...ex, error: String(err), streaming: false } : ex)),
        );

        await showToast({
          style: Toast.Style.Failure,
          title: "Request failed",
          message: String(err),
        });
      } finally {
        abortRef.current = null;
      }
    },
    [exchanges, sessionId],
  );

  const clearConversation = useCallback(async () => {
    abortRef.current?.abort();
    setExchanges([]);
    onNameUpdateRef.current("New conversation");
    await LocalStorage.removeItem(storageKey);
  }, [storageKey]);

  return { exchanges, isLoading, isStreaming, sendMessage, clearConversation };
}
