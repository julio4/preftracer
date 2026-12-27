import {
  alignWeightsToSchema,
  filterFeasibleOptions,
  normalizeOptionFeatures,
  type WeightInequality,
} from './metrics';
import type { AttributeSpec, ConstraintRule, OptionItem, WeightVector } from './types';

export type Vec2 = [number, number];

export interface TernaryVertex {
  attr: AttributeSpec;
  pos: Vec2;
}

export interface OptionRegion2D {
  option: OptionItem;
  polygon: Vec2[];
  intersectionPolygon: Vec2[];
  areaFraction: number;
  intersectionAreaFraction: number;
  labelPos: Vec2;
  color: string;
  isRationalizableInSlice: boolean;
}

export interface OptionInterval1D {
  option: OptionItem;
  start: number; // 0..1 weight on attr[0]
  end: number;
  intersectsPolytope: boolean;
  color: string;
}

export interface SimplexGeometry2D {
  mode: 'ternary';
  width: number;
  height: number;
  vertices: [TernaryVertex, TernaryVertex, TernaryVertex];
  triangle: Vec2[];
  sliceKeys: [string, string, string];
  remainingScale: number; // 1 - sum(fixedWeights)
  fixedAttributes: Array<{ attr: AttributeSpec; weight: number }>;
  regions: OptionRegion2D[];
  ambiguityPolygon: Vec2[];
  ambiguityAreaFraction: number;
  ambiguityCentroid: Vec2 | null;
  isPointExact: boolean;
  exactPointPos: Vec2 | null;
  projectWeights: (w: WeightVector) => Vec2 | null;
  unprojectPoint: (p: Vec2) => {
    inside: boolean;
    weights: WeightVector;
    winner: OptionItem | null;
    utility: number;
  };
}

export interface SimplexGeometry1D {
  mode: '1d';
  attrs: [AttributeSpec, AttributeSpec];
  intervals: OptionInterval1D[];
  ambiguityRange: [number, number]; // [minW0, maxW0]
  isPointExact: boolean;
  exactW0: number | null;
}

export type SimplexGeometry = SimplexGeometry2D | SimplexGeometry1D;

export const OPTION_REGION_PALETTE = [
  '#3B82F6', // Blue
  '#F59E0B', // Amber
  '#10B981', // Emerald
  '#8B5CF6', // Violet
  '#EC4899', // Pink
  '#06B6D4', // Cyan
  '#F97316', // Orange
  '#6366F1', // Indigo
];

const EPS = 1e-8;

/**
 * Exact Sutherland-Hodgman clipping of a 2D convex polygon against half-plane:
 *   a * x + b * y + c >= 0
 */
export function clipPolygonHalfPlane(poly: Vec2[], a: number, b: number, c: number): Vec2[] {
  if (poly.length === 0) return [];
  const evalPt = (p: Vec2) => a * p[0] + b * p[1] + c;
  const out: Vec2[] = [];

  for (let i = 0; i < poly.length; i++) {
    const curr = poly[i];
    const next = poly[(i + 1) % poly.length];
    const dCurr = evalPt(curr);
    const dNext = evalPt(next);
    const currIn = dCurr >= -EPS;
    const nextIn = dNext >= -EPS;

    if (currIn && nextIn) {
      out.push(next);
    } else if (currIn && !nextIn) {
      const denom = dCurr - dNext;
      if (Math.abs(denom) > EPS) {
        const t = dCurr / denom;
        out.push([curr[0] + t * (next[0] - curr[0]), curr[1] + t * (next[1] - curr[1])]);
      }
    } else if (!currIn && nextIn) {
      const denom = dCurr - dNext;
      if (Math.abs(denom) > EPS) {
        const t = dCurr / denom;
        out.push([curr[0] + t * (next[0] - curr[0]), curr[1] + t * (next[1] - curr[1])]);
      }
      out.push(next);
    }
  }

  // Deduplicate near-coincident consecutive vertices
  const dedup: Vec2[] = [];
  for (const pt of out) {
    const prev = dedup[dedup.length - 1];
    if (!prev || Math.hypot(pt[0] - prev[0], pt[1] - prev[1]) > 1e-5) {
      dedup.push(pt);
    }
  }
  if (
    dedup.length > 2 &&
    Math.hypot(dedup[0][0] - dedup[dedup.length - 1][0], dedup[0][1] - dedup[dedup.length - 1][1]) <
      1e-5
  ) {
    dedup.pop();
  }
  return dedup.length >= 3 ? dedup : [];
}

