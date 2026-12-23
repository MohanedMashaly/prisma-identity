import type { Command } from "commander";

export interface CliCommand {
  register(program: Command): void;
}

export function notImplemented(command: string): never {
  throw new Error(`The '${command}' command is defined but not implemented yet.`);
}
