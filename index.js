// Root entry point for hosts that run /index.js.
// The bot itself lives in src/index.js and only auto-starts when that file is
// the process entry point, so here we start it explicitly.
import { main } from './src/index.js';

main().catch((error) => {
  console.error('startup failed:', error);
  process.exit(1);
});
