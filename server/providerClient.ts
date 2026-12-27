import { DEFAULT_PROVIDERS, providerBaseUrl } from '../shared/providers';
import type { ProviderProfile } from '../shared/types';

export class ProviderError extends Error {
  constructor(
    message: string,
    readonly status: number
  ) {
    super(message);
  }
}

function providerKey(provider: ProviderProfile, baseUrl: string) {
  const sessionKey = provider.apiKey.trim();
  if (sessionKey || (provider.id !== 'openai' && provider.id !== 'anthropic')) return sessionKey;

  // A client-supplied endpoint must never receive the proxy's environment credentials.
  const official = DEFAULT_PROVIDERS.find((p) => p.id === provider.id);
  if (baseUrl !== official?.baseUrl) {
    throw new ProviderError('A custom endpoint requires its own session key.', 400);
  }
  const name = provider.id === 'openai' ? 'OPENAI_API_KEY' : 'ANTHROPIC_API_KEY';
  const key = process.env[name]?.trim();
  if (!key) throw new ProviderError(`Enter an API key in Settings or set ${name}.`, 400);
  return key;
}

export async function requestProvider(
  provider: ProviderProfile,
  endpoint: 'messages' | 'chat/completions' | 'models',
  body?: Record<string, unknown>
): Promise<Response> {
  const baseUrl = providerBaseUrl(provider.baseUrl);
  if (!baseUrl) {
    throw new ProviderError(
      'Use an HTTPS or local HTTP base URL without credentials, query, or fragment.',
      400
    );
  }
  const key = providerKey(provider, baseUrl);
  const headers: Record<string, string> = {};
  if (provider.id === 'anthropic') {
    headers['x-api-key'] = key;
    headers['anthropic-version'] = '2023-06-01';
  } else if (key) {
    headers.Authorization = `Bearer ${key}`;
  }
  if (body) headers['Content-Type'] = 'application/json';

  let response: Response;
  const signal = AbortSignal.timeout(endpoint === 'models' ? 15_000 : 120_000);
  try {
    response = await fetch(`${baseUrl}/${endpoint}`, {
      method: body ? 'POST' : 'GET',
      headers,
      body: body && JSON.stringify(body),
      redirect: 'error',
      signal,
    });
  } catch {
    if (signal.aborted) throw new ProviderError('The provider timed out.', 504);
    throw new ProviderError(
      'Could not reach the provider. Check the base URL and connection.',
      502
    );
  }
  if (!response.ok) {
    // Upstream errors can echo prompts and credentials. Expose only the status.
    await response.body?.cancel();
    throw new ProviderError(`Provider returned HTTP ${response.status}.`, 502);
  }
  return response;
}
