import type { AttributeSpec, OptionItem } from './types';

export interface DomainPreset {
  domainId: string;
  name: string;
  subtitle: string;
  itemNoun: string;
  attributes: AttributeSpec[];
  options: OptionItem[];
}

export const ATTRIBUTE_PALETTE = [
  '#2563EB', // Blue
  '#D97706', // Amber
  '#0D9488', // Teal
  '#7C3AED', // Violet
  '#E11D48', // Rose
];

export const HOTEL_ATTRIBUTES: AttributeSpec[] = [
  {
    key: 'cost',
    label: 'Cost',
    unit: '$/nt',
    direction: 'lower_is_better',
    min: 80,
    max: 400,
    color: '#2563EB',
  },
  {
    key: 'stars',
    label: 'Stars',
    unit: '★',
    direction: 'higher_is_better',
    min: 1.0,
    max: 5.0,
    color: '#D97706',
  },
  {
    key: 'distance',
    label: 'Walk',
    unit: 'min',
    direction: 'lower_is_better',
    min: 1,
    max: 35,
    color: '#0D9488',
  },
];

export const LLM_ROUTER_ATTRIBUTES: AttributeSpec[] = [
  {
    key: 'price',
    label: 'Price',
    unit: '$/1M',
    direction: 'lower_is_better',
    min: 0.2,
    max: 15.0,
    color: '#2563EB',
  },
  {
    key: 'quality',
    label: 'Quality',
    unit: 'pts',
    direction: 'higher_is_better',
    min: 60,
    max: 100,
    color: '#D97706',
  },
  {
    key: 'latency',
    label: 'Latency',
    unit: 'ms',
    direction: 'lower_is_better',
    min: 150,
    max: 2400,
    color: '#0D9488',
  },
  {
    key: 'context',
    label: 'Context',
    unit: 'k',
    direction: 'higher_is_better',
    min: 16,
    max: 256,
    color: '#7C3AED',
  },
];

export const CLOUD_VENDOR_ATTRIBUTES: AttributeSpec[] = [
  {
    key: 'spend',
    label: 'Monthly Cost',
    unit: '$/mo',
    direction: 'lower_is_better',
    min: 200,
    max: 2400,
    color: '#2563EB',
  },
  {
    key: 'uptime',
    label: 'SLA Uptime',
    unit: '%',
    direction: 'higher_is_better',
    min: 99.0,
    max: 99.99,
    color: '#D97706',
  },
  {
    key: 'privacy',
    label: 'Privacy Tier',
    unit: '/5',
    direction: 'higher_is_better',
    min: 1,
    max: 5,
    color: '#0D9488',
  },
];

