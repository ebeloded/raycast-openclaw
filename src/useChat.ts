import { getPreferenceValues, showToast, Toast } from "@raycast/api";
import { useCallback, useRef, useState } from "react";
import { streamDeltas } from "./sse";
import { getOrCreateSession, clearSession } from "./session";
import { Message, Preferences } from "./types";

export function useChat() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  const sendMessage = useCallback(async (text: string) => {
    if (!text.trim() || isLoading) return;

    const prefs = getPreferenceValues<Preferences>();
    const sessionKey = await getOrCreateSession();

    // Add user message to history
    const userMsg: Message = { id: crypto.randomUUID(), role: "user", content: text };
    const assistantId = crypto.randomUUID();
    const assistantMsg: Message = { id: assistantId, role: "assistant", content: "", streaming: true };

    setMessages((prev) => [...prev, userMsg, assistantMsg]);
    setIsLoading(true);

    // Build messages array for API (strip streaming flag, exclude system role if needed)
    const history = [...messages, userMsg].map(({ role, content }) => ({ role, content }));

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
          model: "gpt-4o", // gateway ignores this, but field is required by spec
          messages: history,
          stream: true,
          user: sessionKey,
        }),
        signal: abortController.signal,
      });

      if (!response.ok || !response.body) {
        const errText = await response.text().catch(() => "");
        throw new Error(`Gateway error ${response.status}: ${errText}`);
      }

      // Stream deltas into the assistant message
      for await (const delta of streamDeltas(response.body)) {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantId ? { ...m, content: m.content + delta } : m
          )
        );
      }

      // Mark streaming done
      setMessages((prev) =>
        prev.map((m) => (m.id === assistantId ? { ...m, streaming: false } : m))
      );
    } catch (err) {
      if ((err as Error).name === "AbortError") return;

      setMessages((prev) =>
        prev.map((m) =>
          m.id === assistantId
            ? { ...m, content: "[Error: " + String(err) + "]", streaming: false }
            : m
        )
      );

      await showToast({ style: Toast.Style.Failure, title: "Request failed", message: String(err) });
    } finally {
      setIsLoading(false);
      abortRef.current = null;
    }
  }, [messages, isLoading]);

  const clearConversation = useCallback(async () => {
    abortRef.current?.abort();
    setMessages([]);
    setIsLoading(false);
    await clearSession(); // new session key next time
  }, []);

  return { messages, isLoading, sendMessage, clearConversation };
}
