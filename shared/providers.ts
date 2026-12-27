import type { ProviderProfile } from './types';

// Keep credentials out of saved URLs. Local inference servers commonly use HTTP.
export function providerBaseUrl(value: string): string | null {
  if (!URL.canParse(value)) return null;
  const url = new URL(value);
  if (url.username || url.password || url.search || url.hash) return null;
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  if (url.protocol !== 'https:' && !(local && url.protocol === 'http:')) return null;
  return url.href.replace(/\/+$/, '');
}

export const DEFAULT_PROVIDERS: ProviderProfile[] = [
  {
    id: 'mock',
    label: 'Deterministic Mock Engine',
    baseUrl: 'local://mock',
    apiKey: '',
    defaultModel: 'preftracer-sim-v1',
    availableModels: ['preftracer-sim-v1'],
    supportsReasoningEffort: true,
    supportsJsonMode: true,
  },
  {
    id: 'openai',
    label: 'OpenAI',
    baseUrl: 'https://api.openai.com/v1',
    apiKey: '',
    defaultModel: 'gpt-4.1-mini',
    availableModels: ['gpt-4.1-mini', 'gpt-4.1', 'o4-mini', 'gpt-5-mini'],
    supportsReasoningEffort: true,
    supportsJsonMode: true,
  },
  {
    id: 'lmstudio',
    label: 'LM Studio (Local)',
    baseUrl: 'http://127.0.0.1:1234/v1',
    apiKey: '',
    defaultModel: 'qwen/qwen3.8-27b',
    availableModels: ['qwen/qwen3.8-27b', 'qwen2.5-14b-instruct', 'llama-3.3-70b'],
    supportsReasoningEffort: true,
    supportsJsonMode: false,
  },
  {
    id: 'anthropic',
    label: 'Anthropic',
    baseUrl: 'https://api.anthropic.com/v1',
    apiKey: '',
    defaultModel: 'claude-sonnet-4-20250514',
    availableModels: ['claude-sonnet-4-20250514', 'claude-3-5-haiku-latest'],
    supportsReasoningEffort: false,
    supportsJsonMode: false,
  },
  {
    id: 'custom',
    label: 'Custom OpenAI-Compatible',
    baseUrl: 'http://127.0.0.1:8000/v1',
    apiKey: '',
    defaultModel: 'default-model',
    availableModels: ['default-model'],
    supportsReasoningEffort: false,
    supportsJsonMode: false,
  },
];
