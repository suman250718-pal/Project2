/**
 * Safely executes pure JavaScript snippets in an isolated browser Web Worker
 * with network APIs shadowed and a strict timeout, returning captured console output.
 */
export async function executeJsInBrowserSandbox(
  code: string,
  timeoutMs = 750
): Promise<{ output: string[]; error?: string }> {
  if (typeof window === 'undefined' || typeof Worker === 'undefined') {
    return { output: [] };
  }

  const workerSource = `
    self.fetch = undefined;
    self.XMLHttpRequest = undefined;
    self.WebSocket = undefined;
    self.importScripts = undefined;
    const __logs = [];
    const console = {
      log: (...args) => __logs.push(args.map((a) => {
        try { return typeof a === 'object' ? JSON.stringify(a) : String(a); }
        catch { return String(a); }
      }).join(' ')),
      warn: (...args) => __logs.push(args.map(String).join(' ')),
      error: (...args) => __logs.push('Error: ' + args.map(String).join(' ')),
    };
    self.onmessage = (e) => {
      try {
        const fn = new Function('console', e.data);
        const ret = fn(console);
        if (ret !== undefined && __logs.length === 0) {
          __logs.push(typeof ret === 'object' ? JSON.stringify(ret) : String(ret));
        }
        self.postMessage({ ok: true, output: __logs });
      } catch (err) {
        self.postMessage({ ok: false, output: __logs, error: err && err.message ? err.message : String(err) });
      }
    };
  `;

  const blob = new Blob([workerSource], { type: 'application/javascript' });
  const url = URL.createObjectURL(blob);

  return new Promise((resolve) => {
    const worker = new Worker(url);
    const timer = setTimeout(() => {
      worker.terminate();
      URL.revokeObjectURL(url);
      resolve({ output: [], error: 'Execution timed out (750ms limit).' });
    }, timeoutMs);

    worker.onmessage = (e: MessageEvent<{ ok: boolean; output: string[]; error?: string }>) => {
      clearTimeout(timer);
      worker.terminate();
      URL.revokeObjectURL(url);
      resolve({
        output: e.data.output || [],
        error: e.data.ok ? undefined : e.data.error,
      });
    };

    worker.onerror = (err) => {
      clearTimeout(timer);
      worker.terminate();
      URL.revokeObjectURL(url);
      resolve({ output: [], error: err.message || 'Runtime error' });
    };

    worker.postMessage(code);
  });
}
