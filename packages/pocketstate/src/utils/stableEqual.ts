import { stableSerialize } from "./stableSerialize";

export function stableEqual(left: unknown, right: unknown): boolean {
  return stableSerialize(left) === stableSerialize(right);
}
