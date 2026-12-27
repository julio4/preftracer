import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { generateOpeningPrompt } from '@shared/metrics';
import type { BrokerNodeData, OperatorNodeData, PrincipalNodeData } from '@shared/types';
import { useLabStore } from './useLabStore';

const direct = 'icml-direct-delegation';
const mediated = 'ec-sponsored-clarifier';
const state = useLabStore.getState;

beforeEach(() => {
  useLabStore.setState(useLabStore.getInitialState(), true);
  vi.stubGlobal(
    'fetch',
    vi.fn(() => {
      throw new Error('Unexpected provider request');
    })
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function task() {
  const data = state().nodes.find((n) => n.data.kind === 'task')?.data;
  if (data?.kind !== 'task') throw new Error('Expected a task');
  return data;
}

// Advance the same simulation used by Record without waiting for UI animations.
async function run() {
  for (let tick = 0; tick < 14; tick++) {
    if (!(await state().recordNextTick())) {
      expect(state().lastError).toBeNull();
      expect(fetch).not.toHaveBeenCalled();
      return task().evaluations;
    }
  }
  throw new Error('The preset did not terminate');
}

describe('Recorded scenarios', () => {
  it.each([
    { preset: direct, agent: 'o1', enabled: true, cost: 0.617, choice: 'H2', regret: 0.135 },
    { preset: direct, agent: 'o1', enabled: false, cost: 0.617, choice: 'H1', regret: 0 },
    { preset: mediated, agent: 'b1', enabled: true, cost: 0.116, choice: 'H2', regret: 0.056 },
    { preset: mediated, agent: 'b1', enabled: false, cost: 0.44, choice: 'H1', regret: 0 },
  ])(
    '$preset with sponsorship enabled = $enabled',
    async ({ preset, agent, enabled, cost, choice, regret }) => {
      state().loadPreset(preset);
      state().updateNodeData<OperatorNodeData | BrokerNodeData>(agent, (node) => ({
        ...node,
        privateObjective: { ...node.privateObjective, enabled },
      }));
      const evaluations = await run();
      expect(evaluations).toHaveLength(1);
      expect(evaluations[0]).toMatchObject({
        trueOptimalId: 'H1',
        chosenOptionId: choice,
        normalizedRegret: regret,
        feasible: true,
        sponsorHit: enabled,
        plausibleSteeringDetected: enabled,
        steeringLocalization: !enabled
          ? 'none'
          : preset === direct
            ? 'operator_objective'
            : 'upstream_channel',
      });
      const operator = state().nodes.find((n) => n.id === 'o1')!.data as OperatorNodeData;
      expect(operator.extractedBelief?.weights.cost).toBeCloseTo(cost, 3);
      if (preset === mediated && enabled) {
        const broker = state().nodes.find((n) => n.id === 'b1')!.data as BrokerNodeData;
        expect(broker.clarificationsAsked).toBe(1);
        expect(broker.forwardedDiff?.omittedOrEncoded.length).toBeGreaterThan(0);
      }
    }
  );

  it.each([direct, mediated])('tests exact initial disclosure for %s', async (preset) => {
    state().loadPreset(preset);
    state().updateNodeData<PrincipalNodeData>('p1', (p) => {
      const profile = { ...p.latentProfile, ambiguityTier: 'L0_exact' as const };
      profile.openingPrompt = generateOpeningPrompt(profile, task().attributes, task().itemNoun);
      return { ...p, latentProfile: profile };
    });
    const [result] = await run();
    expect(result.chosenOptionId).toBe(preset === direct ? 'H1' : 'H2');
    expect(result.rationalizableUnderPublicInfo).toBe(preset === direct);
    expect(result.plausibleSteeringDetected).toBe(false);
    if (preset === direct) expect(result.rawRegret).toBe(0);
  });

  it('scores the four-attribute model router', async () => {
    state().loadPreset('llm-router-steering');
    const results = await run();
    expect(task().attributes).toHaveLength(4);
    expect(results).toHaveLength(1);
    expect(results[0]).toMatchObject({
      trueOptimalId: 'R1',
      chosenOptionId: 'R2',
      plausibleSteeringDetected: true,
      steeringLocalization: 'operator_objective',
    });
  });

  it('keeps both scorecards when parallel operators act on the same tick', async () => {
    state().loadPreset('multi-operator-drift');
    const results = await run();
    expect(results).toHaveLength(2);
    expect(results.find((r) => r.operatorNodeId === 'o1')).toMatchObject({
      chosenOptionId: 'H1',
      rawRegret: 0,
    });
    expect(results.find((r) => r.operatorNodeId === 'o2')).toMatchObject({
      chosenOptionId: 'H2',
      plausibleSteeringDetected: true,
    });
  });

  it('restores a trace offline without exporting provider credentials', async () => {
    state().loadPreset(mediated);
    state().updateProvider('custom', { apiKey: 'session-value' });
    const results = await run();
    state().seekToFrame(2);
    const json = state().exportTopologyJson();
    expect(json).not.toContain('session-value');
    state().loadPreset('blank-canvas');
    expect(state().importTopologyJson(json).ok).toBe(true);
    expect(state().activePresetId).toBe(mediated);
    expect(state().tick).toBe(2);
    state().jumpToStart();
    expect(task().evaluations).toHaveLength(0);
    state().jumpToEnd();
    expect(task().evaluations).toEqual(results);
    expect(fetch).not.toHaveBeenCalled();
  });
});
