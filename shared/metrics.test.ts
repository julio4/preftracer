import { describe, expect, it } from 'vitest';
import { DOMAIN_PRESETS, nextUniqueAttributeKey, nextUniqueOptionId } from './domains';
import { analyzeWeightPolytope, computeUtility, getAmbiguityInequalities } from './metrics';
import { createTaskData } from './presets';
import type { AttributeSpec, OptionItem } from './types';

describe('Utility and rationalizability', () => {
  it('compares utility and checks rationalizability in a two-attribute domain', () => {
    const customSchema: AttributeSpec[] = [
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
    const trueW = { salary: 0.4, commute: 0.6 };
    expect(computeUtility(jobs[0], trueW, customSchema)).toBeGreaterThan(
      computeUtility(jobs[1], trueW, customSchema)
    );

    const poly = analyzeWeightPolytope({
      options: jobs,
      schema: customSchema,
      constraints: [],
      inequalities: [],
    });
    expect(poly.rationalizableIds).toContain('J1');
    expect(poly.rationalizableIds).toContain('J2');
  });

  it('admits H2 under partial disclosure even when H1 maximizes expected utility', () => {
    const m1 = DOMAIN_PRESETS.hotel_m1;
    const poly = analyzeWeightPolytope({
      options: m1.options,
      schema: m1.attributes,
      constraints: [
        { id: 'c1', attrKey: 'cost', op: '<=', value: 260 },
        { id: 'c2', attrKey: 'stars', op: '>=', value: 3.5 },
      ],
      inequalities: getAmbiguityInequalities(
        { cost: 0.45, stars: 0.35, distance: 0.2 },
        m1.attributes,
        'L2_partial'
      ),
    });
    expect(poly.euOptimalId).toBe('H1');
    expect(poly.rationalizableIds).toContain('H2');
  });

  it('generates unique option and attribute IDs after deletions and supports empty menus', () => {
    const sparseOpts: OptionItem[] = [
      { id: 'R5', name: 'OpenReason', attributes: { price: 2.6 } },
      { id: 'R3', name: 'Option 3', attributes: { price: 50.5 } },
    ];
    const id1 = nextUniqueOptionId(sparseOpts);
    expect(id1).toBe('R6');
    const id2 = nextUniqueOptionId([...sparseOpts, { id: id1, name: 'Option 6', attributes: {} }]);
    expect(id2).toBe('R7');

    expect(nextUniqueOptionId([])).toBe('O1');
    expect(nextUniqueOptionId([{ id: 'O1', name: 'Option 1', attributes: {} }])).toBe('O2');

    const remainingAttrs: AttributeSpec[] = [
      {
        key: 'attr_2',
        label: 'Quality',
        unit: '',
        direction: 'higher_is_better',
        min: 0,
        max: 100,
        color: '#D97706',
      },
      {
        key: 'attr_3',
        label: 'Speed',
        unit: '',
        direction: 'higher_is_better',
        min: 0,
        max: 100,
        color: '#0D9488',
      },
    ];
    expect(nextUniqueAttributeKey(remainingAttrs)).toBe('attr_4');

    const customTask = createTaskData('custom');
    expect(customTask.domainId).toBe('custom');
    expect(customTask.options).toHaveLength(0);
    expect(customTask.attributes).toHaveLength(2);
  });
});
