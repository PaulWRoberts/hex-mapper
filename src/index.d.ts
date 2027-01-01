import type { Grid, Hex, Point } from './grid.js';

export type { Bounds, FlatDirection, Grid, Hex, Point, PointyDirection, Scheme } from './grid.js';
export { hexLine, label, neighbours, onGrid, parseLabel } from './grid.js';

/** What a hex can be drawn as. */
export type Look =
  | 'clear' | 'grass' | 'fields' | 'forest' | 'dense_forest' | 'open_forest' | 'pine_forest' | 'thorny_forest'
  | 'fungal_forest' | 'boggy_forest' | 'craggy_forest' | 'hilly_forest' | 'jungle' | 'hills' | 'broken'
  | 'mountains' | 'volcano' | 'desert' | 'ice' | 'swamp' | 'bog' | 'water' | 'city';
export type RouteKind = 'river' | 'road' | 'track';
export type PlaceKind =
  | 'city' | 'town' | 'village' | 'hamlet' | 'inn' | 'stronghold' | 'ruin' | 'lair'
  | 'bridge' | 'waterfall' | 'mark';
export type StyleId = 'classic-atlas' | 'fairytale-forest' | 'pen-and-ink' | 'modern-setting';
export type FontKind = 'place' | 'label' | 'number';

/** A spot in a hex: how far across and down from its centre, in hundredths
 *  of the hex's size (centre to corner), up to 200 each way. */
export type Offset = [across: number, down: number];
/** A spot on the map. */
export interface Spot { hex: string; at?: Offset }
/** Which side of its icon or shore a name stands. Left out, the map picks. */
export type Side = 'left' | 'right' | 'above' | 'below';

/** Hexes are named by their printed number throughout, such as '0805'. */
export interface HexRecord { hex: string; look: Look }
export interface RouteRecord {
  /** Seeds the line's bends; the hexes do when it is left out. */
  id?: string;
  /** A standard kind, or one of `extend`'s. */
  kind: RouteKind | (string & {});
  /** Two hexes or more, each next to the one before. */
  hexes: string[];
  /** The spots the line runs through in each hex, in the order of `hexes`; through its centre where there are none.
   *  A line with bends may lie in one hex. */
  bends?: Offset[][] | null;
  /** The ends that run on off the paper. */
  off?: 'start' | 'end' | 'both';
  /** Printed along the line, where there is a run long and straight enough. */
  name?: string;
}
export interface PlaceRecord {
  id?: string; hex: string; kind: PlaceKind | (string & {}); name?: string;
  /** Where in the hex it stands. With `detail: 'fine'` a hex may have several places. */
  at?: Offset;
  side?: Side;
  /** Keep the name off the map. */
  quiet?: boolean;
}
export interface LabelRecord {
  id?: string; hex: string; text: string; at?: Offset;
  /** Lettered as the name of a water. */
  what?: 'water';
}
export interface LakeRecord {
  id?: string; hex: string;
  /** The shore, as 3 spots or more from the centre of `hex`. */
  points: Offset[];
  name?: string; side?: Side;
}

export interface HexMap {
  grid: Grid;
  /** One record a hex; the last for a hex wins. */
  hexes?: HexRecord[];
  routes?: RouteRecord[];
  places?: PlaceRecord[];
  labels?: LabelRecord[];
  /** Waters drawn by their own shore, over the hexes' ground. */
  lakes?: LakeRecord[];
  /** The hex marked "we are here?". */
  here?: string | null;
  /** 'fine': small icons at their own spots, and names that keep out of each other's way. */
  detail?: 'fine';
  /** 'bare': plain paper past the map's edge, where terrain is otherwise drawn on. */
  edge?: 'bare';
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

/** A kind of place of your own. */
export interface AddedPlace {
  /** SVG path data, in a box about -10 to 10 each way with its foot at 6. */
  path: string;
  /** Filled even in a style that draws its icons in outline. */
  solid?: boolean;
  /** Half its width, for its name to stand clear of. Default 10. */
  half?: number;
  /** Its colour, in place of the style's ink. */
  fill?: string;
  /** A light round it. */
  glow?: { colour: string; width?: number; opacity?: number };
  /** What is different in a style. */
  styles?: Partial<Record<StyleId, Partial<Omit<AddedPlace, 'styles'>>>>;
}
/** A kind of line of your own. */
export interface AddedRoute {
  colour: string;
  /** Times a hex's size (centre to corner). Default 0.06. */
  width?: number;
  opacity?: number;
  /** Dash and gap lengths, times a hex's size. */
  dash?: number[];
  /** It lies over the map rather than on the ground, as a border does: its name stands on it, and other names may cross it. */
  overlay?: boolean;
  /** What is different in a style. */
  styles?: Partial<Record<StyleId, Partial<Omit<AddedRoute, 'styles'>>>>;
}
/** Kinds of your own, by the `kind` records give them. */
export interface Extend { places?: Record<string, AddedPlace>; routes?: Record<string, AddedRoute> }

export interface DrawOptions {
  /** Kinds of place and line beyond the standard ones. */
  extend?: Extend;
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
  /** The spot at a point in the drawing. Past the map's edge it belongs to the nearest hex. */
  spotAt(x: number, y: number): Required<Spot>;
  /** Where a spot is in the drawing. */
  point(spot: Spot): Point;
  /** What is drawn within `reach` of a point, `d` from it: places first, then labels, routes and lakes. */
  thingsAt(x: number, y: number, reach?: number): { kind: 'place' | 'label' | 'route' | 'lake'; id?: string; d: number }[];
  /** The ids of the routes too short to print their name along. */
  unprinted: string[];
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

/** A place's icon on its own, as an SVG element, for a key or a picker. */
export function placeIcon(kind: PlaceKind | (string & {}), options?: { style?: StyleId; size?: number; extend?: Extend }): string;

/** The line through `centres`: smooth through each, meandering by up to
 *  `amp` between them. */
export function routeLine(centres: Point[], options?: { amp?: number; wiggles?: number; seed?: string; steps?: number }): Point[];
/** The hexes two or more routes pass through, with how many do. */
export function junctions(routes: Pick<RouteRecord, 'hexes'>[]): Record<string, number>;
