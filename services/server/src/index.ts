import Fastify from "fastify";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { Database } from "./database/database.js";
import { RegistrationRepository } from "./repositories/registration.repository.js";
import { projectRoutes } from "./routes/project.routes.js";
import { projectDeletionRoutes } from "./routes/project-deletion.routes.js";
import { ProjectDeletionService } from "./services/project-deletion.service.js";
import { EmailService } from "./services/email.service.js";
import { RegistrationError, RegistrationService } from "./services/registration.service.js";

const envPath = fileURLToPath(new URL("../../../.env", import.meta.url));
if (existsSync(envPath)) process.loadEnvFile(envPath);

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is required.`);
  return value;
}
const publicUrl = new URL(required("IDENTITY_PUBLIC_URL"));
if (publicUrl.protocol !== "https:" &&
    !(publicUrl.protocol === "http:" && ["localhost", "127.0.0.1"].includes(publicUrl.hostname))) {
  throw new Error("IDENTITY_PUBLIC_URL must use HTTPS outside local development.");
}
const mockEmail = process.env.IDENTITY_DEV_MOCK_EMAIL === "true";
if (mockEmail && (process.env.NODE_ENV === "production" || publicUrl.protocol !== "http:" ||
    !["localhost", "127.0.0.1"].includes(publicUrl.hostname))) {
  throw new Error("Mock email requires a local HTTP URL and a non-production environment.");
}
const pepper = required("PROJECT_KEY_PEPPER");
if (Buffer.byteLength(pepper) < 32) throw new Error("PROJECT_KEY_PEPPER must be at least 32 bytes.");
const emailService = new EmailService(mockEmail ? "" : required("EMAIL_PROVIDER_API_KEY"));
const db = new Database(required("DATABASE_URL"));
const repository = new RegistrationRepository(db);
const service = new RegistrationService(repository, emailService, publicUrl.origin, pepper, mockEmail);
const deletion = new ProjectDeletionService(repository, pepper);
const app = Fastify({ logger: true, disableRequestLogging: true });
app.addContentTypeParser("application/x-www-form-urlencoded", { parseAs: "string" }, (_request, body, done) => {
  const params = new URLSearchParams(body as string);
  const values: Record<string, string> = Object.create(null);
  for (const [key, value] of params) {
    if (Object.hasOwn(values, key)) return done(new Error("Duplicate form parameter."));
    values[key] = value;
  }
  done(null, values);
});
app.get("/health", async () => ({ status: "ok" }));
app.get("/.well-known/jwks.json", async () => ({ keys: [] }));
projectRoutes(app, service);
projectDeletionRoutes(app, deletion);
app.setErrorHandler((error, _request, reply) => {
  if (error instanceof RegistrationError) {
    return reply.code(error.status).send({ error: { code: "registration_error", message: error.message } });
  }
  app.log.error({ errorName: error instanceof Error ? error.name : "UnknownError" }, "Request failed");
  return reply.code(500).send({ error: { code: "internal_error", message: "Internal server error." } });
});
app.setNotFoundHandler(async (_request, reply) =>
  reply.code(404).send({ error: { code: "not_found", message: "Route not found" } })
);
app.addHook("onClose", async () => db.close());
await app.listen({ port: Number(process.env.PORT ?? 4000), host: mockEmail ? "127.0.0.1" : "0.0.0.0" });
