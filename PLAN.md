# Raycast OpenClaw Chat Extension - Development Plan

## 1. Architecture Overview

The extension is a single Raycast command (`chat`) that presents a chat-style UI backed by the OpenClaw gateway's OpenAI-compatible streaming API.

**Core design choices:**
- **List-based chat UI** -- Raycast has no native chat component. The `List` component with `filtering={false}` is the idiomatic approach: the search bar doubles as the message input, messages render as list items.
- **Streaming via ReadableStream** -- Use `fetch` with a `ReadableStream` reader + `TextDecoder` to consume SSE chunks incrementally. Update React state on each delta to produce live streaming output.
- **Persistent sessions via LocalStorage** -- Generate a UUID session key on first use, persist it with `@raycast/api`'s `LocalStorage`. Pass it as the `user` field in every API call so the gateway maintains conversation continuity.
- **Pure React state** -- No external state library. `useState` + a custom `useChat` hook covers everything.

---

## 2. File Structure

```
raycast-openclaw/
├── package.json          # Extension manifest, preferences, deps
├── tsconfig.json         # Mirrors raycast-commands tsconfig exactly
├── assets/
│   └── icon.png          # Extension icon (copy from raycast-commands or generate)
└── src/
    ├── chat.tsx          # Main command entry point -- List UI
    ├── useChat.ts        # Custom hook: message state + streaming logic
    ├── session.ts        # Session key: get-or-create from LocalStorage
    ├── sse.ts            # SSE stream parser utility
    └── types.ts          # Shared TypeScript types
```

---

## 3. File-by-File Implementation Plan

### `package.json`

Copy the shape from `raycast-commands/package.json`. Key changes:

```json
{
  "name": "openclaw-chat",
  "title": "OpenClaw Chat",
  "description": "Chat with your OpenClaw AI assistant (Aiden)",
  "icon": "assets/icon.png",
  "author": "ebeloded",
  "license": "MIT",
  "commands": [
    {
      "name": "chat",
      "title": "Chat with Aiden",
      "subtitle": "OpenClaw",
      "description": "Open a chat session with your OpenClaw AI assistant",
      "mode": "view"
    }
  ],
  "preferences": [
    {
      "name": "gatewayUrl",
      "title": "Gateway URL",
      "description": "OpenClaw gateway base URL",
      "type": "textfield",
      "placeholder": "http://localhost:18789",
      "default": "http://localhost:18789",
      "required": false
    },
    {
      "name": "authToken",
      "title": "Auth Token",
      "description": "Bearer token for the OpenClaw gateway (OPENCLAW_GATEWAY_TOKEN)",
      "type": "password",
      "required": true
    },
    {
      "name": "agentId",
      "title": "Agent ID",
      "description": "Target agent ID sent as x-openclaw-agent-id header",
      "type": "textfield",
      "placeholder": "main",
      "default": "main",
      "required": false
    }
  ],
  "dependencies": {
    "@raycast/api": "^1.102.2"
  },
  "devDependencies": {
    "@raycast/eslint-config": "^2.1.10",
    "@types/node": "20.17.30",
    "eslint": "^9.38.0",
    "typescript": "^5.9.3"
  },
  "scripts": {
    "build": "ray build",
    "dev": "ray develop",
    "fix-lint": "ray lint --fix",
    "lint": "ray lint"
  }
}
```

Note: `"mode": "view"` is required (not `"no-view"`) because the command renders a UI.

---

### `tsconfig.json`

Copy exactly from `raycast-commands`:

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "ESNext",
    "lib": ["ES2022"],
    "jsx": "react-jsx",
    "moduleResolution": "Bundler",
    "resolveJsonModule": true,
    "strict": true,
    "types": ["node"]
  },
  "include": ["src"]
}
```

---

### `src/types.ts`

```typescript
export type Role = "user" | "assistant" | "system";

export interface Message {
  id: string;         // crypto.randomUUID() for keying list items
  role: Role;
  content: string;
  streaming?: boolean; // true while the assistant is still writing
}

export interface Preferences {
  gatewayUrl: string;
  authToken: string;
  agentId: string;
}
```

---

### `src/session.ts`

Manages a persistent session key so the gateway keeps conversation continuity between Raycast sessions.

```typescript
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
```

---

### `src/sse.ts`

Utility to consume a `ReadableStream` from a fetch response and yield SSE content deltas.

```typescript
/**
 * Async generator that reads an SSE stream from a fetch Response body
 * and yields text delta strings from chat.completions chunks.
 */
