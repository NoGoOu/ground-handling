// A long calculation in small steps: a month takes seconds, and the server
// answers others meanwhile.

export type Steps<T> = Generator<undefined, T>;

/** All the steps at once. */
export function finish<T>(steps: Steps<T>): T {
  for (;;) {
    const next = steps.next();
    if (next.done) return next.value;
  }
}

/** The steps one by one; between two whoever waits gets their turn. */
export async function inSteps<T>(steps: Steps<T>): Promise<T> {
  for (;;) {
    const next = steps.next();
    if (next.done) return next.value;
    await new Promise((resolve) => setImmediate(resolve));
  }
}
