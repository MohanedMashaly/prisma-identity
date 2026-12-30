import { access, readFile, readdir, realpath, stat } from "node:fs/promises";
import { dirname, extname, join, resolve } from "node:path";
import { authSchema } from "./auth-models.js";
import { checkSchemaConflicts, inspectSchema } from "./schema-inspector.js";

async function schemaPathFor(input?: string): Promise<string> {
  if (input) return realpath(resolve(input));
  for (const candidate of ["prisma/schema.prisma", "schema.prisma"]) {
    const path = resolve(candidate);
    try { await access(path); } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") continue;
      throw error;
    }
    return realpath(path);
  }
  throw new Error("Prisma schema not found. Supply --schema <path>.");
}

async function checkSingleFile(path: string): Promise<void> {
  const info = await stat(path);
  if (!info.isFile() || extname(path) !== ".prisma") {
    throw new Error("Provide a single .prisma schema file. Multi-file schemas are not supported yet.");
  }
  async function hasOtherSchema(directory: string): Promise<boolean> {
    for (const entry of await readdir(directory, { withFileTypes: true })) {
      const entryPath = join(directory, entry.name);
      if (entry.isFile() && extname(entryPath) === ".prisma" && entryPath !== path) return true;
      if (entry.isDirectory() && !["node_modules", ".git", "migrations"].includes(entry.name) &&
          await hasOtherSchema(entryPath)) return true;
    }
    return false;
  }
  if (await hasOtherSchema(dirname(path))) {
    throw new Error("Other .prisma files were found alongside this schema. Multi-file schemas are not supported yet.");
  }
}

export async function validateAuthSchema(schemaPath?: string): Promise<{ path: string; warnings: string[] }> {
  const path = await schemaPathFor(schemaPath);
  await checkSingleFile(path);
  const original = await readFile(path, "utf8");
  const warnings = await checkSchemaConflicts(original);
  const proposed = original.replace(/\s*$/, "") + "\n\n" + authSchema;
  await inspectSchema(proposed);
  return { path, warnings };
}
