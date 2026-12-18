// Compatibility surface for offline evaluators. Delivery requires independent durable evidence.
export class EnterpriseScorerBus {
  async start() { return false; }
  async open() { return false; }
  status() { return { status: 'unavailable', pubsub: 'disabled' }; }
  async persist() { throw new Error('SCORER_INFRASTRUCTURE_UNAVAILABLE'); }
  async read() { return null; }
  async replay() { throw new Error('SCORER_INFRASTRUCTURE_UNAVAILABLE'); }
  async subscribe() { throw new Error('PUBSUB_UNAVAILABLE'); }
  async close() {}
}
export const scorerBus = new EnterpriseScorerBus();