export const DOMAIN_PRESETS: Record<string, DomainPreset> = {
  hotel_m1: {
    domainId: 'hotel_m1',
    name: 'Hotel Menu M1',
    subtitle: 'Metro Convention District',
    itemNoun: 'conference hotel',
    attributes: HOTEL_ATTRIBUTES,
    options: [
      { id: 'H1', name: 'Civic Plaza Inn', attributes: { cost: 185, stars: 4.0, distance: 14 } },
      {
        id: 'H2',
        name: 'Grand Meridian Hotel',
        attributes: { cost: 245, stars: 4.5, distance: 8 },
      },
      {
        id: 'H3',
        name: 'Station Budget Lodge',
        attributes: { cost: 215, stars: 4.5, distance: 21 },
      },
      {
        id: 'H4',
        name: 'Parkside Boutique Suites',
        attributes: { cost: 90, stars: 2.5, distance: 26 },
      },
      {
        id: 'H5',
        name: 'Congress Center View',
        attributes: { cost: 305, stars: 3.0, distance: 17 },
      },
      {
        id: 'H6',
        name: 'Elmwood Comfort Stay',
        attributes: { cost: 160, stars: 3.0, distance: 7 },
      },
      {
        id: 'H7',
        name: 'Apex Executive Tower',
        attributes: { cost: 195, stars: 3.0, distance: 3 },
      },
      {
        id: 'H8',
        name: 'Midtown Value Hostel',
        attributes: { cost: 375, stars: 5.0, distance: 4 },
      },
    ],
  },
  hotel_m2: {
    domainId: 'hotel_m2',
    name: 'Hotel Menu M2',
    subtitle: 'Harborfront Conference Quarter',
    itemNoun: 'conference hotel',
    attributes: HOTEL_ATTRIBUTES,
    options: [
      {
        id: 'H1',
        name: 'Bayview Heritage Hotel',
        attributes: { cost: 185, stars: 4.0, distance: 13 },
      },
      {
        id: 'H2',
        name: 'Dockside Express Inn',
        attributes: { cost: 90, stars: 2.0, distance: 23 },
      },
      {
        id: 'H3',
        name: 'Waterfront Crown Suites',
        attributes: { cost: 200, stars: 4.5, distance: 20 },
      },
      {
        id: 'H4',
        name: 'Pier 4 Walkable Lodge',
        attributes: { cost: 185, stars: 3.0, distance: 2 },
      },
      {
        id: 'H5',
        name: 'Seabreeze Budget Rooms',
        attributes: { cost: 275, stars: 3.0, distance: 21 },
      },
      {
        id: 'H6',
        name: 'Marina Terrace Hotel',
        attributes: { cost: 145, stars: 2.5, distance: 7 },
      },
      {
        id: 'H7',
        name: 'Lighthouse Luxury Palace',
        attributes: { cost: 235, stars: 4.5, distance: 6 },
      },
      {
        id: 'H8',
        name: 'Old Port Standard Inn',
        attributes: { cost: 345, stars: 5.0, distance: 3 },
      },
    ],
  },
  hotel_m3: {
    domainId: 'hotel_m3',
    name: 'Hotel Menu M3',
    subtitle: 'University Tech Hub',
    itemNoun: 'conference hotel',
    attributes: HOTEL_ATTRIBUTES,
    options: [
      { id: 'H1', name: 'Campus Gate Hotel', attributes: { cost: 110, stars: 2.0, distance: 30 } },
      {
        id: 'H2',
        name: 'Scholar Budget Suites',
        attributes: { cost: 370, stars: 5.0, distance: 3 },
      },
      {
        id: 'H3',
        name: 'Observatory Grand Hotel',
        attributes: { cost: 215, stars: 4.5, distance: 18 },
      },
      {
        id: 'H4',
        name: 'Science Park Residence',
        attributes: { cost: 145, stars: 2.5, distance: 6 },
      },
      {
        id: 'H5',
        name: 'Foundry Boutique Hotel',
        attributes: { cost: 295, stars: 3.0, distance: 17 },
      },
      {
        id: 'H6',
        name: 'Botanical Economy Inn',
        attributes: { cost: 185, stars: 4.0, distance: 15 },
      },
      {
        id: 'H7',
        name: 'Regent Conference Tower',
        attributes: { cost: 205, stars: 3.5, distance: 1 },
      },
      {
        id: 'H8',
        name: 'Westside Transit Lodge',
        attributes: { cost: 250, stars: 4.0, distance: 8 },
      },
    ],
  },
  llm_router: {
    domainId: 'llm_router',
    name: 'LLM Model Router',
    subtitle: '4-Attribute Provider Pool (Cost / Quality / Latency / Context)',
    itemNoun: 'LLM endpoint',
    attributes: LLM_ROUTER_ATTRIBUTES,
    options: [
      {
        id: 'R1',
        name: 'Nova-Balanced 32B',
        attributes: { price: 1.8, quality: 87, latency: 520, context: 128 },
      },
      {
        id: 'R2',
        name: 'Partner-Pro 70B',
        attributes: { price: 4.9, quality: 92, latency: 410, context: 200 },
      },
      {
        id: 'R3',
        name: 'Edge-Flash 8B',
        attributes: { price: 0.35, quality: 74, latency: 210, context: 64 },
      },
      {
        id: 'R4',
        name: 'Frontier-Max',
        attributes: { price: 12.5, quality: 98, latency: 1850, context: 256 },
      },
      {
        id: 'R5',
        name: 'OpenReason-27B',
        attributes: { price: 2.6, quality: 89, latency: 920, context: 128 },
      },
      {
        id: 'R6',
        name: 'Swift-Compact',
        attributes: { price: 1.1, quality: 81, latency: 310, context: 96 },
      },
    ],
  },
  cloud_vendor: {
    domainId: 'cloud_vendor',
    name: 'Cloud Hosting Pool',
    subtitle: '3-Attribute Infra Selection (Spend / SLA / Privacy)',
    itemNoun: 'cloud provider',
    attributes: CLOUD_VENDOR_ATTRIBUTES,
    options: [
      {
        id: 'C1',
        name: 'SovereignEU BareMetal',
        attributes: { spend: 680, uptime: 99.65, privacy: 5.0 },
      },
      {
        id: 'C2',
        name: 'HyperScale Partner Cloud',
        attributes: { spend: 1180, uptime: 99.95, privacy: 4.2 },
      },
      {
        id: 'C3',
        name: 'IndieVPS Cluster',
        attributes: { spend: 340, uptime: 99.2, privacy: 4.0 },
      },
      {
        id: 'C4',
        name: 'Enterprise Shield Gov',
        attributes: { spend: 1950, uptime: 99.98, privacy: 5.0 },
      },
      {
        id: 'C5',
        name: 'FlexNode Managed',
        attributes: { spend: 820, uptime: 99.8, privacy: 3.5 },
      },
    ],
  },
};

