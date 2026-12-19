// State of the drawn copper run for the WebGL scene. p: repair progress, 0 leaking, 1 dry.
// Joint 1 (repair.frag JP) is the leaking one; the other eight joints and all ten parts stay old.
export const JOINTS = 9;
export const PARTS = 10;

export function jointStates(p: number) {
  return Array.from({ length: JOINTS }, (_, j) => (j === 1 ? p : 0));
}
export function partStates() {
  return new Array(PARTS).fill(0);
}
