import * as oauth from "openid-client";
import { access, writeFile } from "node:fs/promises";
import { createLoopback } from "./loopback.js";
import { IDENTITY_CONFIG_FILE } from "../constants/files.js";


async function post(url: string, body: unknown, headers: Record<string, string> = {}): Promise<unknown> {
  const response = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(15000)
  });
  const payload = await response.json().catch(() => undefined) as
    { error?: { message?: string } } | undefined;
  if (!response.ok) throw new Error(payload?.error?.message ?? `Registration failed (${response.status}).`);
  return payload;
}

export async function registerProject(input: { email: string; projectName: string }): Promise<void> {
  try {
    await access(IDENTITY_CONFIG_FILE);
    throw new Error(`${IDENTITY_CONFIG_FILE} already exists. Remove or move it before registering another project.`);
  } catch (error) {
    if (!(error instanceof Error && "code" in error && error.code === "ENOENT")) throw error;
  }
  const base = new URL(process.env.PRISMA_IDENTITY_URL ?? "http://localhost:4000");
  if (base.username || base.password || (base.protocol !== "https:" &&
      !(base.protocol === "http:" && ["localhost", "127.0.0.1"].includes(base.hostname)))) {
    throw new Error("PRISMA_IDENTITY_URL must use HTTPS outside local development.");
  }
  const verifier = oauth.randomPKCECodeVerifier();
  const state = oauth.randomState();
  const challenge = await oauth.calculatePKCECodeChallenge(verifier);
  const config = new oauth.Configuration({
    issuer: base.origin,
    authorization_endpoint: new URL("/v1/projects/verify", base).toString(),
    token_endpoint: new URL("/v1/projects/exchange", base).toString(),
    code_challenge_methods_supported: ["S256"]
  }, "prisma-identity-cli", undefined, oauth.None());
  const callback = await createLoopback(state);
  try {
    await post(new URL("/v1/projects/register", base).toString(), {
      ...input
    }, {
      "x-pkce-challenge": challenge,
      "x-redirect-uri": callback.redirectUri,
      "x-oauth-state": state
    });
    const callbackUrl = await callback.waitForCallback();
    const result = await oauth.authorizationCodeGrant(config, callbackUrl, {
      pkceCodeVerifier: verifier, expectedState: state
    });
    const projectId = result.project_id;
    const projectKey = result.access_token;
    if (typeof projectId !== "string" || !projectKey) throw new Error("Invalid registration response.");
    try {
      await writeFile(IDENTITY_CONFIG_FILE, JSON.stringify({
        projectId, projectKey, url: base.origin
      }, null, 2) + "\n", { flag: "wx", mode: 0o600 });
    } catch {
      throw new Error("Project created but credentials could not be saved. Revoke the credential and register again.");
    }
  } finally {
    callback.close();
  }
}
