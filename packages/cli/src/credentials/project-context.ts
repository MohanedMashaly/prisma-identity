import { loadProjectConfig, type ProjectConfig } from "./project-credentials.js";

export type { ProjectConfig } from "./project-credentials.js";

export class ProjectContext {
  private project?: ProjectConfig;

  async load(projectName: string, email?: string): Promise<void> {
    this.project = await loadProjectConfig(projectName, email);
  }

  requireProject(): ProjectConfig {
    if (!this.project) throw new Error("Project credentials have not been loaded.");
    return this.project;
  }
}
