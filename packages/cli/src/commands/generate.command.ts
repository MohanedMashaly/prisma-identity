import type { Command } from "commander";
import { validateAuthSchema } from "../schema/schema-generator.js";
import type { CliCommand } from "./command.js";

export class GenerateCommand implements CliCommand {
  register(program: Command): Command {
    return program
      .command("generate")
      .description("Validate the proposed Prisma Identity auth schema without writing files")
      .option("--schema <path>", "path to a single Prisma schema file")
      .action(async (options: { schema?: string }) => {
        const { path, warnings } = await validateAuthSchema(options.schema);
        for (const warning of warnings) console.warn(warning);
        console.log(`Proposed auth schema validated for ${path}. No files were modified.`);
      });
  }
}
