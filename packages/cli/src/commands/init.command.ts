import type { Command } from "commander";
import { notImplemented, type CliCommand } from "./command.js";

export class InitCommand implements CliCommand {
  register(program: Command): void {
    program
      .command("init")
      .description("Register this app with Prisma Identity and set up local auth configuration")
      .option("--name <name>", "project name")
      .option("--email <email>", "project owner email")
      .action(() => notImplemented("init"));
  }
}
