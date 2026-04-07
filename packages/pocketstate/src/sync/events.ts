export class EventDeduper {
  private readonly seen = new Set<string>();
  private readonly order: string[] = [];

  constructor(private readonly limit = 200) {}

  remember(eventId: string): boolean {
    if (this.seen.has(eventId)) {
      return false;
    }

    this.seen.add(eventId);
    this.order.push(eventId);

    if (this.order.length > this.limit) {
      const oldest = this.order.shift();
      if (oldest) {
        this.seen.delete(oldest);
      }
    }

    return true;
  }
}
