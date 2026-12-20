import { HELP, parseArgs } from '../src/simulator/config';
import { runBenchmark } from '../src/simulator/runner';

try {
  if (process.argv.slice(2).includes('--help')) process.stdout.write(HELP);
  else await runBenchmark(parseArgs(process.argv.slice(2)));
} catch (error) {
  if (!(error instanceof Error)) throw error;
  process.stderr.write(`${error.message}\n`);
  process.exitCode = 1;
}
