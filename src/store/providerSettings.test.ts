import { afterEach, expect, it, vi } from 'vitest';
import { DEFAULT_PROVIDERS, providerBaseUrl } from '@shared/providers';
import { loadStoredProviders, saveStoredProviders } from './providerSettings';

afterEach(() => {
  vi.unstubAllGlobals();
});

it('persists model preferences without saving session keys or reusing legacy keys', () => {
  const localStorage = { getItem: vi.fn(), setItem: vi.fn() };
  vi.stubGlobal('window', { localStorage });
  const provider = {
    ...DEFAULT_PROVIDERS.find((p) => p.id === 'custom')!,
    apiKey: 'session-value',
    defaultModel: 'my-model',
  };
  saveStoredProviders([provider]);
  const [, stored] = localStorage.setItem.mock.calls[0];
  expect(stored).not.toContain('session-value');
  expect(stored).not.toContain('apiKey');
  localStorage.getItem.mockReturnValue(JSON.stringify([provider]));
  expect(loadStoredProviders().find((p) => p.id === 'custom')).toMatchObject({
    apiKey: '',
    defaultModel: 'my-model',
  });
});

it('limits plain HTTP to local inference and excludes credentials from base URLs', () => {
  expect(providerBaseUrl('http://127.0.0.1:1234/v1/')).toBe('http://127.0.0.1:1234/v1');
  expect(providerBaseUrl('http://example.org')).toBeNull();
  expect(providerBaseUrl('https://user:pass@example.org/v1')).toBeNull();
  expect(providerBaseUrl('https://example.org/v1?key=value')).toBeNull();
});
