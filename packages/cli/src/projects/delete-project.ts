import type { ProjectConfig } from "../credentials/project-context.js";
import { removeProjectConfig } from "../credentials/project-credentials.js";
import { identityUrl, postIdentity } from "../identity-request.js";

function deletionEndpoint(project: ProjectConfig): URL {
  return new URL(`/v1/projects/${project.projectId}/deletion`, identityUrl(project.url));
}

function projectHeaders(project: ProjectConfig): Record<string, string> {
  return { authorization: `Bearer ${project.projectKey}` };
}

export async function checkProjectDeletion(project: ProjectConfig): Promise<string> {
  const endpoint = deletionEndpoint(project);
  endpoint.pathname += "/check";
  const preview = await postIdentity(endpoint, {}, projectHeaders(project)) as { projectName?: string };
  if (!preview?.projectName) throw new Error("Invalid deletion response.");
  return preview.projectName;
}

export async function deleteProject(project: ProjectConfig): Promise<void> {
  const result = await postIdentity(deletionEndpoint(project), {}, projectHeaders(project)) as {
    deleted?: boolean; projectId?: string;
  };
  if (result.deleted !== true || result.projectId !== project.projectId) {
    throw new Error("Identity did not confirm project deletion.");
  }
  try { await removeProjectConfig(project); }
  catch {
    throw new Error("Project deleted remotely. Remove its keychain entry manually if needed.");
  }
}