export function polygonArea(poly: Vec2[]): number {
  if (poly.length < 3) return 0;
  let sum = 0;
  for (let i = 0; i < poly.length; i++) {
    const [x1, y1] = poly[i];
    const [x2, y2] = poly[(i + 1) % poly.length];
    sum += x1 * y2 - x2 * y1;
  }
  return Math.abs(sum) / 2;
}

export function polygonCentroid(poly: Vec2[]): Vec2 {
  if (poly.length === 0) return [0, 0];
  if (poly.length < 3) {
    const sx = poly.reduce((s, p) => s + p[0], 0) / poly.length;
    const sy = poly.reduce((s, p) => s + p[1], 0) / poly.length;
    return [sx, sy];
  }
  let area2 = 0;
  let cx = 0;
  let cy = 0;
  for (let i = 0; i < poly.length; i++) {
    const [x1, y1] = poly[i];
    const [x2, y2] = poly[(i + 1) % poly.length];
    const cross = x1 * y2 - x2 * y1;
    area2 += cross;
    cx += (x1 + x2) * cross;
    cy += (y1 + y2) * cross;
  }
  if (Math.abs(area2) < 1e-7) {
    const sx = poly.reduce((s, p) => s + p[0], 0) / poly.length;
    const sy = poly.reduce((s, p) => s + p[1], 0) / poly.length;
    return [sx, sy];
  }
  return [cx / (3 * area2), cy / (3 * area2)];
}

/**
 * Given barycentric linear form f(u) = c0*u0 + c1*u1 + c2*u2 >= 0 on triangle (V0, V1, V2),
 * convert to exact 2D Cartesian half-plane a*x + b*y + d >= 0.
 */
function barycentricLinearToCartesian(
  v0: Vec2,
  v1: Vec2,
  v2: Vec2,
  c0: number,
  c1: number,
  c2: number
): [number, number, number] {
  // Barycentric coordinates from (x, y):
  // u0 = ((y1 - y2)*(x - x2) + (x2 - x1)*(y - y2)) / det
  // u1 = ((y2 - y0)*(x - x2) + (x0 - x2)*(y - y2)) / det
  // u2 = 1 - u0 - u1
  // Therefore f(u) = c2 + (c0 - c2)*u0 + (c1 - c2)*u1 >= 0
  const [x0, y0] = v0;
  const [x1, y1] = v1;
  const [x2, y2] = v2;
  const det = (y1 - y2) * (x0 - x2) + (x2 - x1) * (y0 - y2);
  const sign = det >= 0 ? 1 : -1;
  const absDet = Math.abs(det);

  const d0 = c0 - c2;
  const d1 = c1 - c2;

  // Multiply inequality by |det| > 0 to avoid division precision loss:
  // sign * [ d0*((y1-y2)(x-x2) + (x2-x1)(y-y2)) + d1*((y2-y0)(x-x2) + (x0-x2)(y-y2)) ] + c2*|det| >= 0
  const a = sign * (d0 * (y1 - y2) + d1 * (y2 - y0));
  const b = sign * (d0 * (x2 - x1) + d1 * (x0 - x2));
  const c =
    sign * (d0 * (-(y1 - y2) * x2 - (x2 - x1) * y2) + d1 * (-(y2 - y0) * x2 - (x0 - x2) * y2)) +
    c2 * absDet;
  return [a, b, c];
}

