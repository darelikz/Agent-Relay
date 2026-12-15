export class StateStore<State> {
  private queue: Promise<unknown> = Promise.resolve();

  constructor(
    private state: State,
    private readonly persist: (state: State) => Promise<void>,
    private readonly publish: (state: State, previous: State) => void = () => {},
  ) {}

  snapshot(): State {
    return structuredClone(this.state);
  }

  replace(state: State): void {
    this.state = structuredClone(state);
  }

  run<Result>(operation: (draft: State) => Promise<Result>): Promise<Result> {
    const result = this.queue.then(() => operation(this.snapshot()));
    this.queue = result.catch(() => {});
    return result;
  }

  async commit(draft: State): Promise<void> {
    const snapshot = structuredClone(draft);
    await this.persist(snapshot);
    const previous = this.state;
    this.state = snapshot;
    this.publish(snapshot, previous);
  }
}
