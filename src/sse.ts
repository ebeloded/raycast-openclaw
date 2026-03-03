/**
 * Async generator that reads an SSE stream from a fetch Response body
 * and yields text delta strings from chat.completions chunks.
 */
export async function* streamDeltas(
  body: ReadableStream<Uint8Array>,
): AsyncGenerator<string> {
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