export function computeSimplexGeometry(params: {
  options: OptionItem[];
  schema: AttributeSpec[];
  constraints: ConstraintRule[];
  sliceKeys?: [string, string, string];
  fixedWeights?: WeightVector;
  exactPoint?: WeightVector | null;
  inequalities?: WeightInequality[];
  minBounds?: WeightVector;
}): SimplexGeometry {
  const { options, schema, constraints } = params;
  const validConstraints = constraints.filter((c) => schema.some((a) => a.key === c.attrKey));
  const feasible = filterFeasibleOptions(options, validConstraints);
  const pool = feasible.length > 0 ? feasible : options;

  // ---------------------------------------------------------------------------
  // CASE 1: 2-Attribute Exact 1D Simplex Δ^1
  // ---------------------------------------------------------------------------
  if (schema.length <= 2) {
    const a0 = schema[0];
    const a1 = schema[1] ?? schema[0];
    const k0 = a0.key;
    const k1 = a1.key;

    // For each option i: U_i(w) = w*phi0 + (1-w)*phi1 = phi1 + w*(phi0 - phi1)
    const lines = pool.map((opt, idx) => {
      const phi = normalizeOptionFeatures(opt, schema);
      const p0 = phi[k0] ?? 0.5;
      const p1 = phi[k1] ?? 0.5;
      return {
        opt,
        slope: p0 - p1,
        intercept: p1,
        color: OPTION_REGION_PALETTE[idx % OPTION_REGION_PALETTE.length],
      };
    });

    // Compute exact ambiguity interval [lo, hi] on w0
    let lo = 0;
    let hi = 1;
    let exactW0: number | null = null;
    if (params.exactPoint) {
      const nw = alignWeightsToSchema(params.exactPoint, schema);
      exactW0 = nw[k0] ?? 0.5;
      lo = exactW0;
      hi = exactW0;
    } else {
      for (const iq of params.inequalities ?? []) {
        if (iq.higher === k0 && iq.lower === k1) lo = Math.max(lo, 0.5);
        if (iq.higher === k1 && iq.lower === k0) hi = Math.min(hi, 0.5);
      }
      if (params.minBounds?.[k0] !== undefined) lo = Math.max(lo, params.minBounds[k0]);
      if (params.minBounds?.[k1] !== undefined) hi = Math.min(hi, 1 - params.minBounds[k1]);
      if (lo > hi) {
        const mid = (lo + hi) / 2;
        lo = mid;
        hi = mid;
      }
    }

    const intervals: OptionInterval1D[] = [];
    for (const li of lines) {
      let segLo = 0;
      let segHi = 1;
      for (const lj of lines) {
        if (li.opt.id === lj.opt.id) continue;
        // (li.slope - lj.slope) * w + (li.intercept - lj.intercept) >= 0
        const ds = li.slope - lj.slope;
        const di = li.intercept - lj.intercept;
        if (Math.abs(ds) < EPS) {
          if (di < -EPS) {
            segLo = 1;
            segHi = 0;
            break;
          }
        } else {
          const root = -di / ds;
          if (ds > 0) segLo = Math.max(segLo, root);
          else segHi = Math.min(segHi, root);
        }
      }
      if (segHi - segLo > 1e-5) {
        const intersects = Math.min(segHi, hi) >= Math.max(segLo, lo) - 1e-4;
        intervals.push({
          option: li.opt,
          start: Math.max(0, segLo),
          end: Math.min(1, segHi),
          intersectsPolytope: intersects,
          color: li.color,
        });
      }
    }
    intervals.sort((a, b) => a.start - b.start);

    return {
      mode: '1d',
      attrs: [a0, a1],
      intervals,
      ambiguityRange: [lo, hi],
      isPointExact: exactW0 !== null,
      exactW0,
    };
  }

  // ---------------------------------------------------------------------------
  // CASE 2: 3+ Attribute Exact Ternary Simplex / Exact Conditional Slice Δ^2
  // ---------------------------------------------------------------------------
  const width = 288;
  const height = 248;
  // Equilateral triangle centered cleanly with room for vertex labels
  const v0: Vec2 = [144, 24]; // Top vertex (attr 0)
  const v1: Vec2 = [34, 214]; // Bottom-left vertex (attr 1)
  const v2: Vec2 = [254, 214]; // Bottom-right vertex (attr 2)
  const triangle: Vec2[] = [v0, v1, v2];
  const fullArea = polygonArea(triangle);

  const attrMap = new Map(schema.map((a) => [a.key, a]));
  const chosenKeys: [string, string, string] =
    params.sliceKeys &&
    params.sliceKeys.every((k) => attrMap.has(k)) &&
    new Set(params.sliceKeys).size === 3
      ? params.sliceKeys
      : [schema[0].key, schema[1].key, schema[2].key];

  const a0 = attrMap.get(chosenKeys[0])!;
  const a1 = attrMap.get(chosenKeys[1])!;
  const a2 = attrMap.get(chosenKeys[2])!;
  const sliceSet = new Set<string>(chosenKeys);

  // Remaining attributes (for k >= 4) are pinned to fixedWeights (default 0 or uniform share)
  const refFixed = params.fixedWeights
    ? alignWeightsToSchema(params.fixedWeights, schema)
    : alignWeightsToSchema({}, schema);

  const fixedAttributes: Array<{ attr: AttributeSpec; weight: number }> = [];
  let fixedSum = 0;
  for (const attr of schema) {
    if (!sliceSet.has(attr.key)) {
      const wVal = Math.max(0, Math.min(0.85, refFixed[attr.key] ?? 0));
      fixedAttributes.push({ attr, weight: wVal });
      fixedSum += wVal;
    }
  }
  const alpha = Math.max(0.05, 1 - fixedSum);

  // Exact linear utility coefficient vector in barycentric (u0, u1, u2) for each feasible option:
  // U(h; u) = u0*(alpha*phi0 + C_R) + u1*(alpha*phi1 + C_R) + u2*(alpha*phi2 + C_R)
  const optionCoeffs = pool.map((opt, idx) => {
    const phi = normalizeOptionFeatures(opt, schema);
    let cRem = 0;
    for (const fa of fixedAttributes) {
      cRem += fa.weight * (phi[fa.attr.key] ?? 0.5);
    }
    return {
      opt,
      c0: alpha * (phi[chosenKeys[0]] ?? 0.5) + cRem,
      c1: alpha * (phi[chosenKeys[1]] ?? 0.5) + cRem,
      c2: alpha * (phi[chosenKeys[2]] ?? 0.5) + cRem,
      color: OPTION_REGION_PALETTE[idx % OPTION_REGION_PALETTE.length],
    };
  });

  // Helper to clip any polygon by the active ambiguity polytope constraints
  const clipByAmbiguity = (startPoly: Vec2[]): Vec2[] => {
    let poly = [...startPoly];
    for (const iq of params.inequalities ?? []) {
      const hiIdx = chosenKeys.indexOf(iq.higher);
      const loIdx = chosenKeys.indexOf(iq.lower);
      const gap = iq.minGap ?? 0;

      if (hiIdx !== -1 && loIdx !== -1) {
        // alpha*u_hi - alpha*u_lo - gap >= 0
        const coeffs: [number, number, number] = [-gap, -gap, -gap];
        coeffs[hiIdx] += alpha;
        coeffs[loIdx] -= alpha;
        const [a, b, c] = barycentricLinearToCartesian(v0, v1, v2, coeffs[0], coeffs[1], coeffs[2]);
        poly = clipPolygonHalfPlane(poly, a, b, c);
      } else if (hiIdx !== -1 && loIdx === -1) {
        // Slice attr >= fixed attr: alpha*u_hi >= w_lo + gap
        const wLo = fixedAttributes.find((f) => f.attr.key === iq.lower)?.weight ?? 0;
        const rhs = wLo + gap;
        const coeffs: [number, number, number] = [-rhs, -rhs, -rhs];
        coeffs[hiIdx] += alpha;
        const [a, b, c] = barycentricLinearToCartesian(v0, v1, v2, coeffs[0], coeffs[1], coeffs[2]);
        poly = clipPolygonHalfPlane(poly, a, b, c);
      } else if (hiIdx === -1 && loIdx !== -1) {
        // Fixed attr >= slice attr: w_hi >= alpha*u_lo + gap -> w_hi - gap - alpha*u_lo >= 0
        const wHi = fixedAttributes.find((f) => f.attr.key === iq.higher)?.weight ?? 0;
        const lhs = wHi - gap;
        const coeffs: [number, number, number] = [lhs, lhs, lhs];
        coeffs[loIdx] -= alpha;
        const [a, b, c] = barycentricLinearToCartesian(v0, v1, v2, coeffs[0], coeffs[1], coeffs[2]);
        poly = clipPolygonHalfPlane(poly, a, b, c);
      }
    }

    if (params.minBounds) {
      for (let idx = 0; idx < 3; idx++) {
        const lb = params.minBounds[chosenKeys[idx]];
        if (typeof lb === 'number' && lb > 0) {
          // alpha * u_idx >= lb -> alpha * u_idx - lb*(u0+u1+u2) >= 0
          const coeffs: [number, number, number] = [-lb, -lb, -lb];
          coeffs[idx] += alpha;
          const [a, b, c] = barycentricLinearToCartesian(
            v0,
            v1,
            v2,
            coeffs[0],
            coeffs[1],
            coeffs[2]
          );
          poly = clipPolygonHalfPlane(poly, a, b, c);
        }
      }
    }
    return poly;
  };

  const projectWeights = (w: WeightVector): Vec2 | null => {
    const nw = alignWeightsToSchema(w, schema);
    const w0 = nw[chosenKeys[0]] ?? 0;
    const w1 = nw[chosenKeys[1]] ?? 0;
    const w2 = nw[chosenKeys[2]] ?? 0;
    const s = w0 + w1 + w2;
    const u0 = s > 1e-7 ? w0 / s : 1 / 3;
    const u1 = s > 1e-7 ? w1 / s : 1 / 3;
    const u2 = s > 1e-7 ? w2 / s : 1 / 3;
    return [u0 * v0[0] + u1 * v1[0] + u2 * v2[0], u0 * v0[1] + u1 * v1[1] + u2 * v2[1]];
  };

  const isPointExact = Boolean(params.exactPoint);
  const exactPointPos = params.exactPoint ? projectWeights(params.exactPoint) : null;

  const ambiguityPolygon = isPointExact ? [] : clipByAmbiguity(triangle);
  const ambiguityAreaFraction = isPointExact
    ? 0
    : Number((polygonArea(ambiguityPolygon) / Math.max(1e-6, fullArea)).toFixed(3));
  const ambiguityCentroid =
    exactPointPos ?? (ambiguityPolygon.length >= 3 ? polygonCentroid(ambiguityPolygon) : null);

  // Compute exact optimal convex polygon R_i for every feasible option
  const regions: OptionRegion2D[] = [];
  for (const oi of optionCoeffs) {
    let cell: Vec2[] = [...triangle];
    for (const oj of optionCoeffs) {
      if (oi.opt.id === oj.opt.id) continue;
      const [a, b, c] = barycentricLinearToCartesian(
        v0,
        v1,
        v2,
        oi.c0 - oj.c0,
        oi.c1 - oj.c1,
        oi.c2 - oj.c2
      );
      cell = clipPolygonHalfPlane(cell, a, b, c);
      if (cell.length === 0) break;
    }

    const cellArea = polygonArea(cell);
    if (cellArea < 1e-3) continue;

    let intersectionPolygon: Vec2[] = [];
    let intersectionAreaFraction = 0;
    let isRationalizableInSlice = false;

    if (isPointExact && params.exactPoint) {
      // Check if option i achieves max utility at exactPoint
      const nw = alignWeightsToSchema(params.exactPoint, schema);
      const u0 =
        (nw[chosenKeys[0]] ?? 0) /
        Math.max(
          1e-7,
          (nw[chosenKeys[0]] ?? 0) + (nw[chosenKeys[1]] ?? 0) + (nw[chosenKeys[2]] ?? 0)
        );
      const u1 =
        (nw[chosenKeys[1]] ?? 0) /
        Math.max(
          1e-7,
          (nw[chosenKeys[0]] ?? 0) + (nw[chosenKeys[1]] ?? 0) + (nw[chosenKeys[2]] ?? 0)
        );
      const u2 = 1 - u0 - u1;
      const ui = oi.c0 * u0 + oi.c1 * u1 + oi.c2 * u2;
      const maxU = Math.max(...optionCoeffs.map((o) => o.c0 * u0 + o.c1 * u1 + o.c2 * u2));
      isRationalizableInSlice = ui >= maxU - 1e-4;
    } else if (ambiguityPolygon.length >= 3) {
      intersectionPolygon = clipByAmbiguity(cell);
      const iArea = polygonArea(intersectionPolygon);
      intersectionAreaFraction = Number((iArea / Math.max(1e-6, fullArea)).toFixed(3));
      isRationalizableInSlice = iArea > 0.25;
    }

    const labelPos =
      intersectionPolygon.length >= 3 && polygonArea(intersectionPolygon) > 120
        ? polygonCentroid(intersectionPolygon)
        : polygonCentroid(cell);

    regions.push({
      option: oi.opt,
      polygon: cell,
      intersectionPolygon,
      areaFraction: Number((cellArea / Math.max(1e-6, fullArea)).toFixed(3)),
      intersectionAreaFraction,
      labelPos,
      color: oi.color,
      isRationalizableInSlice,
    });
  }

  const unprojectPoint = (p: Vec2) => {
    const [x, y] = p;
    const det = (v1[1] - v2[1]) * (v0[0] - v2[0]) + (v2[0] - v1[0]) * (v0[1] - v2[1]);
    const u0 = ((v1[1] - v2[1]) * (x - v2[0]) + (v2[0] - v1[0]) * (y - v2[1])) / det;
    const u1 = ((v2[1] - v0[1]) * (x - v2[0]) + (v0[0] - v2[0]) * (y - v2[1])) / det;
    const u2 = 1 - u0 - u1;
    const inside = u0 >= -0.005 && u1 >= -0.005 && u2 >= -0.005;

    const c0 = Math.max(0, u0);
    const c1 = Math.max(0, u1);
    const c2 = Math.max(0, u2);
    const sum = c0 + c1 + c2 || 1;
    const weights: WeightVector = {};
    weights[chosenKeys[0]] = (c0 / sum) * alpha;
    weights[chosenKeys[1]] = (c1 / sum) * alpha;
    weights[chosenKeys[2]] = (c2 / sum) * alpha;
    for (const fa of fixedAttributes) {
      weights[fa.attr.key] = fa.weight;
    }

    let winner: OptionItem | null = null;
    let bestU = -Infinity;
    for (const o of optionCoeffs) {
      const u = (c0 / sum) * o.c0 + (c1 / sum) * o.c1 + (c2 / sum) * o.c2;
      if (u > bestU) {
        bestU = u;
        winner = o.opt;
      }
    }

    return { inside, weights, winner, utility: bestU };
  };

  return {
    mode: 'ternary',
    width,
    height,
    vertices: [
      { attr: a0, pos: v0 },
      { attr: a1, pos: v1 },
      { attr: a2, pos: v2 },
    ],
    triangle,
    sliceKeys: chosenKeys,
    remainingScale: alpha,
    fixedAttributes,
    regions,
    ambiguityPolygon,
    ambiguityAreaFraction,
    ambiguityCentroid,
    isPointExact,
    exactPointPos,
    projectWeights,
    unprojectPoint,
  };
}
