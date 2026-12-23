import { Command } from "commander";
import { DeleteCommand } from "./commands/delete.command.js";
import { DestroyCommand } from "./commands/destroy.command.js";
import { InitCommand } from "./commands/init.command.js";
import { SignoutCommand } from "./commands/signout.command.js";

export function createCli(): Command {
  const program = new Command();
  program
    .name("prisma-identity")
    .description("Configure Prisma Identity for a Prisma app")
    .version("0.1.0")
    .showHelpAfterError();

  [new InitCommand(), new DeleteCommand(), new SignoutCommand(), new DestroyCommand()]
    .forEach((command) => command.register(program));

  return program;
}
