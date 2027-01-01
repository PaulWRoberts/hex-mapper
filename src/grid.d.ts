/** A hex as [col, row], the way the map prints it. */
export type Hex = [col: number, row: number];
export type Point = [x: number, y: number];
/** How a hex's number is printed: '0704' or '07.04'. */
export type Scheme = 'ccrr' | 'cc.rr';
export type FlatDirection = 'N' | 'NE' | 'SE' | 'S' | 'SW' | 'NW';
export type PointyDirection = 'NE' | 'E' | 'SE' | 'SW' | 'W' | 'NW';

/** A first and last column, then a first and last row. */
export type Bounds = [firstCol: number, lastCol: number, firstRow: number, lastRow: number];

export interface Grid {
  /** Which way the hexes sit: a flat side up, or a point. */
  orientation: 'flat' | 'pointy';
  /** Which columns (flat) or rows (pointy) sit half a hex further along. */
  shifted: 'even' | 'odd';
  cols: number;
  rows: number;
  /** The first column's and row's number. Default 1. */
  first?: number;
  /** Default 'ccrr'. */
  scheme?: Scheme;
  /** The part of the grid the map is: its first and last column, then its
   *  first and last row, numbered as the whole grid is. Default: all of it. */
  frame?: Bounds | null;
}

/** Printed [col, row] to axial [q, r]. */
export function toAxial(grid: Grid, hex: Hex): [q: number, r: number];
/** Axial [q, r] to printed [col, row]. */
export function fromAxial(grid: Grid, axial: [q: number, r: number]): Hex;
/** Whether a hex is on the map: inside the grid's numbered bounds, and its frame. */
export function onGrid(grid: Grid, hex: Hex): boolean;
/** Where a hex's centre lies, in units of a hex's centre to corner. */
export function centre(grid: Grid, hex: Hex): Point;
/** The six corners of a hex, in the same units. */
export function corners(grid: Grid, hex: Hex): Point[];
/** The hex whose area holds the point (same units), on the grid or not. */
export function hexAt(grid: Grid, x: number, y: number): Hex;
/** The hex on the map nearest a point: the one it is in, or past the map's edge the one beside it. */
export function nearestHex(grid: Grid, x: number, y: number): Hex;
/** The hexes a straight line from `a` to `b` passes through, `a` left out
 *  and `b` last. `side` picks which way a line along hexes' edges goes. */
export function hexLine(grid: Grid, a: Hex, b: Hex, side?: 1 | -1): Hex[];
/** The hexes around one, on the grid, in compass order. */
export function neighbours(grid: Grid, hex: Hex): [direction: FlatDirection | PointyDirection, hex: Hex][];
/** How the map prints a hex's number. */
export function label(hex: Hex, scheme?: Scheme): string;
/** The hex a printed number names, or null. */
export function parseLabel(text: string | null | undefined, scheme?: Scheme): Hex | null;
/** Every hex from the first column and row to the last, a column at a time. */
export function hexesIn(bounds: Bounds): Hex[];
/** The hexes to draw: all of the grid's frame, or of a grid up to `whole` hexes, else a window of
 *  `cols` by `rows` around `at`, kept inside the grid. */
export function windowOf(grid: Grid, at: Hex | null, options?: { cols?: number; rows?: number; whole?: number }): Hex[];
