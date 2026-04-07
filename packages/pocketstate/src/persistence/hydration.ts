import type { PersistedSnapshot } from "../types/public";

export interface HydrationResult<T> {
  state: T;
  fromStorage: boolean;
  migrated: boolean;
  shouldPersist: boolean;
}

function isSnapshotLike<T>(
  value: PersistedSnapshot<T> | undefined
): value is PersistedSnapshot<T> {
  return (
    typeof value === "object" &&
    value !== null &&
    "state" in value &&
    "version" in value &&
    typeof value.version === "number"
  );
}

export function hydratePersistedState<T>(
  initial: T,
  snapshot: PersistedSnapshot<T> | undefined,
  targetVersion: number,
  migrate?: (storedState: unknown, fromVersion: number) => T
): HydrationResult<T> {
  if (!isSnapshotLike(snapshot)) {
    return {
      state: initial,
      fromStorage: false,
      migrated: false,
      shouldPersist: false
    };
  }

  if (snapshot.version === targetVersion) {
    return {
      state: snapshot.state,
      fromStorage: true,
      migrated: false,
      shouldPersist: false
    };
  }

  if (migrate) {
    return {
      state: migrate(snapshot.state, snapshot.version),
      fromStorage: true,
      migrated: true,
      shouldPersist: true
    };
  }

  return {
    state: initial,
    fromStorage: false,
    migrated: false,
    shouldPersist: false
  };
}
