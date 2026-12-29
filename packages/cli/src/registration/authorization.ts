import * as oauth from "openid-client";
import { createLoopback } from "./loopback.js";

export async function createAuthorization(base: URL) {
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
  return {
    headers: {
      "x-pkce-challenge": challenge, "x-redirect-uri": callback.redirectUri, "x-oauth-state": state
    },
    async complete(response: unknown) {
      const registration = response as { status?: string; verificationUrl?: string } | undefined;
      if (registration?.status === "development_mock" && registration.verificationUrl) {
        const verification = new URL(registration.verificationUrl);
        if (verification.origin !== base.origin || verification.pathname !== "/v1/projects/verify") {
          throw new Error("Invalid development verification URL.");
        }
        const result = await fetch(verification, { redirect: "manual", signal: AbortSignal.timeout(15000) });
        const location = result.headers.get("location");
        if (result.status !== 302 || !location) throw new Error("Development verification failed.");
        const redirect = new URL(location);
        const expected = new URL(callback.redirectUri);
        if (redirect.origin !== expected.origin || redirect.pathname !== expected.pathname ||
            redirect.searchParams.get("state") !== state) throw new Error("Invalid development callback.");
        const delivered = await fetch(redirect, { redirect: "error", signal: AbortSignal.timeout(15000) });
        if (!delivered.ok) throw new Error("Development callback failed.");
      } else if (registration?.status === "verification_sent") {
      } else {
        throw new Error("Unexpected authorization response.");
      }
      const callbackUrl = await callback.waitForCallback();
      return oauth.authorizationCodeGrant(config, callbackUrl, { pkceCodeVerifier: verifier, expectedState: state });
    },
    close: callback.close
  };
}