export async function* streamDeltas(body: ReadableStream<Uint8Array>): AsyncGenerator<string> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });

      // SSE lines are separated by \n; events by \n\n
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? ""; // keep incomplete last line

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed.startsWith("data:")) continue;

        const raw = trimmed.slice("data:".length).trim();
        if (raw === "[DONE]") return;

        try {
          const chunk = JSON.parse(raw);
          const delta: string = chunk?.choices?.[0]?.delta?.content ?? "";
          if (delta) yield delta;
        } catch {
          // malformed chunk -- ignore
        }
      }
    }
  } finally {
    reader.releaseLock();
  }
}
```

---

### `src/useChat.ts`

The core hook. Manages messages array, handles streaming, exposes `sendMessage` and `clearConversation`.

```typescript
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
```

Key detail: `setMessages` uses the functional updater form `(prev) => ...` throughout streaming to avoid stale closure issues.

---

### `src/chat.tsx`

The main command. Renders a `List` where the search bar is the message input.

```tsx
import {
  Action,
  ActionPanel,
  Color,
  Icon,
  List,
  getPreferenceValues,
} from "@raycast/api";
import { useState } from "react";
import { useChat } from "./useChat";
import { Message } from "./types";

function messageIcon(msg: Message) {
  if (msg.role === "user") return { source: Icon.Person, tintColor: Color.Blue };
  if (msg.streaming) return { source: Icon.CircleProgress, tintColor: Color.Green };
  return { source: Icon.SpeechBubble, tintColor: Color.Green };
}

function messageTitle(msg: Message): string {
  const label = msg.role === "user" ? "You" : "Aiden";
  // Truncate long content for list title
  const preview = msg.content.length > 80 ? msg.content.slice(0, 80) + "..." : msg.content;
  return `${label}: ${preview || "(streaming...)"}`;
}

