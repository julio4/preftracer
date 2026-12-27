import { existsSync } from 'node:fs';
import { createApiServer } from './api';

if (existsSync('.env')) process.loadEnvFile();
const port = Number(process.env.PREFTRACER_API_PORT || 8787);
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error('PREFTRACER_API_PORT must be a port number from 1 to 65535.');
}

createApiServer().listen(port, '127.0.0.1', () => {
  console.log(`[PrefTracer API] Listening on http://127.0.0.1:${port}`);
});