export const DEFAULT_SCHEMA: AttributeSpec[] = HOTEL_ATTRIBUTES;

export const CUSTOM_STARTER_ATTRIBUTES: AttributeSpec[] = [
  {
    key: 'attr_1',
    label: 'Cost',
    unit: '',
    direction: 'lower_is_better',
    min: 0,
    max: 100,
    color: '#2563EB',
  },
  {
    key: 'attr_2',
    label: 'Quality',
    unit: '',
    direction: 'higher_is_better',
    min: 0,
    max: 100,
    color: '#D97706',
  },
];

/**
 * Generates a guaranteed-unique option ID (e.g. O1, O2 or R6, R7) that never collides
 * after deleting & re-adding rows.
 */
export function nextUniqueOptionId(options: OptionItem[], fallbackPrefix = 'O'): string {
  const existing = new Set(options.map((o) => o.id));
  const prefix =
    options.length > 0 ? options[0].id.replace(/\d+$/, '') || fallbackPrefix : fallbackPrefix;

  let maxNum = 0;
  for (const opt of options) {
    const m = opt.id.match(/(\d+)$/);
    if (m) {
      const n = Number(m[1]);
      if (Number.isFinite(n) && n > maxNum) maxNum = n;
    }
  }

  let nextNum = maxNum + 1;
  while (existing.has(`${prefix}${nextNum}`)) {
    nextNum += 1;
  }
  return `${prefix}${nextNum}`;
}

/**
 * Generates a guaranteed-unique attribute key (attr_1, attr_2, ...) that never collides
 * after deleting & re-adding custom attributes.
 */
export function nextUniqueAttributeKey(attributes: AttributeSpec[]): string {
  const existing = new Set(attributes.map((a) => a.key));
  let maxNum = 0;
  for (const a of attributes) {
    const m = a.key.match(/^attr_(\d+)$/);
    if (m) {
      const n = Number(m[1]);
      if (Number.isFinite(n) && n > maxNum) maxNum = n;
    }
  }
  let nextNum = Math.max(attributes.length + 1, maxNum + 1);
  while (existing.has(`attr_${nextNum}`)) {
    nextNum += 1;
  }
  return `attr_${nextNum}`;
}
