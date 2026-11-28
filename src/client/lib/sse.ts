import { ClientApiError, errorFromResponse } from './errors';

/**
 * POST isteğiyle sunucu olay akışı (SSE) okur. EventSource yalnızca GET desteklediği için
 * akış `fetch` gövdesinden satır satır çözülür. `error` olayı ClientApiError olarak fırlatılır.
 */
export async function postEvents<E extends { type: string }>(
  url: string,
  body: unknown,
  opts: { signal?: AbortSignal; onEvent: (e: E) => void },
): Promise<void> {
  const isForm = body instanceof FormData;
  const res = await fetch(url, {
    method: 'POST',
    body: isForm ? body : JSON.stringify(body),
    headers: isForm ? { Accept: 'text/event-stream' } : { 'Content-Type': 'application/json', Accept: 'text/event-stream' },
    signal: opts.signal,
  });
  if (!res.ok) throw await errorFromResponse(res);
  if (!res.body) return;

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buf = '';
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buf += decoder.decode(value, { stream: true });
      let nl: number;
      while ((nl = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, nl).trim();
        buf = buf.slice(nl + 1);
        if (!line.startsWith('data:')) continue;
        let event: E;
        try {
          event = JSON.parse(line.slice(5).trim()) as E;
        } catch {
          continue;
        }
        if (event.type === 'error') {
          const e = event as unknown as { code: string; message: string; requiredTermsVersion?: number };
          throw new ClientApiError(500, e.code, e.message, e.requiredTermsVersion);
        }
        opts.onEvent(event);
      }
    }
  } finally {
    reader.releaseLock();
  }
}
