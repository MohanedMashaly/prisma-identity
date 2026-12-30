import type { Command } from "commander";
import type { ProjectContext } from "../credentials/project-context.js";

export interface CliCommand {
  readonly requiresProject?: boolean;
  register(program: Command, context: ProjectContext): Command;
}

export function notImplemented(command: string): never {
  throw new Error(`The '${command}' command is defined but not implemented yet.`);
}
