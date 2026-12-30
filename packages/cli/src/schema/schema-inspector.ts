import prismaInternals from "@prisma/internals";
import { authRelatedNames, generatedNames } from "./auth-models.js";

export async function inspectSchema(schema: string): Promise<Awaited<ReturnType<typeof prismaInternals.getDMMF>>> {
  try {
    return await prismaInternals.getDMMF({ datamodel: schema });
  } catch (error) {
    throw new Error(`Prisma schema validation failed: ${error instanceof Error ? error.message : String(error)}`, { cause: error });
  }
}

export async function checkSchemaConflicts(schema: string): Promise<string[]> {
  const { datamodel } = await inspectSchema(schema);
  const reserved = new Set(generatedNames.map((name) => name.toLowerCase()));
  const conflicts = new Set<string>();
  for (const definition of [...datamodel.models, ...datamodel.enums, ...datamodel.types]) {
    if (reserved.has(definition.name.toLowerCase())) conflicts.add(definition.name);
    if (definition.dbName && reserved.has(definition.dbName.toLowerCase())) {
      conflicts.add(`${definition.name} (maps to ${definition.dbName})`);
    }
  }
  if (conflicts.size) {
    throw new Error(`Cannot generate auth schema. Conflicting names: ${[...conflicts].sort().join(", ")}. Resolve them manually first.`);
  }
  const related = new Set(authRelatedNames.map((name) => name.toLowerCase()));
  return datamodel.models
    .filter((model) => related.has(model.name.toLowerCase()))
    .map((model) => `Existing ${model.name} may belong to an authentication system. Review before using Prisma Identity.`)
    .sort();
}
