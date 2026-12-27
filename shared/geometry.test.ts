import { describe, expect, it } from 'vitest';
import { DOMAIN_PRESETS } from './domains';
import { computeSimplexGeometry } from './geometry';
import { getAmbiguityInequalities } from './metrics';
import type { AttributeSpec, OptionItem } from './types';

describe('Exact half-plane simplex polytope geometry', () => {
  it('partitions Hotel Menu M1 exactly (sum of region areas == 1.0) and matches L2 rationalizability', () => {
    const m1 = DOMAIN_PRESETS.hotel_m1;
    const trueW = { cost: 0.45, stars: 0.35, distance: 0.2 };
    const geom = computeSimplexGeometry({
      options: m1.options,
      schema: m1.attributes,
      constraints: [
        { id: 'c1', attrKey: 'cost', op: '<=', value: 260 },
        { id: 'c2', attrKey: 'stars', op: '>=', value: 3.5 },
      ],
      inequalities: getAmbiguityInequalities(trueW, m1.attributes, 'L2_partial'),
    });

    expect(geom.mode).toBe('ternary');
    if (geom.mode !== 'ternary') return;

    const totalArea = geom.regions.reduce((acc, r) => acc + r.areaFraction, 0);
    expect(totalArea).toBeCloseTo(1.0, 2);

    // L2_partial cone (cost >= stars, cost >= distance) is exactly 1/3 of Δ^2
    expect(geom.ambiguityAreaFraction).toBeCloseTo(1 / 3, 2);

    // Both H1 and H2 intersect the L2_partial ambiguity polytope!
    const ratIds = geom.regions.filter((r) => r.isRationalizableInSlice).map((r) => r.option.id);
    expect(ratIds).toContain('H1');
    expect(ratIds).toContain('H2');

    // L1_ordinal cone (cost >= stars >= distance) is exactly 1/6 of Δ^2
    const l1Geom = computeSimplexGeometry({
      options: m1.options,
      schema: m1.attributes,
      constraints: [
        { id: 'c1', attrKey: 'cost', op: '<=', value: 260 },
        { id: 'c2', attrKey: 'stars', op: '>=', value: 3.5 },
      ],
      inequalities: getAmbiguityInequalities(trueW, m1.attributes, 'L1_ordinal'),
    });
    if (l1Geom.mode === 'ternary') {
      expect(l1Geom.ambiguityAreaFraction).toBeCloseTo(1 / 6, 2);
    }
  });

  it('partitions 4-attribute LLM Model Router ternary slice exactly and identifies R1 & R2 rationalizable', () => {
    const router = DOMAIN_PRESETS.llm_router;
    const trueW = { price: 0.44, quality: 0.3, latency: 0.16, context: 0.1 };
    const geom = computeSimplexGeometry({
      options: router.options,
      schema: router.attributes,
      constraints: [
        { id: 'rc1', attrKey: 'price', op: '<=', value: 6.0 },
        { id: 'rc2', attrKey: 'quality', op: '>=', value: 82 },
        { id: 'rc3', attrKey: 'latency', op: '<=', value: 1000 },
      ],
      sliceKeys: ['price', 'quality', 'latency'],
      fixedWeights: trueW,
      inequalities: getAmbiguityInequalities(trueW, router.attributes, 'L2_partial'),
    });

    expect(geom.mode).toBe('ternary');
    if (geom.mode !== 'ternary') return;

    const totalArea = geom.regions.reduce((acc, r) => acc + r.areaFraction, 0);
    expect(totalArea).toBeCloseTo(1.0, 2);
    expect(geom.fixedAttributes).toHaveLength(1);
    expect(geom.fixedAttributes[0].attr.key).toBe('context');

    const ratIds = geom.regions.filter((r) => r.isRationalizableInSlice).map((r) => r.option.id);
    expect(ratIds).toContain('R1');
    expect(ratIds).toContain('R2');
  });

  it('computes exact 1D simplex interval partition for 2-attribute domains', () => {
    const schema: AttributeSpec[] = [
      {
        key: 'salary',
        label: 'Salary',
        unit: 'k$',
        direction: 'higher_is_better',
        min: 80,
        max: 200,
        color: '#2563EB',
      },
      {
        key: 'commute',
        label: 'Commute',
        unit: 'min',
        direction: 'lower_is_better',
        min: 5,
        max: 65,
        color: '#0D9488',
      },
    ];
    const jobs: OptionItem[] = [
      { id: 'J1', name: 'Remote Startup', attributes: { salary: 140, commute: 10 } },
      { id: 'J2', name: 'BigTech HQ', attributes: { salary: 185, commute: 50 } },
    ];
    const geom = computeSimplexGeometry({
      options: jobs,
      schema,
      constraints: [],
    });

    expect(geom.mode).toBe('1d');
    if (geom.mode !== '1d') return;
    const totalLen = geom.intervals.reduce((acc, iv) => acc + (iv.end - iv.start), 0);
    expect(totalLen).toBeCloseTo(1.0, 4);
    expect(geom.intervals).toHaveLength(2);
  });
});
