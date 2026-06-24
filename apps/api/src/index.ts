import { config, assertRuntimeConfig } from './config.js';
import { createApp } from './app.js';
import { expireStaleLocks } from './services/bookingService.js';

assertRuntimeConfig();

const app = createApp();

const LOCK_EXPIRY_INTERVAL_MS = 30_000;

setInterval(() => {
  expireStaleLocks()
    .then((count) => {
      if (count > 0) console.log(`[lock-expiry] expired ${count} lock(s)`);
    })
    .catch((err) => console.error('[lock-expiry]', err));
}, LOCK_EXPIRY_INTERVAL_MS);

app.listen(config.port, () => {
  console.log(`API listening on http://localhost:${config.port}`);
  console.log(`Swagger UI: http://localhost:${config.port}/docs`);
  console.log(`OpenAPI spec: http://localhost:${config.port}/openapi.yaml`);
});
