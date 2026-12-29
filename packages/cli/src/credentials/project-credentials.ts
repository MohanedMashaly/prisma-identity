import { z } from "zod";
import { identityUrl } from "../identity-request.js";

const SERVICE = "prisma-identity";
const ACCOUNT_PREFIX = "v1:";
const metadataSchema = z.object({
  projectId: z.uuid(), url: z.string().min(1),
  projectName: z.string().min(1), email: z.email()
});

export type ProjectMetadata = z.infer<typeof metadataSchema>;
export type ProjectConfig = ProjectMetadata & { projectKey: string; account: string };

async function keychain() {
  try { return (await import("keytar")).default; }
  catch (error) { throw new Error("The OS keychain is unavailable. Check the keytar installation.", { cause: error }); }
}

async function keychainOperation<T>(operation: () => Promise<T>): Promise<T> {
  try { return await operation(); }
  catch (error) { throw new Error("Could not access the OS keychain. Unlock it and try again.", { cause: error }); }
}

function account(config: ProjectMetadata): string {
  return ACCOUNT_PREFIX + Buffer.from(JSON.stringify(config)).toString("base64url");
}

export async function checkKeychain(): Promise<void> {
  const store = await keychain();
  await keychainOperation(() => store.getPassword(SERVICE, "availability"));
}

export async function saveProjectConfig(config: ProjectMetadata, projectKey: string): Promise<void> {
  const store = await keychain();
  const name = account(metadataSchema.parse(config));
  const existing = await keychainOperation(() => store.getPassword(SERVICE, name));
  if (existing) throw new Error("A credential already exists for this project in the keychain.");
  try { await keychainOperation(() => store.setPassword(SERVICE, name, projectKey)); }
  catch (error) {
    throw new Error(`Project ${config.projectId} was created, but its key could not be saved.`, { cause: error });
  }
}

export async function loadProjectConfig(projectName: string, email?: string): Promise<ProjectConfig> {
  const store = await keychain();
  const credentials = await keychainOperation(() => store.findCredentials(SERVICE));
  const configuredUrl = process.env.PRISMA_IDENTITY_URL
    ? identityUrl(process.env.PRISMA_IDENTITY_URL).origin : undefined;
  const matches: ProjectConfig[] = [];
  let legacy = false;
  for (const credential of credentials) {
    if (!credential.account.startsWith(ACCOUNT_PREFIX)) { legacy = true; continue; }
    try {
      const parsed = metadataSchema.safeParse(JSON.parse(
        Buffer.from(credential.account.slice(ACCOUNT_PREFIX.length), "base64url").toString("utf8")
      ));
      if (!parsed.success) continue;
      const metadata = parsed.data;
      const url = identityUrl(metadata.url).origin;
      if (metadata.projectName === projectName &&
          (!email || metadata.email.toLowerCase() === email.toLowerCase()) &&
          (!configuredUrl || url === configuredUrl)) {
        matches.push({ ...metadata, url, projectKey: credential.password, account: credential.account });
      }
    } catch { /* Ignore unrelated or malformed keychain entries. */ }
  }
  if (!matches.length) {
    throw new Error(legacy
      ? "No matching project. Older keychain entries lack project names and need migration."
      : "No saved project matches this name and identity URL. Run init first.");
  }
  if (matches.length > 1) {
    throw new Error("Multiple projects match. Specify --email or set PRISMA_IDENTITY_URL to disambiguate.");
  }
  return matches[0];
}

export async function removeProjectConfig(config: ProjectConfig): Promise<void> {
  const store = await keychain();
  await keychainOperation(() => store.deletePassword(SERVICE, config.account));
}
