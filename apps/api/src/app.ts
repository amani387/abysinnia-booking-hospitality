import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { readFileSync } from 'node:fs';
import * as OpenApiValidator from 'express-openapi-validator';
import swaggerUi from 'swagger-ui-express';
import { config } from './config.js';
import { apiRouter } from './routes/index.js';
import { errorHandler } from './middleware/errorHandler.js';

export function createApp() {
  const app = express();

  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          styleSrc: ["'self'", "'unsafe-inline'"],
          scriptSrc: ["'self'", "'unsafe-inline'"],
          imgSrc: ["'self'", 'data:', 'https:'],
        },
      },
    }),
  );
  app.use(cors({ origin: config.corsOrigin, credentials: true }));
  // Verification documents arrive base64-encoded (5 MB file ≈ 7 MB of JSON).
  app.use(express.json({ limit: '8mb' }));

  // One line per API call in development, so a failing screen can be traced to the request behind it.
  if (config.nodeEnv !== 'production') {
    app.use((req, res, next) => {
      const started = Date.now();
      res.on('finish', () => {
        if (req.method === 'OPTIONS') return;
        console.log(`${req.method} ${req.originalUrl.split('?')[0]} → ${res.statusCode} (${Date.now() - started} ms)`);
      });
      next();
    });
  }

  app.get('/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  app.get('/openapi.yaml', (_req, res) => {
    res.type('application/yaml').send(readFileSync(config.openApiSpecPath, 'utf8'));
  });

  app.use(
    '/docs',
    swaggerUi.serve,
    swaggerUi.setup(undefined, {
      customSiteTitle: 'AbyssiniaBooking API',
      swaggerOptions: {
        url: '/openapi.yaml',
        persistAuthorization: true,
      },
    }),
  );

  app.use(
    OpenApiValidator.middleware({
      apiSpec: config.openApiSpecPath,
      validateRequests: true,
      validateResponses: false,
      ignoreUndocumented: true,
    }),
  );

  app.use(apiRouter);
  app.use(errorHandler);

  return app;
}
