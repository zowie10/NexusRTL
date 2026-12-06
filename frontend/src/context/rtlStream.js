export async function consumeRTLStream(response, onChunk) {
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  const line = text => {
    if (!text.startsWith('data:')) return;
    let chunk;
    try { chunk = JSON.parse(text.slice(5).trim()); } catch { return; }
    onChunk(chunk);
  };
  try {
    while (true) {
      const { done, value } = await reader.read();
      buffer += done ? decoder.decode() : decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() || '';
      for (const text of lines) line(text);
      if (done) { if (buffer.trim()) line(buffer); break; }
    }
  } finally { reader.releaseLock(); }
}
