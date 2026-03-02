#!/bin/bash
claude --dangerously-skip-permissions -p "$(cat ~/Projects/raycast-openclaw/PROMPT.md)" && openclaw system event --text "Done: Raycast OpenClaw plan written" --mode now
