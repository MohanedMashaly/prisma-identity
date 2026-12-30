import type { FastifyInstance } from "fastify";
import { z } from "zod";
import OAuth2Server from "@node-oauth/oauth2-server";
import type { RegistrationService } from "../services/registration.service.js";

const token = z.string().regex(/^[A-Za-z0-9_-]{43}$/);
const loopback = z.string().refine((value) => {
  try {
    const url = new URL(value);
    return url.protocol === "http:" && url.hostname === "127.0.0.1" &&
      Number(url.port) > 0 && url.pathname === "/callback" &&
      !url.username && !url.password && !url.search && !url.hash;
  } catch { return false; }
}, "Redirect URI must be a local loopback callback.");

const registrationBody = z.object({
  email: z.email().max(254),
  projectName: z.string().min(1).max(63).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
}).strict();

export const pkceHeaders = z.object({
  codeChallenge: token,
  redirectUri: loopback,
  state: token
});

export function projectRoutes(app: FastifyInstance, service: RegistrationService): void {
  app.post("/v1/projects/register", async (request, reply) => {
    const result = registrationBody.safeParse(request.body);
    if (!result.success) return reply.code(400).send({ error: { code: "invalid_input", message: "Invalid registration details." } });
    const pkce = pkceHeaders.safeParse({
      codeChallenge: request.headers["x-pkce-challenge"],
      redirectUri: request.headers["x-redirect-uri"],
      state: request.headers["x-oauth-state"]
    });
    if (!pkce.success) return reply.code(400).send({ error: { code: "invalid_pkce", message: "Invalid PKCE headers." } });
    const verificationUrl = await service.start({ ...result.data, ...pkce.data });
    reply.header("cache-control", "no-store");
    return reply.code(202).send(verificationUrl
      ? { status: "development_mock", verificationUrl }
      : { status: "verification_sent" });
  });

  app.get("/v1/projects/verify", async (request, reply) => {
    reply.header("cache-control", "no-store").header("referrer-policy", "no-referrer");
    const result = z.object({ token }).safeParse(request.query);
    if (!result.success) return reply.code(400).send({ error: { code: "invalid_token", message: "Invalid verification link." } });
    return reply.redirect(await service.verify(result.data.token));
  });

  app.post("/v1/projects/exchange", async (request, reply) => {
    reply.header("cache-control", "no-store").header("pragma", "no-cache");
    if (!request.headers["content-type"]?.toLowerCase().startsWith("application/x-www-form-urlencoded")) {
      return reply.code(415).send({ error: "invalid_request" });
    }
    if (!request.body || typeof request.body !== "object" || Array.isArray(request.body)) {
      return reply.code(400).send({ error: "invalid_request" });
    }
    try {
      const result = await service.exchange(request.body as Record<string, unknown>);
      return {
        access_token: result.accessToken, token_type: "Bearer", project_id: result.projectId
      };
    } catch (error) {
      if (error instanceof OAuth2Server.OAuthError && error.code >= 400 && error.code < 500) {
        return reply.code(error.code).send({ error: error.name });
      }
      throw error;
    }
  });
}
