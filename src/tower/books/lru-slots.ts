/**
 * Sabit sayıda yer: dolunca en uzun süredir kullanılmayan kayıt yerini bırakır. Ekrandaki katın kayıtları
 * sabitlenir, hiçbir zaman bırakılmaz.
 */
export class LruSlots<K> {
  /** Map ekleme sırasını korur; en baştaki en eskidir. */
  private readonly slots = new Map<K, number>();
  private readonly free: number[];
  private pinned: ReadonlySet<K> = new Set();

  constructor(readonly capacity: number, private readonly onEvict: (key: K, slot: number) => void = () => undefined) {
    this.free = Array.from({ length: capacity }, (_, i) => capacity - 1 - i);
  }

  get size() {
    return this.slots.size;
  }

  pin(keys: Iterable<K>) {
    this.pinned = new Set(keys);
  }

  get(key: K): number | null {
    return this.slots.get(key) ?? null;
  }

  /** Kaydın yerini verir; yeni kayıtsa gerekirse en eskiyi çıkarır. Bütün yerler sabitliyse null. */
  acquire(key: K): { slot: number; isNew: boolean } | null {
    const held = this.slots.get(key);
    if (held !== undefined) {
      this.slots.delete(key);
      this.slots.set(key, held);
      return { slot: held, isNew: false };
    }
    if (this.free.length === 0) {
      const oldest = [...this.slots.keys()].find((other) => !this.pinned.has(other));
      if (oldest === undefined) return null;
      this.release(oldest);
    }
    const slot = this.free.pop()!;
    this.slots.set(key, slot);
    return { slot, isNew: true };
  }

  release(key: K) {
    const slot = this.slots.get(key);
    if (slot === undefined) return;
    this.slots.delete(key);
    this.free.push(slot);
    this.onEvict(key, slot);
  }

  clear() {
    for (const key of [...this.slots.keys()]) this.release(key);
  }
}
