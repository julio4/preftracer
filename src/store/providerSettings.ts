import { DEFAULT_PROVIDERS, providerBaseUrl } from '@shared/providers';
import type { ProviderProfile } from '@shared/types';

const STORAGE_KEY = 'preftracer_providers_v1';

export function loadStoredProviders(): ProviderProfile[] {
  const defaults = structuredClone(DEFAULT_PROVIDERS);
  if (typeof window === 'undefined') return defaults;
  try {
    const saved: unknown = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? '[]');
    if (!Array.isArray(saved)) return defaults;
    for (const profile of defaults) {
      const item = saved.find((p) => p?.id === profile.id);
      if (!item || profile.id === 'mock') continue;
      // Older versions saved the entire profile, including the key. Never reuse it.
      if (typeof item.baseUrl === 'string') {
        profile.baseUrl = providerBaseUrl(item.baseUrl) ?? profile.baseUrl;
      }
      if (typeof item.defaultModel === 'string') profile.defaultModel = item.defaultModel;
      if (
        Array.isArray(item.availableModels) &&
        item.availableModels.every((m: unknown) => typeof m === 'string')
      ) {
        profile.availableModels = item.availableModels;
      }
    }
  } catch {
    // Invalid settings or disabled storage should not prevent offline use.
  }
  return defaults;
}

export function saveStoredProviders(providers: ProviderProfile[]) {
  if (typeof window === 'undefined') return;
  const settings = providers.map(({ id, baseUrl, defaultModel, availableModels }) => ({
    id,
    baseUrl: providerBaseUrl(baseUrl),
    defaultModel,
    availableModels,
  }));
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // The in-memory settings remain usable when browser storage is unavailable.
  }
}
