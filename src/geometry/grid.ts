/** Piece-count targets the player can choose from (spec §3.1). */
export const PIECE_TARGETS = [50, 100, 150, 200, 250, 300] as const;

export interface Grid {
  cols: number;
  rows: number;
}

/** Fit a grid of near-square pieces to an image of aspect ratio w / h. */
export function gridFor(target: number, aspect: number): Grid {
  const cols = Math.max(2, Math.round(Math.sqrt(target * aspect)));
  const rows = Math.max(2, Math.round(target / cols));
  return { cols, rows };
}

export function pieceCount(g: Grid): number {
  return g.cols * g.rows;
}
