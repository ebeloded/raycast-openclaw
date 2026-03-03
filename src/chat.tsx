import { Action, ActionPanel, Color, Icon, List } from "@raycast/api";
import { randomUUID } from "crypto";
import { useState } from "react";
import { useChat } from "./useChat";
import { Exchange } from "./types";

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

export default function ChatCommand() {
  const { exchanges, isLoading, isStreaming, sendMessage, clearConversation } = useChat();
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

  if (exchanges.length === 0) {
    return (
      <List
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
            </ActionPanel>
          }
        />
      </List>
    );
  }

  return (
    <List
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
