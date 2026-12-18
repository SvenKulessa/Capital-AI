const url = new URL(process.env.REDIS_URL || 'redis://127.0.0.1:6379');
if (!['redis:', 'rediss:'].includes(url.protocol) || !['127.0.0.1', '[::1]'].includes(url.hostname)) {
  throw new Error('LOOPBACK_REQUIRED');
}
process.env.REDIS_URL = url.href;
await import('../server/infrastructure.integration.test.mjs');
