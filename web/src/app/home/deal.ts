/** The same order for everyone: a hash of each key decides where it goes. */
export function hash(text: string): number {
  let a = 0xdeadbeef;
  let b = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    a = Math.imul(a ^ c, 2654435761);
    b = Math.imul(b ^ c, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return 4294967296 * (2097151 & b) + (a >>> 0);
}

export function shuffled<T>(items: readonly T[], key: (item: T) => string): T[] {
  return items
    .map((item) => ({ item, at: hash(key(item)) }))
    .sort((a, b) => a.at - b.at)
    .map((x) => x.item);
}

/** Always 0 to `size - 1`, also for days before the first one. */
export function wrap(n: number, size: number): number {
  return ((n % size) + size) % size;
}
