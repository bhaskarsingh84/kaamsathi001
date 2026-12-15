import { TRADES, URGENCY_OPTIONS } from '../shared/contracts.ts';

export function buildOpenApiSpec(baseUrl: string) {
  return {
    openapi: '3.0.3',
    info: {
      title: 'KaamSaathi Cross-Platform API',
      version: '1.0.0',
      description:
        'REST API and Firestore data contract powering KaamSaathi web portal, iOS/Android Expo mobile clients, cloud photo uploads, and admin verification workflows.',
    },
    servers: [{ url: baseUrl || 'http://localhost:3000' }],
    components: {
      securitySchemes: {
        BearerFirebaseToken: {
          type: 'http',
          scheme: 'bearer',
          bearerFormat: 'JWT',
          description: 'Short-lived Firebase ID token verified via firebase-admin verifyIdToken().',
        },
      },
      schemas: {
        UploadWorkPhotoResponse: {
          type: 'object',
          properties: {
            url: { type: 'string', example: '/uploads/work-photos/550e8400-e29b-41d4-a716-446655440000.png' },
            mimeType: { type: 'string', enum: ['image/jpeg', 'image/png', 'image/webp'] },
            fileSizeBytes: { type: 'integer', example: 245120 },
          },
          required: ['url', 'mimeType', 'fileSizeBytes'],
        },
        WorkerProfileInput: {
          type: 'object',
          properties: {
            name: { type: 'string', minLength: 1, maxLength: 80 },
            trade: { type: 'string', enum: [...TRADES] },
            area: { type: 'string', minLength: 2, maxLength: 80 },
            yearsExperience: { type: 'integer', minimum: 0, maximum: 65 },
            bio: { type: 'string', minLength: 10, maxLength: 600 },
            experienceSummary: { type: 'string', maxLength: 200 },
            skills: { type: 'array', items: { type: 'string' }, minItems: 1, maxItems: 10 },
            emoji: { type: 'string', minLength: 1, maxLength: 16 },
            isAvailableToday: { type: 'boolean' },
          },
          required: ['name', 'trade', 'area', 'yearsExperience', 'bio', 'skills', 'isAvailableToday'],
        },
        ServiceRequestInput: {
          type: 'object',
          properties: {
            title: { type: 'string', minLength: 3, maxLength: 120 },
            trade: { type: 'string', enum: [...TRADES] },
            area: { type: 'string', minLength: 2, maxLength: 80 },
            urgency: { type: 'string', enum: [...URGENCY_OPTIONS] },
            details: { type: 'string', minLength: 5, maxLength: 1000 },
          },
          required: ['title', 'trade', 'area', 'urgency', 'details'],
        },
        ErrorEnvelope: {
          type: 'object',
          properties: {
            error: { type: 'string' },
            code: { type: 'string' },
          },
          required: ['error'],
        },
      },
    },
    paths: {
      '/api/health': {
        get: {
          summary: 'Service health check',
          responses: {
            '200': {
              description: 'Service is healthy',
            },
          },
        },
      },
      '/api/uploads/work-photo': {
        post: {
          summary: 'Upload verified worker portfolio photo (JPEG, PNG, WebP <= 5 MB)',
          security: [{ BearerFirebaseToken: [] }],
          requestBody: {
            required: true,
            content: {
              'multipart/form-data': {
                schema: {
                  type: 'object',
                  properties: {
                    photo: { type: 'string', format: 'binary' },
                  },
                  required: ['photo'],
                },
              },
            },
          },
          responses: {
            '201': {
              description: 'Photo validated and stored',
              content: {
                'application/json': {
                  schema: { $ref: '#/components/schemas/UploadWorkPhotoResponse' },
                },
              },
            },
            '400': { description: 'Unsupported image format or missing file' },
            '401': { description: 'Missing or invalid Firebase Bearer token' },
          },
        },
      },
      '/api/architecture': {
        get: {
          summary: 'Cross-platform monorepo architecture & push notification contract (Expo iOS/Android, Next.js, NestJS, FCM/APNs)',
          responses: {
            '200': { description: 'Architecture metadata' },
          },
        },
      },
      '/api/location/reverse': {
        get: {
          summary: 'Resolve GPS coordinates to Gurugram sector or neighbourhood',
          parameters: [
            { name: 'lat', in: 'query', required: true, schema: { type: 'number', minimum: -90, maximum: 90 } },
            { name: 'lon', in: 'query', required: true, schema: { type: 'number', minimum: -180, maximum: 180 } },
          ],
          responses: {
            '200': { description: 'Resolved sector/neighbourhood and service-region indicator' },
            '400': { description: 'Invalid latitude or longitude query parameters' },
          },
        },
      },
      '/api/openapi.json': {
        get: {
          summary: 'OpenAPI 3.0 specification JSON',
          responses: {
            '200': { description: 'OpenAPI JSON document' },
          },
        },
      },
    },
  };
}

export function renderApiDocsHtml(): string {
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>KaamSaathi API Reference</title>
    <style>
      body { font-family: system-ui, -apple-system, sans-serif; background: #f7f6f2; color: #172b26; margin: 0; padding: 32px; }
      .wrap { max-width: 900px; margin: 0 auto; background: #fff; border: 1px solid #e5e6df; border-radius: 12px; padding: 28px; }
      h1 { margin: 0 0 8px; font-size: 24px; }
      p { color: #5e6d67; line-height: 1.5; }
      code { background: #f0eee8; padding: 2px 6px; border-radius: 4px; font-size: 13px; }
      .endpoint { border-top: 1px solid #e5e6df; padding: 16px 0; }
      .method { font-weight: 700; color: #176b50; margin-right: 8px; font-family: monospace; }
      a { color: #176b50; font-weight: 600; }
    </style>
  </head>
  <body>
    <main class="wrap">
      <h1>KaamSaathi REST API &amp; Cross-Platform Contract</h1>
      <p>Machine-readable OpenAPI 3.0 specification: <a href="/api/openapi.json">/api/openapi.json</a></p>
      <div class="endpoint">
        <span class="method">POST</span> <code>/api/uploads/work-photo</code>
        <p>Authenticated multipart upload (<code>Bearer &lt;FirebaseIdToken&gt;</code>). Validates magic-byte signatures for JPEG, PNG, and WebP up to 5 MB and returns a persistent served URL.</p>
      </div>
      <div class="endpoint">
        <span class="method">GET</span> <code>/api/architecture</code>
        <p>Returns the cross-platform monorepo blueprint covering Expo (iOS/Android), Next.js Web, NestJS API parity, PostgreSQL/Firestore models, and FCM/APNs push notification topics.</p>
      </div>
      <div class="endpoint">
        <span class="method">GET</span> <code>/api/location/reverse?lat=...&amp;lon=...</code>
        <p>Resolves browser-permitted GPS coordinates into the nearest Gurugram sector or local neighbourhood.</p>
      </div>
      <div class="endpoint">
        <span class="method">GET</span> <code>/api/health</code>
        <p>Returns server readiness status.</p>
      </div>
      <p><a href="/">← Back to KaamSaathi Web Portal</a></p>
    </main>
  </body>
</html>`;
}
