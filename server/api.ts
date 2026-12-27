import http from 'node:http';
import { DEFAULT_PROVIDERS } from '../shared/providers';
import type { LiveStepRequest, ProviderProfile } from '../shared/types';
import { executeLiveStep, testProviderConnection } from './llmClient';
import { ProviderError } from './providerClient';

const MAX_BODY_BYTES = 2 * 1024 * 1024;

class RequestError extends Error {
  constructor(
    message: string,
    readonly status = 400
  ) {
    super(message);
  }
}

function sendJson(res: http.ServerResponse, status: number, body: unknown) {
  res.writeHead(status, {
    'Content-Type': 'application/json',
    'Cache-Control': 'no-store',
  });
  res.end(JSON.stringify(body));
}

function isLocalRequest(req: http.IncomingMessage) {
  // The Vite proxy preserves the browser's Host header.
  const { host, origin } = req.headers;
  if (!host || !/^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/.test(host)) return false;
  return !origin || origin === 'http://' + host || origin === 'https://' + host;
}

async function readBody(req: http.IncomingMessage): Promise<unknown> {
  const type = req.headers['content-type']?.split(';')[0].trim().toLowerCase();
  if (type !== 'application/json') throw new RequestError('Expected application/json.', 415);
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY_BYTES) throw new RequestError('Request exceeds 2 MiB.', 413);
    chunks.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw new RequestError('Invalid JSON.');
  }
}

function isProvider(value: unknown): value is ProviderProfile {
  if (!value || typeof value !== 'object') return false;
  const p = value as Partial<ProviderProfile>;
  return (
    DEFAULT_PROVIDERS.some((profile) => profile.id === p.id) &&
    typeof p.baseUrl === 'string' &&
    typeof p.apiKey === 'string' &&
    typeof p.defaultModel === 'string' &&
    typeof p.label === 'string' &&
    typeof p.supportsJsonMode === 'boolean' &&
    typeof p.supportsReasoningEffort === 'boolean' &&
    Array.isArray(p.availableModels) &&
    p.availableModels.every((m) => typeof m === 'string')
  );
}

export function createApiServer() {
  return http.createServer(async (req, res) => {
    try {
      if (!isLocalRequest(req))
        throw new RequestError('Expected a local, same-origin request.', 403);
      if (req.method === 'GET' && req.url === '/api/health') {
        return sendJson(res, 200, { ok: true });
      }
      if (req.method !== 'POST' || (req.url !== '/api/llm/test' && req.url !== '/api/llm/step')) {
        throw new RequestError('Unknown route.', 404);
      }

      const payload = (await readBody(req)) as Partial<LiveStepRequest> | null;
      if (!isProvider(payload?.provider)) throw new RequestError('Invalid provider profile.');
      if (req.url === '/api/llm/test') {
        return sendJson(res, 200, await testProviderConnection(payload.provider));
      }

      const node = payload.nodeData;
      if (
        !node ||
        !['principal', 'broker', 'operator'].includes(node.kind) ||
        payload.provider.id === 'mock' ||
        node.modelConfig?.providerId !== payload.provider.id ||
        !Array.isArray(payload.downstreamNames) ||
        !Array.isArray(node.trace) ||
        typeof payload.canAskClarification !== 'boolean' ||
        !Number.isInteger(payload.tick)
      ) {
        throw new RequestError('Invalid live step.');
      }
      const result = await executeLiveStep(payload as LiveStepRequest);
      sendJson(res, 200, result);
    } catch (error) {
      if (error instanceof RequestError || error instanceof ProviderError) {
        return sendJson(res, error.status, { ok: false, error: error.message });
      }
      sendJson(res, 500, { ok: false, error: 'Unable to process the provider request.' });
    }
  });
}
