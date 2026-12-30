import type { Command } from "commander";
import { z } from "zod";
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
      .action(async (options: { email: string; projectName: string }) => {
        const result = initSchema.safeParse(options);
        if (!result.success) {
          throw new Error(result.error.issues.map((issue) => issue.message).join("\n"));
        }
        await registerProject(result.data);
      });
  }
}
