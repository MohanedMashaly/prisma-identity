import type { Command } from "commander";
import { notImplemented, type CliCommand } from "./command.js";

export class SignoutCommand implements CliCommand {
  register(program: Command): Command {
    return program
      .command("signout")
      .description("Clear the CLI user's Prisma Identity account session")
      .action(() => notImplemented("signout"));
  }
}
