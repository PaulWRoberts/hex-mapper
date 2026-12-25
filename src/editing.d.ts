import type { Bounds, Grid, Hex } from './grid.js';
export type { Bounds } from './grid.js';
import type { HexMap, Look, PlaceKind, RouteKind } from './index.js';

/** The marks of a map being edited, oldest first. */
export type Shape =
  | { id: string; kind: 'hex'; hex: string; look: Look }
  | { id: string; kind: 'route'; what: RouteKind; hexes: string[] }
  | { id: string; kind: 'place'; hex: string; what: PlaceKind; name?: string }
  | { id: string; kind: 'hex_label'; hex: string; text: string }
  | { id: string; kind: 'here'; hex: string };

/** A route being laid: its hexes so far. */
export interface Laying { what: RouteKind; hexes: string[] }
/** A brush's drag: the hex it is on, and every hex it has covered. */
export interface Stroke { at: string; hexes: string[] }

/** The shapes as drawHexMap takes them, with a route being laid among them. */
export function records(grid: Grid, shapes: Shape[], laying?: Laying | null): Required<HexMap>;
/** Every hex a shape names. */
export function hexesOf(shape: { kind: string; hex?: string; hexes?: string[] }): string[];
/** The hexes in sight: the whole of a grid's frame or of a small grid, else a window round what is
 *  drawn. Pass the last answer's `bounds` as `kept` and it holds still while
 *  the marks stay inside it. Pass an earlier answer's `need` as `was`, once
 *  something is erased, and the sides it held out come back in. */
export function sightOf(
  grid: Grid,
  shapes: { kind: string; hex?: string; hexes?: string[] }[],
  focus?: string | null,
  options?: { kept?: Bounds | null; was?: Bounds | null; cols?: number; rows?: number; margin?: number; grow?: number; whole?: number; most?: number },
): { bounds: Bounds; hexes: Hex[]; need: Bounds | null };
/** Whether two hexes are next to each other on the grid. */
export function adjacent(grid: Grid, a: string, b: string): boolean;
/** A tap on `hex` while laying a route. `done` is the finished route, and
 *  `refused` a line saying why nothing was laid ('' when something was). */
export function layRoute(grid: Grid, laying: Laying, hex: string, most?: number): { laying: Laying; done: Laying | null; refused: string };
/** A drag through `hex` while tracing a route, filling in hexes skipped. */
export function traceRoute(grid: Grid, laying: Laying, hex: string, most?: number): { laying: Laying; refused: string };
/** The hexes a brush covers on `hex`: those within `reach` steps, on the map. */
export function brushOver(grid: Grid, hex: string, reach?: number): string[];
/** A drag through `hex` with a brush, filling in hexes skipped. Start with null. */
export function brushStroke(grid: Grid, stroke: Stroke | null, hex: string, reach?: number): Stroke | null;
/** The id of the topmost shape on `hex`, for an eraser, or ''. */
export function eraseAt(shapes: Shape[], hex: string): string;
/** The shape a new one of `kind` on `hex` takes the place of, or null. */
export function replaced(shapes: Shape[], kind: Shape['kind'], hex: string): Shape | null;
/** Whether marking `shape` in place of `old` would change nothing. */
export function sameMark(old: Shape | null | undefined, shape: Shape): boolean;

/** Plain English words for a toolbar. */
export const LOOK_NAMES: Record<Look, string>;
export const ROUTE_NAMES: Record<RouteKind, string>;
export const PLACE_NAMES: Record<PlaceKind, string>;
