import { runCli } from './cli';
import { cliArguments } from './cli/args';
import { startGui } from './gui';

const args = cliArguments(process.argv);
if (args) {
  runCli(args);
} else {
  startGui();
}
