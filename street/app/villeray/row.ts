/** A growing list of single-precision numbers, for shapes too long for a plain array. */
export class Row {
  length = 0;
  private held = new Float32Array(64);
  push(...numbers: number[]) {
    if (this.length + numbers.length > this.held.length) {
      const held = new Float32Array(2 * this.held.length + numbers.length);
      held.set(this.held);
      this.held = held;
    }
    for (let i = 0; i < numbers.length; i++)
      this.held[this.length++] = numbers[i];
  }
  at(i: number) {
    return this.held[i];
  }
  /** A copy of the numbers that wastes no room. */
  numbers() {
    return this.held.slice(0, this.length);
  }
}
