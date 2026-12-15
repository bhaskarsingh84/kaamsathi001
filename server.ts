import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import express, { type NextFunction, type Request, type Response } from 'express';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth, type DecodedIdToken } from 'firebase-admin/auth';
import multer from 'multer';
import firebaseConfig from './firebase-applet-config.json' with { type: 'json' };
import { buildOpenApiSpec, renderApiDocsHtml } from './src/lib/openapi.ts';
import { ALLOWED_IMAGE_MIMES, detectImageMimeFromBytes, FIELD_LIMITS } from './src/shared/contracts.ts';
import { findNearestGurugramSector } from './src/shared/location.ts';

dotenv.config();

const PORT = 3000;
const ROOT_DIR = process.cwd();
const UPLOADS_ROOT = path.resolve(ROOT_DIR, 'uploads', 'work-photos');
fs.mkdirSync(UPLOADS_ROOT, { recursive: true });

const adminApp = getApps().length
  ? getApp()
  : initializeApp({
      projectId: firebaseConfig.projectId,
    });
const adminAuth = getAuth(adminApp);

interface AuthenticatedRequest extends Request {
  authUser?: DecodedIdToken;
}

async function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Unauthorized: Missing Bearer token', code: 'AUTH_MISSING' });
    return;
  }
  const token = header.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'Unauthorized: Empty Bearer token', code: 'AUTH_EMPTY' });
    return;
  }
  try {
    req.authUser = await adminAuth.verifyIdToken(token);
    next();
  } catch (err) {
    console.error('[auth] Token verification failed:', err instanceof Error ? err.message : 'unknown');
    res.status(401).json({ error: 'Unauthorized: Invalid or expired token', code: 'AUTH_INVALID' });
  }
}

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: FIELD_LIMITS.maxPhotoBytes,
    files: 1,
  },
  fileFilter: (_req, file, cb) => {
    if ((ALLOWED_IMAGE_MIMES as readonly string[]).includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Only JPEG, PNG, and WebP images are supported.'));
    }
  },
});

const MIME_TO_EXT: Record<(typeof ALLOWED_IMAGE_MIMES)[number], string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
};

