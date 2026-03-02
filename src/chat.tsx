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
