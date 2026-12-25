/** How far along a side a corner's scrollwork runs, in the frame's units. */
export const REACH: number;
/** How deep its bars are, in the frame's units. */
export const DEPTH: number;
export interface FrameColours { ink: string; gold: string; stone: string; paper: string }
/** The frame's own colours. */
export const COLOURS: FrameColours;
/** An ornate frame round a box, its outer edge on the box's own, as SVG elements to put in an <svg>.
 *  `size` is how big a unit is (default 1); a box too small for the corners gets a smaller frame. */
export function ornateFrame(width: number, height: number, options?: { size?: number; colours?: Partial<FrameColours> }): string;
