Read the brief below and create ~/Projects/raycast-openclaw/PLAN.md with a detailed development plan.

# Raycast Extension: OpenClaw Chat

## Goal
Create a Raycast extension that lets the user communicate with their OpenClaw AI assistant (Aiden).

## Communication Protocol
OpenClaw Gateway exposes an OpenAI-compatible HTTP endpoint:
- POST http://localhost:18789/v1/chat/completions
- Auth: Authorization: Bearer TOKEN (from gateway config, env: OPENCLAW_GATEWAY_TOKEN)
- Headers: x-openclaw-agent-id: main (targets the main agent)
- Body: standard OpenAI chat completions format
- Supports streaming (SSE) with stream: true
- For persistent sessions: pass user: "sessionKey" to maintain conversation continuity

## Reference Extension to Borrow From
Look at ~/Projects/raycast-commands/ for the exact project structure and dependency versions to use.
It has: TypeScript + @raycast/api, ray build/dev scripts, preference-based config, package.json.

## What We Want to Build
A proper chat UI in Raycast:
- Text input to send messages
- Conversation history display
- Streaming responses (real-time token display)
- Preferences: gateway URL (default: http://localhost:18789), auth token, agent ID (default: main)
- Ability to clear conversation

## Project Location
~/Projects/raycast-openclaw/

## Your Task
Write a detailed development plan to PLAN.md covering:
1. Architecture overview
2. File/folder structure
3. Key implementation steps with code snippets
4. Gotchas with Raycast API for chat-style UIs (Detail component, List with markdown)
5. How to handle streaming SSE in Raycast (fetch + ReadableStream)
6. How to handle persistent sessions (stable user/sessionKey)
7. Suggested implementation order

Be thorough and specific. Include actual API shapes and Raycast component choices.
