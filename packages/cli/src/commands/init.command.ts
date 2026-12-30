import type { Command } from "commander";
import { z } from "zod";
import { validateAuthSchema } from "../schema/schema-generator.js";
import { registerProject } from "../registration/register.js";
import type { CliCommand } from "./command.js";

const initSchema = z.object({
  email: z.email({ error: "Enter a valid email address." }).max(254),
  projectName: z.string().min(1).max(63).regex(
    /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
    "Project name must contain lowercase letters or digits, with optional single hyphens between groups."
  )
});

export class InitCommand implements CliCommand {
  register(program: Command): Command {
    return program
      .command("init")
      .description("Register this app with Prisma Identity and set up local auth configuration")
      .requiredOption("--email <email>", "project owner email")
      .requiredOption("--name, --project-name <name>", "project name")
      .option("--schema <path>", "path to a single Prisma schema file")
      .action(async (options: { email: string; projectName: string; schema?: string }) => {
        const result = initSchema.safeParse(options);
        if (!result.success) {
          throw new Error(result.error.issues.map((issue) => issue.message).join("\n"));
        }
        await registerProject(result.data);
        try {
          const {warnings } = await validateAuthSchema(options.schema);
          for (const warning of warnings) console.warn(warning);
        } catch (error) {
          throw new Error(`Project registration succeeded, but schema validation failed. Run prisma-identity generate after resolving the issue. ${error instanceof Error ? error.message : String(error)}`, { cause: error });
        }
      });
  }
}
