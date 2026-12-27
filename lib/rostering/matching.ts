// The weighted matching of a day (docs/tervek/beosztas-keszito.md, "A beosztás
// elkészítése"): the Hungarian method on a rows × columns cost table. Pure and
// deterministic: the same table always gives the same matching.

/**
 * For each row the column it gets, or null when leaving it empty is cheaper or
 * nothing fits. `null` in the table: the pair may not be. The sum of the costs
 * (`empty` for a row left out) is the smallest possible.
 */
export function cheapestMatching(costs: readonly (readonly (number | null)[])[], empty: number): (number | null)[] {
  const rows = costs.length;
  if (rows === 0) return [];
  const real = costs[0].length;
  // A column of its own for every row means "left empty".
  const columns = real + rows;
  const cost = (row: number, column: number) => (column < real ? (costs[row][column] ?? Infinity) : column - real === row ? empty : Infinity);

  const rowPotential = new Array<number>(rows + 1).fill(0);
  const columnPotential = new Array<number>(columns + 1).fill(0);
  /** The row of each column; 0 is none (both are counted from 1). */
  const rowOf = new Array<number>(columns + 1).fill(0);
  for (let row = 1; row <= rows; row++) {
    rowOf[0] = row;
    const way = new Array<number>(columns + 1).fill(0);
    const slack = new Array<number>(columns + 1).fill(Infinity);
    const used = new Array<boolean>(columns + 1).fill(false);
    let at = 0;
    do {
      used[at] = true;
      const current = rowOf[at];
      let delta = Infinity;
      let next = 0;
      for (let column = 1; column <= columns; column++) {
        if (used[column]) continue;
        const reduced = cost(current - 1, column - 1) - rowPotential[current] - columnPotential[column];
        if (reduced < slack[column]) {
          slack[column] = reduced;
          way[column] = at;
        }
        if (slack[column] < delta) {
          delta = slack[column];
          next = column;
        }
      }
      for (let column = 0; column <= columns; column++) {
        if (used[column]) {
          rowPotential[rowOf[column]] += delta;
          columnPotential[column] -= delta;
        } else {
          slack[column] -= delta;
        }
      }
      at = next;
    } while (rowOf[at] !== 0);
    do {
      const previous = way[at];
      rowOf[at] = rowOf[previous];
      at = previous;
    } while (at !== 0);
  }

  const result = new Array<number | null>(rows).fill(null);
  for (let column = 1; column <= real; column++) if (rowOf[column] > 0) result[rowOf[column] - 1] = column - 1;
  return result;
}
