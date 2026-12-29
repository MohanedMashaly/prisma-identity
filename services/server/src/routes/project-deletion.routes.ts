import type { FastifyInstance } from "fastify";
import { z } from "zod";
import type { ProjectDeletionService } from "../services/project-deletion.service.js";
import { RegistrationError } from "../services/registration.service.js";

const paramsSchema = z.object({ projectId: z.uuid() });
const bodySchema = z.object({}).strict();

function bearer(value: string | undefined): string {
  const match = value?.match(/^Bearer ([^\s]+)$/i);
  if (!match) throw new RegistrationError(401, "A valid project credential is required.");
  return match[1];
}

export function projectDeletionRoutes(app: FastifyInstance, service: ProjectDeletionService): void {
  app.post("/v1/projects/:projectId/deletion/check", async (request, reply) => {
    reply.header("cache-control", "no-store");
    const params = paramsSchema.safeParse(request.params);
    const body = bodySchema.safeParse(request.body);
    if (!params.success || !body.success) return reply.code(400).send({ error: { message: "Invalid deletion details." } });
    const project = await service.authorize(params.data.projectId, bearer(request.headers.authorization));
    return { projectId: params.data.projectId, projectName: project.name };
  });

  app.post("/v1/projects/:projectId/deletion", async (request, reply) => {
    reply.header("cache-control", "no-store");
    const params = paramsSchema.safeParse(request.params);
    const body = bodySchema.safeParse(request.body);
    if (!params.success || !body.success) {
      return reply.code(400).send({ error: { message: "Invalid deletion details." } });
    }
    await service.delete(params.data.projectId, bearer(request.headers.authorization));
    return { deleted: true, projectId: params.data.projectId };
  });
}
