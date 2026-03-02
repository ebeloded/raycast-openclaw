/// <reference types="@raycast/api">

/* 🚧 🚧 🚧
 * This file is auto-generated from the extension's manifest.
 * Do not modify manually. Instead, update the `package.json` file.
 * 🚧 🚧 🚧 */

/* eslint-disable @typescript-eslint/ban-types */

type ExtensionPreferences = {
  /** Gateway URL - OpenClaw gateway base URL */
  "gatewayUrl": string,
  /** Auth Token - Bearer token for the OpenClaw gateway (OPENCLAW_GATEWAY_TOKEN) */
  "authToken": string,
  /** Agent ID - Target agent ID sent as x-openclaw-agent-id header */
  "agentId": string
}

/** Preferences accessible in all the extension's commands */
declare type Preferences = ExtensionPreferences

declare namespace Preferences {
  /** Preferences accessible in the `chat` command */
  export type Chat = ExtensionPreferences & {}
}

declare namespace Arguments {
  /** Arguments passed to the `chat` command */
  export type Chat = {}
}

