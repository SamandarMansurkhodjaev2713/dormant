export type SeedName =
  | 'agrostemma'
  | 'papaver'
  | 'lathyrus'
  | 'triticum'
  | 'campanula'
  | 'adonis'
  | 'linum'
  | 'centaurea'
  | 'faba'
  | 'silene'
  | 'fagopyrum'
  | 'malva';
export type LeafKind =
  'linear' | 'pinnate' | 'pair' | 'grass' | 'ovate' | 'feather' | 'lance' | 'heart' | 'palm';
export type FlowerKind =
  'cockle' | 'cup' | 'poppy' | 'pea' | 'ear' | 'bell' | 'adonis' | 'daisy' | 'cluster';

export interface Accession {
  readonly id: string;
  readonly seed: SeedName;
  readonly latin: string;
  readonly year: number;
  /** Share of seeds that woke at the last test, per cent. */
  readonly viable: number;
  /** True length of one seed, mm. */
  readonly size: number;
  readonly cotyledon: 'oval' | 'thin' | 'none' | 'round';
  readonly leaf: LeafKind;
  readonly opposite: boolean;
  readonly flower: FlowerKind;
  /** The one colour on the sheet. */
  readonly pigment: string;
  /** Height of the drawing in sheet units. */
  readonly height: number;
  readonly state: 'free' | 'kept' | 'waking';
  readonly keeper: string;
}

const row = (
  id: string,
  seed: SeedName,
  latin: string,
  year: number,
  viable: number,
  size: number,
  cotyledon: Accession['cotyledon'],
  leaf: LeafKind,
  flower: FlowerKind,
  pigment: string,
  height: number,
  state: Accession['state'] = 'free',
  keeper = '',
): Accession => ({
  id,
  seed,
  latin,
  year,
  viable,
  size,
  cotyledon,
  leaf,
  opposite: leaf === 'linear' || seed === 'silene',
  flower,
  pigment,
  height,
  state,
  keeper,
});

export const ACCESSIONS: readonly Accession[] = [
  row(
    '04417',
    'agrostemma',
    'Agrostemma githago',
    1987,
    92,
    3.5,
    'oval',
    'linear',
    'cockle',
    '#b0246f',
    255,
  ),
  row(
    '02208',
    'papaver',
    'Papaver argemone',
    1974,
    71,
    0.9,
    'thin',
    'pinnate',
    'poppy',
    '#c4341c',
    220,
    'kept',
    'M.O.',
  ),
  row('05131', 'lathyrus', 'Lathyrus sativus', 1993, 88, 6, 'none', 'pair', 'pea', '#3b5ba5', 230),
  row(
    '01762',
    'triticum',
    'Triticum monococcum',
    1969,
    64,
    7.4,
    'none',
    'grass',
    'ear',
    '#a0701a',
    290,
    'waking',
    'L.B.',
  ),
  row(
    '03390',
    'campanula',
    'Campanula patula',
    1990,
    83,
    0.6,
    'oval',
    'ovate',
    'bell',
    '#6a4a9c',
    240,
  ),
  row(
    '06024',
    'adonis',
    'Adonis annua',
    1998,
    79,
    3.6,
    'thin',
    'feather',
    'adonis',
    '#b8202c',
    200,
    'kept',
    'J.K.',
  ),
  row(
    '00871',
    'linum',
    'Linum usitatissimum',
    1962,
    58,
    4.7,
    'oval',
    'lance',
    'cup',
    '#3f70b4',
    280,
  ),
  row(
    '07215',
    'centaurea',
    'Centaurea cyanus',
    2003,
    90,
    3.5,
    'oval',
    'lance',
    'daisy',
    '#2f56a8',
    270,
    'kept',
    'S.R.',
  ),
  row('04902', 'faba', 'Vicia faba', 1981, 85, 7.2, 'none', 'pair', 'pea', '#8a2b4f', 250),
  row(
    '02947',
    'silene',
    'Silene conica',
    1978,
    67,
    0.9,
    'oval',
    'lance',
    'cup',
    '#c25a7c',
    190,
    'waking',
    'A.P.',
  ),
  row(
    '08160',
    'fagopyrum',
    'Fagopyrum esculentum',
    2008,
    94,
    5.5,
    'round',
    'heart',
    'cluster',
    '#c76a86',
    240,
  ),
  row(
    '05588',
    'malva',
    'Malva moschata',
    1995,
    81,
    2.2,
    'round',
    'palm',
    'cup',
    '#b8568c',
    235,
    'kept',
    'N.T.',
  ),
];

export const FIRST = ACCESSIONS[0] as Accession;
export const accession = (id: string | null | undefined): Accession =>
  ACCESSIONS.find((a) => a.id === id) ?? FIRST;
