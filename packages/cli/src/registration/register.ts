import { identityUrl, postIdentity } from "../identity-request.js";
import { createAuthorization } from "./authorization.js";
import { checkKeychain, saveProjectConfig } from "../credentials/project-credentials.js";

export async function registerProject(input: { email: string; projectName: string }): Promise<void> {
  await checkKeychain();
  const base = identityUrl(process.env.PRISMA_IDENTITY_URL ?? "http://localhost:4000");
  const authorization = await createAuthorization(base);
  try {
    const response = await postIdentity(new URL("/v1/projects/register", base), input, authorization.headers);
    const result = await authorization.complete(response);
    const projectId = result.project_id;
    const projectKey = result.access_token;
    if (typeof projectId !== "string" || !projectKey) throw new Error("Invalid registration response.");
    await saveProjectConfig({ projectId, url: base.origin, projectName: input.projectName, email: input.email }, projectKey);
    console.log("Project registered. The project key is stored in the OS keychain.");
  } finally { authorization.close(); }
}
