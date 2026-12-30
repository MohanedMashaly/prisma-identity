import type { Command } from "commander";
import { notImplemented, type CliCommand } from "./command.js";

export class DestroyCommand implements CliCommand {
  register(program: Command): Command {
    return program
      .command("destroy <project-id>")
      .description("Permanently delete a Prisma Identity project and revoke its credentials")
      .option("--yes", "confirm remote project deletion")
      .action(() => notImplemented("destroy"));
  }
}
