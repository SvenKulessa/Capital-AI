// Only a disposable cache probe. No credentials or connection details in output.
import { infrastructure } from '../server/infrastructure.mjs';
try {
  await infrastructure.start();
  const state = infrastructure.status();
  console.log(JSON.stringify({ valkey: state.valkey, scope: state.status }));
  if (state.status !== 'cache_only') process.exitCode = 1;
} finally {
  await infrastructure.close();
}
