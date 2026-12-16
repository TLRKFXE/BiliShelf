export type StorageAreaLike = {
  get: (keys: string[] | string) => Promise<Record<string, unknown>>;
  set: (items: Record<string, unknown>) => Promise<void>;
  remove: (keys: string[] | string) => Promise<void>;
};

export function invokeExtensionApi<T = unknown>(
  target: unknown,
  method: string,
  args?: unknown[],
): Promise<T>;

export function promisifyStorageArea(
  rawArea: unknown,
): StorageAreaLike | undefined;

export function getExtensionStorageArea(): StorageAreaLike | undefined;
