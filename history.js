// Keep recent gestures at full resolution and thin older replay steps.
export class TrayHistory {
  #past = [];
  #future = [];
  get length() {
    return this.#past.length;
  }
  get canRedo() {
    return this.#future.length > 0;
  }
  at(index) {
    return this.#past[index];
  }
  reset(snapshot) {
    this.#past = [];
    this.record(snapshot);
  }
  record(snapshot) {
    this.#future = [];
    this.#past.push(snapshot);
    if (this.length > 160)
      this.#past = this.#past.filter((_, i) => i % 2 === 0 || i > 80);
  }
  undo() {
    if (this.length < 2) return;
    this.#future.push(this.#past.pop());
    return this.at(this.length - 1);
  }
  redo() {
    if (!this.canRedo) return;
    const snapshot = this.#future.pop();
    this.#past.push(snapshot);
    return snapshot;
  }
}
