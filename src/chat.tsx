import { Action, ActionPanel, Color, Icon, List, useNavigation } from "@raycast/api";
import { randomUUID } from "crypto";
import { useEffect, useRef, useState } from "react";
import { useChat } from "./useChat";
import { useSessions } from "./useSessions";
import { Exchange, SessionMeta } from "./types";

function exchangeIcon(ex: Exchange) {
  if (ex.streaming) return { source: Icon.CircleProgress, tintColor: Color.Green };
  if (ex.error) return { source: Icon.ExclamationMark, tintColor: Color.Red };
  return { source: Icon.SpeechBubble, tintColor: Color.Green };
}

function exchangeMarkdown(ex: Exchange): string {
  let md = `**You:** ${ex.question}\n\n---\n\n`;
  if (ex.error) {
    md += `⚠️ **Error:** ${ex.error}`;
  } else if (ex.response) {
    md += ex.response;
  } else {
    md += "_Thinking..._";
  }
  return md;
}

function relativeDate(ts: number): string {
  const now = new Date();
  const date = new Date(ts);
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const dateDay = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const diffDays = Math.round((today.getTime() - dateDay.getTime()) / (1000 * 60 * 60 * 24));
  if (diffDays === 0) return "Today";
  if (diffDays === 1) return "Yesterday";
  if (diffDays < 7) return date.toLocaleDateString("en-US", { weekday: "long" });
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

interface ChatViewProps {
  session: SessionMeta;
  onNameUpdate: (name: string) => void;
  onNewSession?: () => void;
}

function ChatView({ session, onNameUpdate, onNewSession }: ChatViewProps) {
  const { exchanges, isLoading, isStreaming, sendMessage, clearConversation } = useChat(
    session.id,
    onNameUpdate,
  );
  const [input, setInput] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const selected = exchanges.find((ex) => ex.id === selectedId) || exchanges[0];

  async function handleSend() {
    const text = input.trim();
    if (!text || isStreaming) return;
    const id = randomUUID();
    setInput("");
    setSelectedId(id);
    await sendMessage(text, id);
  }

  const newSessionAction = onNewSession ? (
    <Action
      title="New Conversation"
      icon={Icon.Plus}
      shortcut={{ modifiers: ["cmd"], key: "n" }}
      onAction={onNewSession}
    />
  ) : null;

  if (exchanges.length === 0) {
    return (
      <List
        navigationTitle={session.name}
        isLoading={isLoading}
        searchText={input}
        onSearchTextChange={setInput}
        searchBarPlaceholder="Type a message..."
        filtering={false}
      >
        <List.EmptyView
          icon={Icon.SpeechBubble}
          title="Chat with Aiden"
          description="Type a message and press Enter to start"
          actions={
            <ActionPanel>
              <Action title="Send Message" icon={Icon.Message} onAction={handleSend} />
              {newSessionAction}
            </ActionPanel>
          }
        />
      </List>
    );
  }

  return (
    <List
      navigationTitle={session.name}
      isLoading={isLoading || isStreaming}
      searchText={input}
      onSearchTextChange={setInput}
      searchBarPlaceholder="Type a message..."
      filtering={false}
      isShowingDetail
      selectedItemId={selectedId || undefined}
      onSelectionChange={setSelectedId}
    >
      {exchanges.map((ex) => (
        <List.Item
          key={ex.id}
          id={ex.id}
          title={ex.question}
          icon={exchangeIcon(ex)}
          detail={
            <List.Item.Detail
              markdown={ex.id === selected?.id ? exchangeMarkdown(selected) : exchangeMarkdown(ex)}
            />
          }
          actions={
            <ActionPanel>
              <Action title="Send Message" icon={Icon.Message} onAction={handleSend} />
              <Action.CopyToClipboard
                title="Copy Response"
                content={ex.response}
                shortcut={{ modifiers: ["cmd"], key: "c" }}
              />
              {newSessionAction}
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
      ))}
    </List>
  );
}

export default function SessionListCommand() {
  const { sessions, isLoading, createSession, updateSession, deleteSession } = useSessions();
  const { push } = useNavigation();
  const hasAutoOpened = useRef(false);

  // Use refs so closures passed into push() always call the latest version
  const openSessionRef = useRef<(meta: SessionMeta) => void>(() => undefined);
  const handleNewSessionRef = useRef<() => void>(() => undefined);

  function openSession(meta: SessionMeta) {
    push(
      <ChatView
        session={meta}
        onNameUpdate={(name) => updateSession({ ...meta, name })}
        onNewSession={() => handleNewSessionRef.current()}
      />,
    );
  }

  function handleNewSession() {
    const meta = createSession();
    openSessionRef.current(meta);
  }

  openSessionRef.current = openSession;
  handleNewSessionRef.current = handleNewSession;

  // Auto-open the most recent session (or create one) so the chat is the first screen
  useEffect(() => {
    if (isLoading || hasAutoOpened.current) return;
    hasAutoOpened.current = true;
    if (sessions.length > 0) {
      openSessionRef.current(sessions[0]);
    } else {
      handleNewSessionRef.current();
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLoading, sessions]);

  return (
    <List isLoading={isLoading}>
      <List.EmptyView
        icon={Icon.SpeechBubble}
        title="No conversations yet"
        actions={
          <ActionPanel>
            <Action title="New Conversation" icon={Icon.Plus} onAction={handleNewSession} />
          </ActionPanel>
        }
      />
      {sessions.map((session) => (
        <List.Item
          key={session.id}
          title={session.name}
          subtitle={relativeDate(session.createdAt)}
          actions={
            <ActionPanel>
              <Action title="Open" icon={Icon.ChevronRight} onAction={() => openSession(session)} />
              <Action title="New Conversation" icon={Icon.Plus} onAction={handleNewSession} />
              <Action
                title="Delete"
                icon={Icon.Trash}
                style={Action.Style.Destructive}
                shortcut={{ modifiers: ["cmd", "shift"], key: "delete" }}
                onAction={() => deleteSession(session.id)}
              />
            </ActionPanel>
          }
        />
      ))}
    </List>
  );
}
