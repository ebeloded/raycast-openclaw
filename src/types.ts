export interface Exchange {
  id: string;
  question: string;
  response: string;
  streaming: boolean;
  error?: string;
}

export interface Preferences {
  gatewayUrl: string;
  authToken: string;
  agentId: string;
}

export interface SessionMeta {
  id: string;
  name: string;
  createdAt: number;
}
