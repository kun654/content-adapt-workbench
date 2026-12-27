import type { ConnectorPlatformId } from "./adapters/common/types.ts";

export function createPlatformSerializer(): <T>(
  platform: ConnectorPlatformId,
  task: () => Promise<T>,
) => Promise<T> {
  const chains = new Map<ConnectorPlatformId, Promise<unknown>>();
  return function runExclusive<T>(
    platform: ConnectorPlatformId,
    task: () => Promise<T>,
  ): Promise<T> {
    const previous = chains.get(platform) ?? Promise.resolve();
    const next = previous.then(task, task);
    chains.set(
      platform,
      next.catch(() => undefined),
    );
    return next;
  };
}
