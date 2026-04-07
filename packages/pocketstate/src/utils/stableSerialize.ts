function serialize(value: unknown, seen: WeakSet<object>): string {
  if (value === null) {
    return "null";
  }

  const type = typeof value;

  if (type === "string") {
    return JSON.stringify(value);
  }

  if (type === "number" || type === "boolean") {
    return String(value);
  }

  if (type === "undefined") {
    return "undefined";
  }

  if (type === "bigint") {
    return `{"$bigint":"${String(value)}"}`;
  }

  if (type === "function" || type === "symbol") {
    return JSON.stringify(String(value));
  }

  if (value instanceof Date) {
    return `{"$date":${JSON.stringify(value.toISOString())}}`;
  }

  if (Array.isArray(value)) {
    return `[${value.map((entry) => serialize(entry, seen)).join(",")}]`;
  }

  if (typeof value === "object") {
    if (seen.has(value)) {
      throw new Error("PocketState state must not contain circular references.");
    }

    seen.add(value);

    const entries = Object.keys(value as Record<string, unknown>)
      .sort()
      .map((key) => {
        const record = value as Record<string, unknown>;
        return `${JSON.stringify(key)}:${serialize(record[key], seen)}`;
      });

    seen.delete(value);
    return `{${entries.join(",")}}`;
  }

  return JSON.stringify(value);
}

export function stableSerialize(value: unknown): string {
  return serialize(value, new WeakSet<object>());
}
