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
