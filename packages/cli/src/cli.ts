import { Command } from "commander";
import type { CliCommand } from "./commands/command.js";
import { DeleteCommand } from "./commands/delete.command.js";
import { DestroyCommand } from "./commands/destroy.command.js";
import { GenerateCommand } from "./commands/generate.command.js";
import { InitCommand } from "./commands/init.command.js";
import { SignoutCommand } from "./commands/signout.command.js";
import { ProjectContext } from "./credentials/project-context.js";

export function createCli(): Command {
  const program = new Command();
  const context = new ProjectContext();
  const projectCommands = new Set<Command>();
  program
    .name("prisma-identity")
    .description("Configure Prisma Identity for a Prisma app")
    .version("0.1.0")
    .showHelpAfterError();

  const commands: CliCommand[] = [new InitCommand(), new GenerateCommand(), new DeleteCommand(), new SignoutCommand(), new DestroyCommand()];
  for (const command of commands) {
    const registered = command.register(program, context);
    if (command.requiresProject) projectCommands.add(registered);
  }
  program.hook("preAction", async (_program, actionCommand) => {
    if (projectCommands.has(actionCommand)) {
      const options = actionCommand.opts<{ projectName: string; email?: string }>();
      await context.load(options.projectName, options.email);
    }
  });
  return program;
}
