/** Tab-scoped LRU set for auto-play dedup (max capacity). */
export class LruIdSet {
  constructor(private readonly maxSize: number) {}

  private order: string[] = []
  private ids = new Set<string>()

  has(id: string): boolean {
    return this.ids.has(id)
  }

  add(id: string): void {
    if (this.ids.has(id)) {
      this.order = this.order.filter(x => x !== id)
      this.order.push(id)
      return
    }
    while (this.ids.size >= this.maxSize && this.order.length > 0) {
      const evict = this.order.shift()!
      this.ids.delete(evict)
    }
    this.ids.add(id)
    this.order.push(id)
  }
}