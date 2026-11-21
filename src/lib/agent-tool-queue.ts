/** Serialize calls that observe or mutate the same working tree. */
export function createAgentToolQueue() {
  let tail: Promise<unknown> = Promise.resolve();
  return function enqueue<T>(execute: () => Promise<T>): Promise<T> {
    const result = tail.then(execute);
    tail = result.catch(() => undefined);
    return result;
  };
}
