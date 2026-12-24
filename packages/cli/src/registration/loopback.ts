import { createServer } from "node:http";

export async function createLoopback(expectedState: string) {
  let received: URL | undefined;
  let resolveCallback: ((url: URL) => void) | undefined;
  let origin = "http://127.0.0.1";
  const server = createServer((request, response) => {
    let url: URL;
    try { url = new URL(request.url ?? "/", origin); }
    catch { response.writeHead(400).end("Invalid callback."); return; }
    if (request.method !== "GET" || url.origin !== origin || url.pathname !== "/callback" ||
        url.searchParams.get("state") !== expectedState || !url.searchParams.get("code")) {
      response.writeHead(400).end("Invalid callback.");
      return;
    }
    received = url;
    response.writeHead(200, { "content-type": "text/plain", "cache-control": "no-store" })
      .end("Email verified. You can return to the CLI.");
    resolveCallback?.(url);
  });
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      server.off("error", reject);
      resolve();
    });
  });
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("Could not start local callback.");
  origin = `http://127.0.0.1:${address.port}`;
  return {
    redirectUri: `${origin}/callback`,
    waitForCallback(): Promise<URL> {
      if (received) return Promise.resolve(received);
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error("Verification timed out. Run init again.")), 30 * 60 * 1000);
        resolveCallback = (url) => { clearTimeout(timer); resolve(url); };
      });
    },
    close(): void { server.close(); }
  };
}