async function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '1mb' }));

  // Structured lightweight request logging for API routes
  app.use('/api', (req, res, next) => {
    const start = Date.now();
    res.on('finish', () => {
      const durationMs = Date.now() - start;
      console.log(
        JSON.stringify({
          ts: new Date().toISOString(),
          method: req.method,
          path: req.originalUrl,
          status: res.statusCode,
          durationMs,
        }),
      );
    });
    next();
  });

  // Serve uploaded worker portfolio photos safely
  app.use(
    '/uploads/work-photos',
    express.static(UPLOADS_ROOT, {
      dotfiles: 'deny',
      index: false,
      setHeaders: (res) => {
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      },
    }),
  );

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', service: 'kaamsaathi-api', timestamp: new Date().toISOString() });
  });

  app.get('/api/openapi.json', (req, res) => {
    const proto = req.headers['x-forwarded-proto'] || req.protocol || 'http';
    const host = req.headers['x-forwarded-host'] || req.headers.host || `localhost:${PORT}`;
    res.json(buildOpenApiSpec(`${proto}://${host}`));
  });

  app.get('/api/docs', (_req, res) => {
    res.type('html').send(renderApiDocsHtml());
  });

  app.get('/api/architecture', (_req, res) => {
    res.json({
      platform: 'KaamSaathi',
      monorepoWorkspaces: {
        mobile: 'React Native + Expo + TypeScript (iOS & Android)',
        web: 'Responsive Web Portal (Customer, Worker & Admin Dashboards, EN/HI)',
        backend: 'Express / NestJS parity REST API + OpenAPI 3.0',
        shared: 'Zod Validation Schemas, RBAC Enums, Bilingual Dictionaries',
        database: 'Cloud Firestore (live) / PostgreSQL relational parity',
        storage: 'Authenticated Photo Upload Pipeline (/uploads/work-photos)',
        notifications: 'Firebase Cloud Messaging (FCM) & Apple Push Notification service (APNs)',
      },
      roles: ['customer', 'worker', 'admin'],
    });
  });

  app.get('/api/location/reverse', async (req: Request, res: Response) => {
    const lat = Number(req.query.lat);
    const lon = Number(req.query.lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || lat < -90 || lat > 90 || lon < -180 || lon > 180) {
      res.status(400).json({ error: 'Invalid latitude or longitude coordinates.', code: 'INVALID_COORDS' });
      return;
    }

    const sectorMatch = findNearestGurugramSector({ lat, lon });
    if (sectorMatch) {
      res.json({
        area: sectorMatch.sector,
        city: 'Gurugram',
        withinServiceRegion: true,
        distanceKm: sectorMatch.distanceKm,
      });
      return;
    }

    try {
      const url = new URL('https://nominatim.openstreetmap.org/reverse');
      url.searchParams.set('format', 'jsonv2');
      url.searchParams.set('lat', lat.toFixed(5));
      url.searchParams.set('lon', lon.toFixed(5));
      const geoRes = await fetch(url.toString(), {
        headers: { 'User-Agent': 'KaamSaathi/1.0' },
        signal: AbortSignal.timeout(3000),
      });
      if (geoRes.ok) {
        const data = (await geoRes.json()) as {
          address?: {
            suburb?: string;
            neighbourhood?: string;
            city_district?: string;
            city?: string;
            town?: string;
            village?: string;
            state?: string;
          };
        };
        const addr = data.address || {};
        const area =
          addr.neighbourhood ||
          addr.suburb ||
          addr.city_district ||
          addr.city ||
          addr.town ||
          addr.village ||
          addr.state ||
          `${lat.toFixed(3)}, ${lon.toFixed(3)}`;
        const city = addr.city || addr.town || addr.state || 'Current location';
        res.json({ area, city, withinServiceRegion: false });
        return;
      }
    } catch {
      // Fallback when outbound reverse-geocoding is unavailable
    }

    res.json({
      area: `${lat.toFixed(3)}, ${lon.toFixed(3)}`,
      city: 'Detected GPS',
      withinServiceRegion: false,
    });
  });

  app.post('/api/uploads/work-photo', requireAuth, upload.single('photo'), (req: AuthenticatedRequest, res: Response) => {
    if (!req.file || !req.file.buffer) {
      res.status(400).json({ error: 'No image file provided.', code: 'FILE_MISSING' });
      return;
    }

    const detectedMime = detectImageMimeFromBytes(req.file.buffer);
    if (!detectedMime) {
      res.status(400).json({
        error: 'Invalid image signature. Upload a valid JPEG, PNG, or WebP file.',
        code: 'INVALID_IMAGE_SIGNATURE',
      });
      return;
    }

    const ext = MIME_TO_EXT[detectedMime];
    const safeFilename = `${crypto.randomUUID()}${ext}`;
    const resolvedTarget = path.resolve(UPLOADS_ROOT, safeFilename);
    if (!resolvedTarget.startsWith(UPLOADS_ROOT + path.sep)) {
      res.status(400).json({ error: 'Invalid file destination.', code: 'INVALID_PATH' });
      return;
    }

    fs.writeFileSync(resolvedTarget, req.file.buffer);

    res.status(201).json({
      url: `/uploads/work-photos/${safeFilename}`,
      mimeType: detectedMime,
      fileSizeBytes: req.file.size,
    });
  });

  // Centralized API error handler
  app.use('/api', (err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        res.status(400).json({ error: 'Photo must be 5 MB or smaller.', code: 'FILE_TOO_LARGE' });
        return;
      }
      res.status(400).json({ error: err.message, code: 'UPLOAD_ERROR' });
      return;
    }
    const message = err instanceof Error ? err.message : 'Unexpected server error';
    res.status(400).json({ error: message, code: 'BAD_REQUEST' });
  });

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(ROOT_DIR, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  return app;
}

const isEntrypoint = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(ROOT_DIR, 'server.ts');
if (isEntrypoint) {
  createApp()
    .then((app) => {
      app.listen(PORT, '0.0.0.0', () => {
        console.log(`KaamSaathi server listening on http://0.0.0.0:${PORT}`);
      });
    })
    .catch((err) => {
      console.error('Failed to start KaamSaathi server:', err);
      process.exit(1);
    });
}

export { createApp };
