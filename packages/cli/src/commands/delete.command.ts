import type { Command } from "commander";
import { notImplemented, type CliCommand } from "./command.js";

export class DeleteCommand implements CliCommand {
  register(program: Command): void {
    program
      .command("delete")
      .description("Remove Prisma Identity configuration and generated auth schema from this app")
      .option("--dry-run", "show changes without modifying files")
      .option("--yes", "skip the confirmation prompt")
      .action(() => notImplemented("delete"));
  }
}
