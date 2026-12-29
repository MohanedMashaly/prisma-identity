import { createHash, createHmac, randomBytes, randomUUID } from "node:crypto";
import OAuth2Server from "@node-oauth/oauth2-server";
import type { RegistrationRepository } from "../repositories/registration.repository.js";
import type { EmailService } from "./email.service.js";

export const CLI_CLIENT_ID = "prisma-identity-cli";
const hash = (value: string) => createHash("sha256").update(value).digest();

export class RegistrationError extends Error {
  constructor(readonly status: number, message: string) { super(message); }
}

export class RegistrationService {
  private readonly oauth: OAuth2Server;

  constructor(
    private readonly registrations: RegistrationRepository,
    private readonly mail: EmailService,
    private readonly publicUrl: string,
    keyPepper: string,
    private readonly mockEmail = false
  ) {
    const client = { id: CLI_CLIENT_ID, grants: ["authorization_code"], redirectUris: ["http://127.0.0.1/callback"] };
    this.oauth = new OAuth2Server({
      requirePKCE: true,
      model: {
        getClient: async (id: string, secret?: string) => id === CLI_CLIENT_ID && !secret ? client : false,
        validateRedirectUri: async (uri: string) => {
          try {
            const url = new URL(uri);
            return url.protocol === "http:" && url.hostname === "127.0.0.1" && Number(url.port) > 0 &&
              url.pathname === "/callback" && !url.username && !url.password && !url.search && !url.hash;
          } catch { return false; }
        },
        saveAuthorizationCode: async (code: Omit<OAuth2Server.AuthorizationCode, "client" | "user">, oauthClient: OAuth2Server.Client, user: OAuth2Server.User) => {
          if (code.codeChallengeMethod !== "S256" ||
              !await registrations.saveCode(user.id, hash(code.authorizationCode), code.expiresAt)) {
            throw new Error("Could not save authorization code.");
          }
          return { ...code, client: oauthClient, user } as OAuth2Server.AuthorizationCode;
        },
        getAuthorizationCode: async (code: string) => {
          const row = await registrations.findCode(hash(code));
          if (!row || !row.code_expires_at) return false;
          return {
            authorizationCode: code, expiresAt: row.code_expires_at, redirectUri: row.redirect_uri,
            codeChallenge: row.code_challenge, codeChallengeMethod: "S256", client,
            user: { id: row.id }
          };
        },
        revokeAuthorizationCode: async (code: OAuth2Server.AuthorizationCode) => registrations.revokeCode(hash(code.authorizationCode)),
        getAccessToken: async () => false,
        saveToken: async (token: Omit<OAuth2Server.Token, "client" | "user">, oauthClient: OAuth2Server.Client, user: OAuth2Server.User) => {
          const projectId = randomUUID();
          const prefix = `pi_${projectId}`;
          const projectKey = `${prefix}.${token.accessToken}`;
          const verifier = createHmac("sha256", keyPepper).update(projectKey).digest();
          await registrations.createProject(user.id, projectId, prefix, verifier);
          return { ...token, accessToken: projectKey, client: oauthClient, user, projectId };
        }
      }
    });
  }

  async start(input: {
    email: string; projectName: string; codeChallenge: string; redirectUri: string; state: string;
  }): Promise<string | undefined> {
    const token = randomBytes(32).toString("base64url");
    const tokenHash = hash(token);
    const created = await this.registrations.create({
      email: input.email, projectName: input.projectName, tokenHash,
      challenge: input.codeChallenge, redirectUri: input.redirectUri, state: input.state
    });
    if (!created) throw new RegistrationError(429, "Too many registration attempts. Try again later.");
    const link = new URL("/v1/projects/verify", this.publicUrl);
    link.searchParams.set("token", token);
    if (this.mockEmail) return link.toString();
    try {
      await this.mail.sendVerification(input.email, link.toString());
    } catch {
      await this.registrations.removeUnsent(tokenHash);
      throw new RegistrationError(502, "Could not send the verification email. Try again.");
    }
  }

  async verify(token: string): Promise<string> {
    const registration = await this.registrations.findVerification(hash(token));
    if (!registration) throw new RegistrationError(400, "Verification link is invalid or expired.");
    const request = new OAuth2Server.Request({
      method: "GET", headers: {}, query: {
        client_id: CLI_CLIENT_ID, response_type: "code", redirect_uri: registration.redirect_uri,
        state: registration.oauth_state, code_challenge: registration.code_challenge, code_challenge_method: "S256"
      }
    });
    const response = new OAuth2Server.Response();
    await this.oauth.authorize(request, response, {
      requirePKCE: true,
      authenticateHandler: { handle: async () => ({ id: registration.id }) }
    });
    const location = response.get("location");
    if (!location) throw new Error("Missing authorization redirect.");
    return location;
  }

  async exchange(body: Record<string, unknown>): Promise<OAuth2Server.Token> {
    const request = new OAuth2Server.Request({ method: "POST", headers: { "content-type": "application/x-www-form-urlencoded", "content-length": "1" }, query: {}, body });
    return this.oauth.token(request, new OAuth2Server.Response(), {
      requirePKCE: true
    });
  }
}
