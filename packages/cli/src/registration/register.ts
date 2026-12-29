import * as oauth from "openid-client";
import { access, writeFile } from "node:fs/promises";
import { createLoopback } from "./loopback.js";
import { IDENTITY_CONFIG_FILE } from "../constants/files.js";


async function post(url: string, body: unknown, headers: Record<string, string> = {}): Promise<unknown> {
  let response: Response;
  try {
    response = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json", ...headers },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(15000)
    });
  } catch (error) {
    throw new Error("Could not reach Prisma Identity. Check PRISMA_IDENTITY_URL and the server.", { cause: error });
  }
  const payload = await response.json().catch(() => undefined) as
    { error?: { message?: string } } | undefined;
  if (!response.ok) throw new Error(payload?.error?.message ?? `Registration failed (HTTP ${response.status}).`);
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
  if (base.protocol === "http:") oauth.allowInsecureRequests(config);
  const callback = await createLoopback(state);
  try {
    const registration = await post(new URL("/v1/projects/register", base).toString(), {
      ...input
    }, {
      "x-pkce-challenge": challenge,
      "x-redirect-uri": callback.redirectUri,
      "x-oauth-state": state
    }) as { status?: string; verificationUrl?: string };
    if (registration.status === "development_mock" && registration.verificationUrl) {
      const verification = new URL(registration.verificationUrl);
      if (verification.origin !== base.origin || verification.pathname !== "/v1/projects/verify") {
        throw new Error("Invalid development verification URL.");
      }
      const response = await fetch(verification, { redirect: "manual", signal: AbortSignal.timeout(15000) });
      const location = response.headers.get("location");
      if (response.status !== 302 || !location) throw new Error("Development verification failed.");
      const redirect = new URL(location);
      const expected = new URL(callback.redirectUri);
      if (redirect.origin !== expected.origin || redirect.pathname !== expected.pathname ||
          redirect.searchParams.get("state") !== state) {
        throw new Error("Invalid development callback.");
      }
      const callbackResponse = await fetch(redirect, { redirect: "error", signal: AbortSignal.timeout(15000) });
      if (!callbackResponse.ok) throw new Error("Development callback failed.");
      console.log("Development verification link opened.");
    } else {
      console.log("Check your email and open the verification link on this machine.");
    }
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
