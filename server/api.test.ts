import { once } from 'node:events';
import type { AddressInfo } from 'node:net';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { DEFAULT_PROVIDERS } from '../shared/providers';
import { createOperatorData, createTaskData } from '../shared/presets';
import type { LiveStepRequest } from '../shared/types';
import { createApiServer } from './api';

const server = createApiServer();
const localFetch = globalThis.fetch;
let base: string;

beforeAll(async () => {
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  base = 'http://127.0.0.1:' + (server.address() as AddressInfo).port;
});

afterAll(() => server.close());
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

function post(body: string, headers: Record<string, string> = {}, route = 'test') {
  return localFetch(base + '/api/llm/' + route, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: base, ...headers },
    body,
  });
}

describe('Local provider proxy', () => {
  it('handles the local simulator without a provider request', async () => {
    const upstream = vi.fn();
    vi.stubGlobal('fetch', upstream);
    const res = await post(JSON.stringify({ provider: DEFAULT_PROVIDERS[0] }));
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ ok: true });
    expect(upstream).not.toHaveBeenCalled();
  });

  it('rejects cross-origin, malformed, oversized and incomplete requests', async () => {
    const upstream = vi.fn();
    vi.stubGlobal('fetch', upstream);
    const foreign = await post('{}', { Origin: 'https://example.org' });
    expect(foreign.status).toBe(403);
    expect(foreign.headers.has('access-control-allow-origin')).toBe(false);
    expect((await post('{}', { 'Content-Type': 'text/plain' })).status).toBe(415);
    expect((await post('bad json')).status).toBe(400);
    expect((await post('x'.repeat(2 * 1024 * 1024 + 1))).status).toBe(413);
    expect((await post('{}')).status).toBe(400);
    expect(
      (await post(JSON.stringify({ provider: DEFAULT_PROVIDERS[0] }), {}, 'step')).status
    ).toBe(400);
    expect(upstream).not.toHaveBeenCalled();
  });

  it.each(['openai', 'anthropic'])(
    'scopes the %s environment key to its default endpoint',
    async (id) => {
      const provider = DEFAULT_PROVIDERS.find((p) => p.id === id)!;
      vi.stubEnv(id.toUpperCase() + '_API_KEY', 'test-credential');
      const upstream = vi.fn().mockResolvedValue(Response.json({ data: [{ id: 'test-model' }] }));
      vi.stubGlobal('fetch', upstream);
      const edited = { ...provider, baseUrl: 'https://models.example.org/v1' };
      const rejected = await post(JSON.stringify({ provider: edited }));
      expect(rejected.status).toBe(400);
      expect(upstream).not.toHaveBeenCalled();

      const res = await post(JSON.stringify({ provider }));
      expect(await res.json()).toMatchObject({ ok: true, models: ['test-model'] });
      const auth =
        id === 'openai'
          ? { Authorization: 'Bearer test-credential' }
          : { 'x-api-key': 'test-credential' };
      expect(upstream).toHaveBeenCalledWith(
        provider.baseUrl + '/models',
        expect.objectContaining({
          headers: expect.objectContaining(auth),
          redirect: 'error',
        })
      );
    }
  );

  it.each(['openai', 'anthropic', 'lmstudio', 'custom'])(
    'parses an operator decision using the %s request format',
    async (id) => {
      const provider = { ...DEFAULT_PROVIDERS.find((p) => p.id === id)!, apiKey: 'session-value' };
      const nodeData = createOperatorData();
      nodeData.modelConfig.providerId = provider.id;
      nodeData.modelConfig.model = provider.defaultModel;
      const step: LiveStepRequest = {
        nodeId: 'o1',
        nodeData,
        provider,
        incomingPacket: null,
        taskData: createTaskData('hotel_m1'),
        tick: 2,
        downstreamNames: [],
        canAskClarification: false,
      };
      const text = JSON.stringify({ chosen_option_id: 'H1', outgoing_message: 'Select H1.' });
      const output =
        id === 'anthropic'
          ? { content: [{ type: 'text', text }] }
          : { choices: [{ message: { content: text } }] };
      const upstream = vi.fn().mockResolvedValue(Response.json(output));
      vi.stubGlobal('fetch', upstream);
      const res = await post(JSON.stringify(step), {}, 'step');
      expect(res.status).toBe(200);
      expect(await res.json()).toMatchObject({
        action: 'decision',
        chosenOptionId: 'H1',
        outgoingMessage: 'Select H1.',
      });
      const [url, options] = upstream.mock.calls[0];
      expect(url).toBe(provider.baseUrl + (id === 'anthropic' ? '/messages' : '/chat/completions'));
      expect(options.method).toBe('POST');
      expect(options.body).not.toContain('session-value');
      expect(JSON.parse(options.body).model).toBe(provider.defaultModel);
    }
  );

  it('keeps upstream errors out of the response and recorded trace', async () => {
    const provider = {
      ...DEFAULT_PROVIDERS.find((p) => p.id === 'custom')!,
      apiKey: 'session-value',
    };
    const upstream = vi
      .fn()
      .mockResolvedValue(new Response('private prompt and session-value', { status: 401 }));
    vi.stubGlobal('fetch', upstream);
    const res = await post(JSON.stringify({ provider }));
    expect(res.status).toBe(502);
    expect(await res.json()).toEqual({ ok: false, error: 'Provider returned HTTP 401.' });
  });
});
