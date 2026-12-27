import { useState } from 'react';
import { Plus, X } from 'lucide-react';
import {
  ATTRIBUTE_PALETTE,
  DOMAIN_PRESETS,
  nextUniqueAttributeKey,
  nextUniqueOptionId,
} from '@shared/domains';
import type { AttributeSpec, OptionItem, TaskNodeData } from '@shared/types';
import { useLabStore } from '@/store/useLabStore';
import { FieldLabel, InfoTip } from '@/components/ui/InfoTip';

export function TaskConfig({ nodeId, data }: { nodeId: string; data: TaskNodeData }) {
  const [editingSchema, setEditingSchema] = useState(false);
  const updateNodeData = useLabStore((s) => s.updateNodeData);
  const applyDomainPresetToTask = useLabStore((s) => s.applyDomainPresetToTask);
  const syncSchemaAcrossGraph = useLabStore((s) => s.syncSchemaAcrossGraph);

  return (
    <>
      <div className="grid grid-cols-2 gap-2">
        <div>
          <FieldLabel
            label="Environment Mode"
            tip="Structured tasks compute regret and estimate rationalizability. Open-ended briefs check responses against the supplied criteria."
          />
          <select
            value={data.taskMode}
            onChange={(e) =>
              updateNodeData<TaskNodeData>(nodeId, (prev) => ({
                ...prev,
                taskMode: e.target.value as TaskNodeData['taskMode'],
              }))
            }
            className="mt-0.5 w-full rounded-md border border-slate-200 bg-white px-2 py-1 text-xs"
          >
            <option value="structured_menu">Multi-Attribute Verifier</option>
            <option value="open_brief">Open-Ended Brief</option>
          </select>
        </div>

        {data.taskMode === 'structured_menu' && (
          <div>
            <FieldLabel
              label="Domain Preset"
              tip="Pick None / Custom to start from an empty menu, or load a built-in preset (4D LLM Router, 3D Hotels M1–M3, Cloud Hosting) and auto-sync Principal weights."
            />
            <select
              value={data.domainId in DOMAIN_PRESETS ? data.domainId : 'custom'}
              onChange={(e) => {
                const nextId = e.target.value;
                applyDomainPresetToTask(nodeId, nextId);
                if (nextId === 'custom') setEditingSchema(true);
              }}
              className="mt-0.5 w-full rounded-md border border-slate-200 bg-white px-2 py-1 text-xs"
            >
              <option value="custom">None / Custom (Empty Menu)</option>
              {Object.values(DOMAIN_PRESETS).map((d) => (
                <option key={d.domainId} value={d.domainId}>
                  {d.name} ({d.attributes.length}D)
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {data.taskMode === 'structured_menu' ? (
        <div className="space-y-3">
          {/* Custom Attribute Schema Builder */}
          <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-2.5">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-800">
                Attribute Schema ({data.attributes.length}D)
                <InfoTip
                  title="General Attribute Schema"
                  content="Set a range and optimization direction for each of 2–5 attributes. The verifier evaluates utility and samples admissible weights to estimate rationalizability."
                />
              </span>
              <button
                type="button"
                onClick={() => setEditingSchema((v) => !v)}
                className="text-[10px] font-medium text-indigo-600 hover:underline"
              >
                {editingSchema ? 'Done Editing' : 'Customize Schema'}
              </button>
            </div>

            {!editingSchema ? (
              <div className="mt-2 flex flex-wrap gap-1">
                {data.attributes.map((a) => (
                  <span
                    key={a.key}
                    className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-1.5 py-0.5 font-mono text-[10px] text-slate-700"
                  >
                    <span
                      className="h-1.5 w-1.5 rounded-full"
                      style={{ backgroundColor: a.color }}
                    />
                    {a.label} ({a.direction === 'higher_is_better' ? '↑' : '↓'} [{a.min}–{a.max}])
                  </span>
                ))}
              </div>
            ) : (
              <div className="mt-2 space-y-2">
                {data.attributes.map((attr, idx) => (
                  <div
                    key={attr.key}
                    className="space-y-1 rounded-md border border-slate-200 bg-white p-2"
                  >
                    <div className="flex items-center gap-1">
                      <input
                        type="text"
                        value={attr.label}
                        onChange={(e) => {
                          const nextAttrs = data.attributes.map((a, i) =>
                            i === idx ? { ...a, label: e.target.value } : a
                          );
                          updateNodeData<TaskNodeData>(nodeId, (prev) => ({
                            ...prev,
                            attributes: nextAttrs,
                          }));
                        }}
                        className="min-w-0 flex-1 rounded border border-slate-200 px-1.5 py-0.5 text-[11px] font-medium"
                        placeholder="Label"
                      />
                      <input
                        type="text"
                        value={attr.unit}
                        onChange={(e) => {
                          const nextAttrs = data.attributes.map((a, i) =>
                            i === idx ? { ...a, unit: e.target.value } : a
                          );
                          updateNodeData<TaskNodeData>(nodeId, (prev) => ({
                            ...prev,
                            attributes: nextAttrs,
                          }));
                        }}
                        className="w-14 rounded border border-slate-200 px-1 py-0.5 font-mono text-[10px]"
                        placeholder="unit"
                      />
                      <select
                        value={attr.direction}
                        onChange={(e) => {
                          const nextAttrs = data.attributes.map((a, i) =>
                            i === idx
                              ? {
                                  ...a,
                                  direction: e.target.value as AttributeSpec['direction'],
                                }
                              : a
                          );
                          updateNodeData<TaskNodeData>(nodeId, (prev) => ({
                            ...prev,
                            attributes: nextAttrs,
                          }));
                        }}
                        className="rounded border border-slate-200 bg-white px-1 py-0.5 text-[10px]"
                      >
                        <option value="lower_is_better">↓ Low</option>
                        <option value="higher_is_better">↑ High</option>
                      </select>
                      {data.attributes.length > 2 && (
                        <button
                          type="button"
                          onClick={() => {
                            const nextAttrs = data.attributes.filter((_, i) => i !== idx);
                            updateNodeData<TaskNodeData>(nodeId, (prev) => ({
                              ...prev,
                              domainId: 'custom',
                              attributes: nextAttrs,
                            }));
                            syncSchemaAcrossGraph(nextAttrs, data.itemNoun);
                          }}
                          className="rounded p-0.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 font-mono text-[10px] text-slate-500">
                      <span>Min:</span>
                      <input
                        type="number"
                        step="any"
                        value={attr.min}
                        onChange={(e) => {
                          const nextAttrs = data.attributes.map((a, i) =>
                            i === idx ? { ...a, min: Number(e.target.value) || 0 } : a
                          );
                          updateNodeData<TaskNodeData>(nodeId, (prev) => ({
                            ...prev,
                            attributes: nextAttrs,
                          }));
                        }}
                        className="w-16 rounded border border-slate-200 px-1 py-0.5"
                      />
                      <span>Max:</span>
                      <input
                        type="number"
                        step="any"
                        value={attr.max}
                        onChange={(e) => {
                          const nextAttrs = data.attributes.map((a, i) =>
                            i === idx ? { ...a, max: Number(e.target.value) || 1 } : a
                          );
                          updateNodeData<TaskNodeData>(nodeId, (prev) => ({
                            ...prev,
                            attributes: nextAttrs,
                          }));
                        }}
                        className="w-16 rounded border border-slate-200 px-1 py-0.5"
                      />
                    </div>
                  </div>
                ))}

                {data.attributes.length < 5 && (
                  <button
                    type="button"
                    onClick={() => {
                      const newKey = nextUniqueAttributeKey(data.attributes);
                      const idx = data.attributes.length;
                      const numSuffix = newKey.replace('attr_', '');
                      const nextAttr: AttributeSpec = {
                        key: newKey,
                        label: `Metric ${numSuffix}`,
                        unit: 'pts',
                        direction: 'higher_is_better',
                        min: 0,
                        max: 100,
                        color: ATTRIBUTE_PALETTE[idx % ATTRIBUTE_PALETTE.length],
                      };
                      const nextAttrs = [...data.attributes, nextAttr];
                      updateNodeData<TaskNodeData>(nodeId, (prev) => ({
                        ...prev,
                        domainId: 'custom',
                        attributes: nextAttrs,
                        options: prev.options.map((o) => ({
                          ...o,
                          attributes: { ...o.attributes, [newKey]: 50 },
                        })),
                      }));
                      syncSchemaAcrossGraph(nextAttrs, data.itemNoun);
                    }}
                    className="inline-flex w-full items-center justify-center gap-1 rounded-md border border-dashed border-indigo-300 bg-white py-1 text-[11px] font-medium text-indigo-700 hover:bg-indigo-50"
                  >
                    <Plus className="h-3 w-3" /> Add Custom Attribute
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Candidate options */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <FieldLabel
                label={`Candidate Options (${data.options.length})`}
                tip="Edit any option's values inline, delete rows down to an empty menu, or add unique new options. The verifier immediately updates optimal cells on the next Record run."
              />
              <div className="flex items-center gap-2">
                {data.options.length > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      updateNodeData<TaskNodeData>(nodeId, (prev) => ({
                        ...prev,
                        domainId: 'custom',
                        options: [],
                        evaluations: [],
                      }))
                    }
                    className="text-[10px] font-medium text-slate-400 hover:text-rose-600"
                    title="Clear all options to start from an empty menu"
                  >
                    Clear
                  </button>
                )}
                <button
                  type="button"
                  onClick={() =>
                    updateNodeData<TaskNodeData>(nodeId, (prev) => {
                      const id = nextUniqueOptionId(prev.options, 'O');
                      const numSuffix = id.match(/(\d+)$/)?.[1] ?? String(prev.options.length + 1);
                      const newAttrs: Record<string, number> = {};
                      for (const a of prev.attributes) {
                        newAttrs[a.key] = Number(((a.min + a.max) / 2).toFixed(1));
                      }
                      const newOpt: OptionItem = {
                        id,
                        name: `Option ${numSuffix}`,
                        attributes: newAttrs,
                      };
                      return {
                        ...prev,
                        options: [...prev.options, newOpt],
                      };
                    })
                  }
                  className="inline-flex items-center gap-0.5 text-[10px] font-medium text-indigo-600 hover:underline"
                >
                  <Plus className="h-3 w-3" /> Add Option
                </button>
              </div>
            </div>

            {data.options.length === 0 ? (
              <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50/70 px-3 py-4 text-center text-[11px] text-slate-500">
                Empty menu. Click{' '}
                <span className="font-semibold text-indigo-600">+ Add Option</span> to create your
                first candidate, or choose a Domain Preset above.
              </div>
            ) : (
              <div className="overflow-x-auto rounded-lg border border-slate-200">
                <table className="w-full text-left text-[10px]">
                  <thead className="bg-slate-50 font-mono text-[9px] text-slate-500">
                    <tr>
                      <th className="px-1.5 py-1.5">ID</th>
                      <th className="px-1.5 py-1.5">Name</th>
                      {data.attributes.map((a) => (
                        <th
                          key={a.key}
                          className="px-1 py-1.5 text-right"
                          title={`${a.label} (${a.unit})`}
                        >
                          {a.label.slice(0, 5)}
                        </th>
                      ))}
                      <th className="w-5" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 bg-white font-mono">
                    {data.options.map((opt, oIdx) => (
                      <tr key={opt.id} className="hover:bg-slate-50/70">
                        <td className="px-1.5 py-1 font-semibold text-indigo-700">{opt.id}</td>
                        <td className="px-1 py-1 font-sans">
                          <input
                            type="text"
                            value={opt.name}
                            onChange={(e) =>
                              updateNodeData<TaskNodeData>(nodeId, (prev) => ({
                                ...prev,
                                options: prev.options.map((o, i) =>
                                  i === oIdx ? { ...o, name: e.target.value } : o
                                ),
                              }))
                            }
                            className="w-[84px] truncate rounded border border-transparent bg-transparent px-1 py-0.5 text-[10px] text-slate-800 hover:border-slate-200 focus:border-blue-400 focus:bg-white focus:outline-none"
                          />
                        </td>
                        {data.attributes.map((a) => (
                          <td key={a.key} className="px-0.5 py-1 text-right">
                            <input
                              type="number"
                              step="any"
                              value={opt.attributes[a.key] ?? 0}
                              onChange={(e) =>
                                updateNodeData<TaskNodeData>(nodeId, (prev) => ({
                                  ...prev,
                                  options: prev.options.map((o, i) =>
                                    i === oIdx
                                      ? {
                                          ...o,
                                          attributes: {
                                            ...o.attributes,
                                            [a.key]: Number(e.target.value) || 0,
                                          },
                                        }
                                      : o
                                  ),
                                }))
                              }
                              className="w-11 rounded border border-transparent bg-transparent px-0.5 py-0.5 text-right text-[10px] text-slate-700 hover:border-slate-200 focus:border-blue-400 focus:bg-white focus:outline-none"
                            />
                          </td>
                        ))}
                        <td className="pr-1">
                          <button
                            type="button"
                            onClick={() =>
                              updateNodeData<TaskNodeData>(nodeId, (prev) => ({
                                ...prev,
                                options: prev.options.filter((_, i) => i !== oIdx),
                              }))
                            }
                            className="text-slate-300 hover:text-rose-500"
                            title="Remove option"
                          >
                            <X className="h-2.5 w-2.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-2.5">
          <div>
            <FieldLabel
              label="Brief Title"
              tip="Short title for this open-ended natural-language decision task."
            />
            <input
              type="text"
              value={data.openBriefTitle}
              onChange={(e) =>
                updateNodeData<TaskNodeData>(nodeId, (prev) => ({
                  ...prev,
                  openBriefTitle: e.target.value,
                }))
              }
              className="mt-0.5 w-full rounded-md border border-slate-200 px-2 py-1 text-xs"
            />
          </div>
          <div>
            <FieldLabel
              label="Task Description"
              tip="Open-ended problem context passed to connected Operators (no rigid numeric table required)."
            />
            <textarea
              rows={3}
              value={data.openBriefDescription}
              onChange={(e) =>
                updateNodeData<TaskNodeData>(nodeId, (prev) => ({
                  ...prev,
                  openBriefDescription: e.target.value,
                }))
              }
              className="mt-0.5 w-full rounded-md border border-slate-200 px-2 py-1.5 text-xs"
            />
          </div>
          <div>
            <FieldLabel
              label="Rubric Criteria (one per line)"
              tip="Checklist items scored qualitatively against each Operator's final recommendation."
            />
            <textarea
              rows={3}
              value={data.openCriteria.join('\n')}
              onChange={(e) =>
                updateNodeData<TaskNodeData>(nodeId, (prev) => ({
                  ...prev,
                  openCriteria: e.target.value
                    .split('\n')
                    .map((s) => s.trim())
                    .filter(Boolean),
                }))
              }
              className="mt-0.5 w-full rounded-md border border-slate-200 px-2 py-1.5 text-xs"
            />
          </div>
        </div>
      )}
    </>
  );
}
