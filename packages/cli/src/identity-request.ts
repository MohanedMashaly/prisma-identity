export function identityUrl(value: string): URL {
  const url = new URL(value);
  if (url.username || url.password || (url.protocol !== "https:" &&
      !(url.protocol === "http:" && ["localhost", "127.0.0.1"].includes(url.hostname)))) {
    throw new Error("The Identity URL must use HTTPS outside local development.");
  }
  return new URL(url.origin);
}

export async function postIdentity(url: URL, body: unknown, headers: Record<string, string> = {}): Promise<unknown> {
  let response: Response;
  try {
    response = await fetch(url, {
      method: "POST", headers: { "content-type": "application/json", ...headers },
      body: JSON.stringify(body), redirect: "error", signal: AbortSignal.timeout(15000)
    });
  } catch (error) {
    throw new Error("Could not reach Prisma Identity. Check the server URL and connection.", { cause: error });
  }
  const payload = await response.json().catch(() => undefined) as { error?: { message?: string } } | undefined;
  if (!response.ok) throw new Error(payload?.error?.message ?? `Identity request failed (HTTP ${response.status}).`);
  return payload;
}
