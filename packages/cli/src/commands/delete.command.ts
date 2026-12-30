import type { Command } from "commander";
import { createInterface } from "node:readline/promises";
import { stdin, stdout } from "node:process";
import type { ProjectContext } from "../credentials/project-context.js";
import { checkProjectDeletion, deleteProject } from "../projects/delete-project.js";
import type { CliCommand } from "./command.js";

async function ask(question: string): Promise<string> {
  const reader = createInterface({ input: stdin, output: stdout });
  try { return (await reader.question(question)).trim(); }
  finally { reader.close(); }
}

export class DeleteCommand implements CliCommand {
  readonly requiresProject = true;

  register(program: Command, context: ProjectContext): Command {
    return program
      .command("delete")
      .description("Delete this Identity project and its credentials")
      .requiredOption("--project-name <name>", "project name")
      .option("--email <email>", "project owner email when names are ambiguous")
      .option("--dry-run", "check access and show the project without deleting it")
      .option("--yes", "skip the confirmation prompt")
      .action(async (options: { dryRun?: boolean; yes?: boolean }) => {
        const project = context.requireProject();
        if (options.dryRun) {
          const name = await checkProjectDeletion(project);
          console.log(`Project ${name} is ready for deletion.`);
          return;
        }
        if (!options.yes) {
          if (!stdin.isTTY) throw new Error("Use --yes to confirm deletion in noninteractive mode.");
          if ((await ask("Permanently delete this project? [y/N] ")).toLowerCase() !== "y") return;
        }
        await deleteProject(project);
      });
  }
}
