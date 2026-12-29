#!/usr/bin/env node
import { createCli } from "./cli.js";

createCli().parseAsync(process.argv).catch((error: unknown) => {
  process.exitCode = 1;
});
