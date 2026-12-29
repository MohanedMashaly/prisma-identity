import { createHmac, timingSafeEqual } from "node:crypto";
import type { RegistrationRepository } from "../repositories/registration.repository.js";
import { RegistrationError } from "./registration.service.js";

export class ProjectDeletionService {
  constructor(
    private readonly repository: RegistrationRepository,
    private readonly keyPepper: string
  ) {}

  async authorize(projectId: string, key: string) {
    const [prefix, secret, extra] = key.split(".");
    if (prefix !== `pi_${projectId}` || !secret || extra !== undefined || secret.length < 32 || secret.length > 128) {
      throw new RegistrationError(401, "A valid project credential is required.");
    }
    const credential = await this.repository.findProjectCredential(projectId, prefix);
    const actual = createHmac("sha256", this.keyPepper).update(key).digest();
    if (!credential || credential.key_verifier.length !== actual.length ||
        !timingSafeEqual(credential.key_verifier, actual)) {
      throw new RegistrationError(401, "A valid project credential is required.");
    }
    return credential;
  }

  async delete(projectId: string, key: string): Promise<void> {
    const credential = await this.authorize(projectId, key);
    if (!await this.repository.deleteProject(projectId, credential.credential_id)) {
      throw new RegistrationError(409, "Project is no longer available for deletion.");
    }
  }
}
