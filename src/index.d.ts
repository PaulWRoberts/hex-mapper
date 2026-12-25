import type { Grid, Hex, Point } from './grid.js';

export type { Bounds, FlatDirection, Grid, Hex, Point, PointyDirection, Scheme } from './grid.js';
export { hexLine, label, neighbours, onGrid, parseLabel } from './grid.js';

/** What a hex can be drawn as. */
export type Look =
  | 'clear' | 'grass' | 'fields' | 'forest' | 'dense_forest' | 'open_forest' | 'pine_forest' | 'thorny_forest'
  | 'fungal_forest' | 'boggy_forest' | 'craggy_forest' | 'hilly_forest' | 'jungle' | 'hills' | 'broken'
  | 'mountains' | 'volcano' | 'desert' | 'ice' | 'swamp' | 'bog' | 'water' | 'city';
export type RouteKind = 'river' | 'road' | 'track';
export type PlaceKind = 'town' | 'village' | 'ruin' | 'lair' | 'stronghold' | 'mark';
export type StyleId = 'classic-atlas' | 'fairytale-forest' | 'pen-and-ink' | 'modern-setting';
export type FontKind = 'place' | 'label' | 'number';

/** Hexes are named by their printed number throughout, such as '0805'. */
export interface HexRecord { hex: string; look: Look }
export interface RouteRecord {
  /** Seeds the line's bends; the hexes do when it is left out. */
  id?: string;
  kind: RouteKind;
  /** Two hexes or more, each next to the one before. */
  hexes: string[];
}
export interface PlaceRecord { id?: string; hex: string; kind: PlaceKind; name?: string }
export interface LabelRecord { id?: string; hex: string; text: string }

export interface HexMap {
  grid: Grid;
  /** One record a hex; the last for a hex wins. */
  hexes?: HexRecord[];
  routes?: RouteRecord[];
  places?: PlaceRecord[];
  labels?: LabelRecord[];
  /** The hex marked "we are here?". */
  here?: string | null;
}

/** A tiling picture, laid over the style's flat colour. */
export interface Texture {
  /** Where the picture is: a URL or a data URI. */
  href: string;
  /** How many times a hex's size (centre to corner) one tile spans. Default 12. */
  size?: number;
  /** How strongly it shows over the flat colour, 0 to 1. Default 1. */
  opacity?: number;
}
export type TextureKind = 'paper' | 'wood';

export interface DrawOptions {
  /** Default 'classic-atlas', which also draws any id it doesn't know. */
  style?: StyleId;
  /** A hex's centre to corner, in pixels. Default 40. */
  size?: number;
  /** The margin round the hexes, in pixels. Default 0.6 of `size`; 0.95 in
   *  Modern Setting, whose frame stands in it (none is drawn under 0.7). */
  pad?: number;
  /** The same map and seed always draw the same picture. */
  seed?: string;
  /** Print each hex's number. Default true. */
  numbers?: boolean;
  /** Give each map on one page its own, so their SVG ids don't clash. */
  id?: string;
  /** The hexes to draw. Default: the grid's frame, the whole grid up to 400 hexes, else a
   *  window round `here` or the first hex. */
  window?: Hex[];
  /** CSS font families in place of the style's own. */
  fonts?: Partial<Record<FontKind, string>>;
  /** Pictures for the paper and the woods' leaves, in place of the ones the
   *  style makes itself. Only Fairytale Forest takes them. */
  textures?: Partial<Record<TextureKind, Texture>>;
}

export interface DrawnMap {
  /** The picture: a complete <svg> element. */
  svg: string;
  width: number;
  height: number;
  /** The style it was drawn in. */
  style: StyleId;
  /** Where a hex's centre is in the drawing, in SVG units. */
  centre(hex: string | Hex): Point;
  /** The number of the drawn hex at a point in the drawing, or null. */
  hexAt(x: number, y: number): string | null;
}

export const LOOKS: Look[];
export const ROUTES: RouteKind[];
export const PLACES: PlaceKind[];
export const FONTS: FontKind[];
export const TEXTURES: TextureKind[];
/** The styles, by id: read `name` for a menu. */
export const STYLES: Record<StyleId, { readonly id: StyleId; readonly name: string }>;

/** Draw a map as SVG. */
export function drawHexMap(map: HexMap, options?: DrawOptions): DrawnMap;

/** The line through `centres`: smooth through each, meandering by up to
 *  `amp` between them. */
export function routeLine(centres: Point[], options?: { amp?: number; wiggles?: number; seed?: string; steps?: number }): Point[];
/** The hexes two or more routes pass through, with how many do. */
export function junctions(routes: Pick<RouteRecord, 'hexes'>[]): Record<string, number>;
