import { useState } from 'react';
import { CheckCircle2, KeyRound, Loader2, Plug, X, XCircle } from 'lucide-react';
import type { ProviderId, ProviderProfile } from '@shared/types';
import { useLabStore } from '@/store/useLabStore';

export function GlobalSettingsModal() {
  const settingsOpen = useLabStore((s) => s.settingsOpen);
  const setSettingsOpen = useLabStore((s) => s.setSettingsOpen);
  const providers = useLabStore((s) => s.providers);
  const updateProvider = useLabStore((s) => s.updateProvider);

  const [testingId, setTestingId] = useState<ProviderId | null>(null);
  const [testResults, setTestResults] = useState<
    Record<string, { ok: boolean; message: string; latencyMs: number }>
  >({});

  if (!settingsOpen) return null;

  const handleTest = async (provider: ProviderProfile) => {
    setTestingId(provider.id);
    try {
      const res = await fetch('/api/llm/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ provider }),
      });
      const json = (await res.json()) as {
        ok: boolean;
        message?: string;
        error?: string;
        models?: string[];
        latencyMs?: number;
      };
      setTestResults((prev) => ({
        ...prev,
        [provider.id]: {
          ok: json.ok,
          message: json.message ?? json.error ?? 'Unable to reach the provider.',
          latencyMs: json.latencyMs ?? 0,
        },
      }));
      if (json.ok && Array.isArray(json.models) && json.models.length > 0) {
        updateProvider(provider.id, {
          availableModels: json.models,
          defaultModel: json.models.includes(provider.defaultModel)
            ? provider.defaultModel
            : json.models[0],
        });
      }
    } catch (err) {
      setTestResults((prev) => ({
        ...prev,
        [provider.id]: {
          ok: false,
          message:
            err instanceof Error ? err.message : 'Unable to reach local PrefTracer API proxy.',
          latencyMs: 0,
        },
      }));
    } finally {
      setTestingId(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/35 p-4 backdrop-blur-[2px]">
      <div className="flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-900 text-white">
              <KeyRound className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Global LLM Providers &amp; API Keys
              </h2>
              <p className="text-xs text-slate-500">
                Keys entered here last until you reload. The local proxy forwards them to the
                selected provider.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setSettingsOpen(false)}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-3 overflow-y-auto p-5">
          {providers.map((p) => {
            const tr = testResults[p.id];
            const isMock = p.id === 'mock';
            return (
              <div key={p.id} className="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-semibold text-slate-900">{p.label}</div>
                    <div className="font-mono text-[10px] text-slate-500">{p.id}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleTest(p)}
                    disabled={testingId === p.id}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50"
                  >
                    {testingId === p.id ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Plug className="h-3.5 w-3.5" />
                    )}
                    Test Connection
                  </button>
                </div>

                {!isMock && (
                  <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                    <div>
                      <label className="block text-[10px] font-medium text-slate-500">
                        Base URL
                      </label>
                      <input
                        type="text"
                        value={p.baseUrl}
                        onChange={(e) => updateProvider(p.id, { baseUrl: e.target.value })}
                        className="mt-0.5 w-full rounded-md border border-slate-200 bg-white px-2 py-1 font-mono text-[11px]"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-medium text-slate-500">
                        API Key{' '}
                        {p.id === 'openai' || p.id === 'anthropic' ? '(or .env)' : '(optional)'}
                      </label>
                      <input
                        type="password"
                        autoComplete="off"
                        placeholder="Session only"
                        value={p.apiKey}
                        onChange={(e) => updateProvider(p.id, { apiKey: e.target.value })}
                        className="mt-0.5 w-full rounded-md border border-slate-200 bg-white px-2 py-1 font-mono text-[11px]"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-medium text-slate-500">
                        Default Model
                      </label>
                      <input
                        type="text"
                        value={p.defaultModel}
                        onChange={(e) => updateProvider(p.id, { defaultModel: e.target.value })}
                        className="mt-0.5 w-full rounded-md border border-slate-200 bg-white px-2 py-1 font-mono text-[11px]"
                      />
                    </div>
                  </div>
                )}

                {tr && (
                  <div
                    className={`mt-2.5 flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11px] ${
                      tr.ok
                        ? 'bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200'
                        : 'bg-rose-50 text-rose-800 ring-1 ring-rose-200'
                    }`}
                  >
                    {tr.ok ? (
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                    ) : (
                      <XCircle className="h-3.5 w-3.5 shrink-0" />
                    )}
                    <span className="flex-1">{tr.message}</span>
                    {tr.latencyMs > 0 && (
                      <span className="font-mono text-[10px] opacity-75">{tr.latencyMs}ms</span>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50 px-5 py-3">
          <span className="text-[11px] text-slate-500">
            Environment keys apply only to the default OpenAI and Anthropic URLs.
          </span>
          <button
            type="button"
            onClick={() => setSettingsOpen(false)}
            className="rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-slate-800"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
