# Build Instructions

Read PLAN.md first — it has the full architecture and all file contents.

## Your Task
Implement the complete Raycast extension described in PLAN.md. All the code is already specified there — your job is to assemble it into working files.

## Steps
1. Read PLAN.md thoroughly
2. Create all files in ~/Projects/raycast-openclaw/:
   - package.json
   - tsconfig.json
   - assets/icon.png (copy from ~/Projects/raycast-commands/assets/icon.png if it exists, otherwise create a placeholder)
   - src/types.ts
   - src/session.ts
   - src/sse.ts
   - src/useChat.ts
   - src/chat.tsx
3. Run: npm install
4. Run: npm run build (fix any TypeScript errors until it passes)
5. Commit everything with git

## Team Strategy
Feel free to parallelize: spawn subagents for different files simultaneously. For example:
- One agent writes src/types.ts + src/session.ts + src/sse.ts
- Another writes src/useChat.ts + src/chat.tsx
- Main agent handles package.json + tsconfig.json + npm install + build + fixing errors

## Done
When build passes and everything is committed, run:
openclaw system event --text "Done: raycast-openclaw extension built and committed" --mode now