export default function ChatCommand() {
  const { messages, isLoading, sendMessage, clearConversation } = useChat();
  const [input, setInput] = useState("");

  async function handleSend() {
    const text = input.trim();
    if (!text) return;
    setInput(""); // clear search bar immediately
    await sendMessage(text);
  }

  return (
    <List
      isLoading={isLoading}
      filtering={false}
      searchText={input}
      onSearchTextChange={setInput}
      searchBarPlaceholder="Type a message and press Enter..."
      isShowingDetail={messages.length > 0}
      actions={
        <ActionPanel>
          <Action title="Send Message" icon={Icon.ArrowRight} onAction={handleSend} />
        </ActionPanel>
      }
    >
      {messages.length === 0 ? (
        <List.EmptyView
          icon={Icon.SpeechBubble}
          title="Chat with Aiden"
          description="Type a message and press Enter to start"
        />
      ) : (
        messages.map((msg) => (
          <List.Item
            key={msg.id}
            icon={messageIcon(msg)}
            title={messageTitle(msg)}
            detail={
              <List.Item.Detail
                markdown={msg.content || "*...*"}
              />
            }
            actions={
              <ActionPanel>
                <Action title="Send Message" icon={Icon.ArrowRight} onAction={handleSend} />
                <Action.CopyToClipboard
                  title="Copy Message"
                  content={msg.content}
                  shortcut={{ modifiers: ["cmd"], key: "c" }}
                />
                <Action
                  title="Clear Conversation"
                  icon={Icon.Trash}
                  style={Action.Style.Destructive}
                  shortcut={{ modifiers: ["cmd", "shift"], key: "delete" }}
                  onAction={clearConversation}
                />
              </ActionPanel>
            }
          />
        ))
      )}
    </List>
  );
}
```

---

## 4. Gotchas with Raycast API for Chat-Style UIs

### Search bar as input field
- `filtering={false}` must be set or Raycast will filter list items using `searchText`.
- Setting `searchText={input}` and `onSearchTextChange={setInput}` turns the bar into a controlled input.
- `setInput("")` after send resets the bar -- this is the recommended way to "clear" it.
- There is **no way to programmatically focus** the search bar; it starts focused by default.

### Streaming and re-renders
- Every `setMessages(...)` call during streaming triggers a full list re-render.
- This is generally fine for a short conversation but becomes janky with very long messages or slow streams.
- Throttling delta updates (batching every ~50ms) can smooth this out if needed.
- Use the **functional updater form** `setMessages(prev => ...)` inside async generators to avoid stale closures.

### Detail panel
- `isShowingDetail` on `<List>` enables the two-pane layout (items on left, detail on right).
- Markdown is rendered in `<List.Item.Detail markdown={...} />` -- use this for the full message content.
- The detail pane does **not** auto-scroll; the last item will be selected/visible if you call `setSelectedItemId` or structure items so the latest is last.

### No auto-scroll
- Raycast does not expose a scroll-to-bottom API.
- Workaround: track the last message ID and use `List`'s `selectedItemId` prop to keep the newest message selected as it streams. This effectively keeps the view on the latest message.

### AbortController
- Navigating away from the command does NOT automatically abort in-flight requests.
- Store an `AbortController` ref and call `.abort()` in `clearConversation` and optionally in a cleanup effect.

### Icon assets
- The `assets/icon.png` must exist and be at least 512x512. Copy from `raycast-commands` or use any PNG.

---

## 5. Handling Streaming SSE in Raycast

Raycast extensions run as Node.js processes and have full access to the Fetch API with `ReadableStream`. The approach:

1. **Request with `stream: true`** in the body.
2. **Read `response.body`** as a `ReadableStream<Uint8Array>`.
3. **Decode with `TextDecoder`** using `{ stream: true }` so multi-byte characters split across chunks are handled correctly.
4. **Buffer and split on `\n`** -- SSE events are newline-delimited, double-newline separated.
5. **Parse `data: {...}` lines** -- skip `[DONE]`, ignore non-data lines, parse JSON.
6. **Extract `choices[0].delta.content`** -- append to the current assistant message via `setMessages`.

The `sse.ts` utility (see above) encapsulates this as an `AsyncGenerator<string>` for clean consumption in `useChat.ts`.

**Important:** The gateway must not timeout on slow consumers. If the gateway has a read timeout, consider sending a keep-alive ping or increasing the gateway timeout. The local gateway should be fine.

---

## 6. Handling Persistent Sessions

The `user` field in OpenAI chat completions is an opaque string. The OpenClaw gateway uses it as a session key to route to the same agent conversation context.

**Implementation:**
1. On first use, generate `crypto.randomUUID()` and store with `LocalStorage.setItem("openclaw_session_id", id)`.
2. On subsequent uses, read from `LocalStorage.getItem("openclaw_session_id")`.
3. Pass as `user: sessionKey` in every request body.
4. On "Clear Conversation": delete the stored key so a new UUID is generated next time.

This means:
- Each Raycast "clear" creates a fresh session on the gateway.
- Between Raycast restarts, the same session continues.
- The in-memory `messages` array is the local display history; the gateway holds the real conversation state.

**Note:** The in-memory `messages` array (local display history) and the gateway's session state can diverge if Raycast is closed mid-conversation. This is acceptable -- the gateway will have full context from all prior messages via the session key, even if Raycast's display only shows the current session's messages.

---

## 7. Implementation Steps (Ordered)

1. `mkdir -p ~/Projects/raycast-openclaw/src ~/Projects/raycast-openclaw/assets`
2. Copy `icon.png` from `raycast-commands/assets/` (or place any 512x512 PNG).
3. Write `package.json` (manifest + preferences + exact dep versions from raycast-commands).
4. Write `tsconfig.json` (copy exactly from raycast-commands).
5. Write `src/types.ts`.
6. Write `src/session.ts`.
7. Write `src/sse.ts`.
8. Write `src/useChat.ts`.
9. Write `src/chat.tsx`.
10. Run `cd ~/Projects/raycast-openclaw && npm install` to generate `node_modules` + lockfile.
11. Run `ray develop` to load the extension into Raycast and test live.
12. Test: send a message, verify streaming output, close Raycast and reopen (session should persist), clear conversation (new session key).
13. Run `ray build` to verify production build passes.

---

## 8. Optional Enhancements (Post-MVP)

- **Auto-scroll**: set `selectedItemId` to the last message's `id` so Raycast keeps focus on the newest message during streaming.
- **Throttled updates**: batch streaming deltas every 50ms with `setTimeout` to reduce re-render frequency on fast streams.
- **System prompt preference**: add a `systemPrompt` preference so users can customize Aiden's persona from Raycast.
- **Multiple agent profiles**: allow switching `agentId` from within the UI (dropdown action).
- **Export conversation**: action to copy full conversation as markdown.
- **Keyboard shortcut**: assign a global Raycast hotkey in the extension manifest (`"hotkey"` field on the command).
