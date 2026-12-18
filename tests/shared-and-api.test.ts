import assert from 'node:assert/strict';
import http from 'node:http';
import test from 'node:test';
import { createApp } from '../server.ts';
import {
  APP_VERSION,
  computeWorkerRating,
  detectImageMimeFromBytes,
  isRequestCancelled,
  isRequestComplete,
  isSafePhotoUrl,
  requestMessageInputSchema,
  reviewReplyInputSchema,
  serviceRequestInputSchema,
  userUpdateSchema,
  workerProfileInputSchema,
} from '../src/shared/contracts.ts';
import {
  TEST_COHORT_REQUESTS,
  TEST_COHORT_USERS,
  TEST_COHORT_WORKERS,
} from '../src/data/testCohort.ts';
import { REQUEST_STATUS_LABELS, formatRoleLabel } from '../src/shared/i18n.ts';
import {
  findNearestGurugramSector,
  isRequestRelevantToWorker,
  matchesTradeOrText,
  searchRelevantWorkers,
} from '../src/shared/location.ts';

test('computeWorkerRating combines baseline and visible reviews while ignoring hidden reviews', () => {
  const result = computeWorkerRating(4.8, 10, [
    { rating: 5, isHidden: false },
    { rating: 1, isHidden: true },
  ]);
  assert.equal(result.totalReviews, 11);
  assert.equal(result.avgRating, 4.8);
});

test('detectImageMimeFromBytes validates magic bytes and rejects non-image payloads', () => {
  const jpegBytes = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0]);
  const pngBytes = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
  const htmlBytes = new TextEncoder().encode('<script>alert(1)</script>');

  assert.equal(detectImageMimeFromBytes(jpegBytes), 'image/jpeg');
  assert.equal(detectImageMimeFromBytes(pngBytes), 'image/png');
  assert.equal(detectImageMimeFromBytes(htmlBytes), null);
});

test('isSafePhotoUrl blocks javascript schemes and path traversal', () => {
  assert.equal(isSafePhotoUrl('/assets/aistudio/electrician-switchboard_f068b6f6.png'), true);
  assert.equal(isSafePhotoUrl('/uploads/work-photos/test.png'), true);
  assert.equal(isSafePhotoUrl('https://example.com/photo.jpg'), true);
  assert.equal(isSafePhotoUrl('/uploads/../secret.txt'), false);
  assert.equal(isSafePhotoUrl('javascript:alert(1)'), false);
});

test('Zod validation enforces schema boundaries, photoUrl safety, and 1-to-1 message constraints', () => {
  const validWorker = workerProfileInputSchema.safeParse({
    name: 'Ramesh Kumar',
    trade: 'Electrician',
    area: 'Sector 56',
    yearsExperience: 12,
    bio: 'Residential electrician with over a decade of safe wiring experience.',
    experienceSummary: 'Independent · 2014–present',
    skills: ['Wiring', 'Switchboards'],
    emoji: '👨🏽‍🔧',
    isAvailableToday: true,
    photoUrl: '/uploads/work-photos/ramesh-profile.png',
  });
  assert.equal(validWorker.success, true);

  const validUserWithPhoto = userUpdateSchema.safeParse({
    name: 'Asha Sharma',
    phone: '9876543210',
    area: 'Sector 45',
    role: 'customer',
    preferredLang: 'en',
    photoUrl: 'https://lh3.googleusercontent.com/a/avatar.jpg',
  });
  assert.equal(validUserWithPhoto.success, true);

  const badUserPhoto = userUpdateSchema.safeParse({
    name: 'Asha Sharma',
    phone: '9876543210',
    area: 'Sector 45',
    role: 'customer',
    preferredLang: 'en',
    photoUrl: 'javascript:alert(1)',
  });
  assert.equal(badUserPhoto.success, false);

  const badRole = userUpdateSchema.safeParse({
    name: 'Tester',
    phone: '9876543210',
    area: 'Sector 45',
    role: 'admin',
    preferredLang: 'en',
  });
  assert.equal(badRole.success, false);

  const shortRequest = serviceRequestInputSchema.safeParse({
    title: 'Hi',
    trade: 'Plumber',
    area: 'S',
    urgency: 'Today',
    details: 'No',
  });
  assert.equal(shortRequest.success, false);

  assert.equal(requestMessageInputSchema.safeParse({ text: 'Can arrive at 10 AM.' }).success, true);
  assert.equal(requestMessageInputSchema.safeParse({ text: '   ' }).success, false);
});

test('Request lifecycle status helpers and Service Professional role formatting work consistently', () => {
  assert.equal(APP_VERSION, '1.2.0');
  assert.equal(isRequestComplete('complete'), true);
  assert.equal(isRequestComplete('completed'), true);
  assert.equal(isRequestComplete('open'), false);
  assert.equal(isRequestCancelled('cancelled'), true);
  assert.equal(isRequestCancelled('removed'), true);
  assert.equal(isRequestCancelled('assigned'), false);

  assert.equal(REQUEST_STATUS_LABELS.open.en, 'Open');
  assert.equal(REQUEST_STATUS_LABELS.assigned.en, 'Assigned');
  assert.equal(REQUEST_STATUS_LABELS.complete.en, 'Complete');
  assert.equal(REQUEST_STATUS_LABELS.cancelled.en, 'Cancelled');

  assert.equal(formatRoleLabel('worker', 'en'), 'Service Professional');
  assert.equal(formatRoleLabel('customer', 'en'), 'Customer');
  assert.equal(formatRoleLabel('admin', 'en'), 'Administrator');
});

test('Express API serves health, OpenAPI JSON, architecture blueprint, and protects photo upload route', async () => {
  const prevEnv = process.env.NODE_ENV;
  process.env.NODE_ENV = 'production';
  const app = await createApp();
  const server = http.createServer(app);

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  assert.ok(address && typeof address === 'object');
  const baseUrl = `http://127.0.0.1:${address.port}`;

  try {
    const healthRes = await fetch(`${baseUrl}/api/health`);
    assert.equal(healthRes.status, 200);
    const healthJson = (await healthRes.json()) as { status: string };
    assert.equal(healthJson.status, 'ok');

    const openapiRes = await fetch(`${baseUrl}/api/openapi.json`);
    assert.equal(openapiRes.status, 200);
    const openapiJson = (await openapiRes.json()) as { openapi: string; paths: Record<string, unknown> };
    assert.equal(openapiJson.openapi, '3.0.3');
    assert.ok('/api/uploads/work-photo' in openapiJson.paths);

    const archRes = await fetch(`${baseUrl}/api/architecture`);
    assert.equal(archRes.status, 200);
    const archJson = (await archRes.json()) as { roles: string[] };
    assert.deepEqual(archJson.roles, ['customer', 'worker', 'admin']);

    const unauthUpload = await fetch(`${baseUrl}/api/uploads/work-photo`, { method: 'POST' });
    assert.equal(unauthUpload.status, 401);

    const revOk = await fetch(`${baseUrl}/api/location/reverse?lat=28.4249&lon=77.1059`);
    assert.equal(revOk.status, 200);
    const revJson = (await revOk.json()) as {
      area: string;
      city: string;
      withinServiceRegion: boolean;
    };
    assert.equal(revJson.area, 'Sector 56');
    assert.equal(revJson.city, 'Gurugram');
    assert.equal(revJson.withinServiceRegion, true);

    const revBad = await fetch(`${baseUrl}/api/location/reverse?lat=999&lon=77`);
    assert.equal(revBad.status, 400);
  } finally {
    server.close();
    process.env.NODE_ENV = prevEnv;
  }
});

test('location, search normalization, and worker skill relevance helpers match accurately', () => {
  const sector = findNearestGurugramSector({ lat: 28.4249, lon: 77.1059 });
  assert.ok(sector);
  assert.equal(sector.sector, 'Sector 56');
  assert.equal(findNearestGurugramSector({ lat: 12.9716, lon: 77.5946 }), null);

  assert.equal(matchesTradeOrText('ramesh kumar electrician sector 56 wiring', 'electricians'), true);
  assert.equal(matchesTradeOrText('sector 56 gurugram', 'sector56'), true);
  assert.equal(matchesTradeOrText('plumber basin tap repair', 'carpenter'), false);

  const tradeMatch = isRequestRelevantToWorker(
    { trade: 'Electrician', title: 'MCB trips frequently', details: 'Need wiring check' },
    { trade: 'Electrician', skills: ['Wiring', 'Switchboards'] },
  );
  assert.equal(tradeMatch.relevant, true);

  const skillMatch = isRequestRelevantToWorker(
    { trade: 'Painter', title: 'Balcony ceiling fan mount and repaint', details: 'Install ceiling fan hook' },
    { trade: 'Electrician', skills: ['Wiring', 'Ceiling fans'] },
  );
  assert.equal(skillMatch.relevant, true);

  const nonMatch = isRequestRelevantToWorker(
    { trade: 'Plumber', title: 'Kitchen sink drainage', details: 'Blocked pipe under sink' },
    { trade: 'Electrician', skills: ['Wiring', 'Switchboards'] },
  );
  assert.equal(nonMatch.relevant, false);
});

test('serviceRequestInputSchema validates photoUrls limit/safety and reviewReplyInputSchema enforces reply length', () => {
  const validWithPhotos = serviceRequestInputSchema.safeParse({
    title: 'Replace leaking kitchen tap',
    trade: 'Plumber',
    area: 'Sector 56',
    urgency: 'Today',
    details: 'Need urgent mixer tap replacement.',
    photoUrls: ['/uploads/work-photos/tap1.png', '/uploads/work-photos/tap2.png'],
  });
  assert.equal(validWithPhotos.success, true);

  const tooManyPhotos = serviceRequestInputSchema.safeParse({
    title: 'Replace leaking kitchen tap',
    trade: 'Plumber',
    area: 'Sector 56',
    urgency: 'Today',
    details: 'Need urgent mixer tap replacement.',
    photoUrls: [
      '/uploads/work-photos/1.png',
      '/uploads/work-photos/2.png',
      '/uploads/work-photos/3.png',
      '/uploads/work-photos/4.png',
      '/uploads/work-photos/5.png',
    ],
  });
  assert.equal(tooManyPhotos.success, false);

  const unsafePhoto = serviceRequestInputSchema.safeParse({
    title: 'Replace leaking kitchen tap',
    trade: 'Plumber',
    area: 'Sector 56',
    urgency: 'Today',
    details: 'Need urgent mixer tap replacement.',
    photoUrls: ['javascript:alert(1)'],
  });
  assert.equal(unsafePhoto.success, false);

  assert.equal(reviewReplyInputSchema.safeParse({ reply: 'Thank you!' }).success, true);
  assert.equal(reviewReplyInputSchema.safeParse({ reply: 'x' }).success, false);
});

test('searchRelevantWorkers prioritizes matching trade, area, skills, and supports trade-only filtering', () => {
  const samplePros = [
    {
      id: 'w1',
      name: 'Vikram Singh',
      trade: 'Plumber',
      area: 'Sector 45',
      skills: ['Leak repair', 'Geysers'],
      bio: 'Residential plumbing specialist.',
      isAvailableToday: true,
      verificationStatus: 'verified',
    },
    {
      id: 'w2',
      name: 'Ramesh Kumar',
      trade: 'Electrician',
      area: 'Sector 56',
      skills: ['Switchboards', 'Wiring'],
      bio: 'Residential electrician for Sector 56.',
      isAvailableToday: true,
      verificationStatus: 'verified',
    },
    {
      id: 'w3',
      name: 'Anil Sharma',
      trade: 'Electrician',
      area: 'DLF Phase 1',
      skills: ['Inverter', 'MCB'],
      bio: 'Fast MCB troubleshooting.',
      isAvailableToday: false,
      verificationStatus: 'verified',
    },
  ];

  const ranked = searchRelevantWorkers(samplePros, '', 'Electrician', 'Sector 56', false);
  assert.equal(ranked[0].id, 'w2');
  assert.equal(ranked[1].id, 'w3');
  assert.equal(ranked[2].id, 'w1');

  const onlyElectricians = searchRelevantWorkers(samplePros, 'mcb', 'Electrician', 'Sector 56', true);
  assert.deepEqual(
    onlyElectricians.map((w) => w.id),
    ['w3'],
  );
});

test('testCohort provides 2 valid Customers, 1 Electrician, 1 Plumber, and valid Service Requests', () => {
  const customers = TEST_COHORT_USERS.filter((u) => u.role === 'customer');
  const workers = TEST_COHORT_USERS.filter((u) => u.role === 'worker');
  assert.equal(customers.length, 2);
  assert.equal(workers.length, 2);

  for (const u of TEST_COHORT_USERS) {
    const parsed = userUpdateSchema.safeParse({
      name: u.name,
      phone: u.phone,
      area: u.area,
      role: u.role === 'worker' ? 'worker' : 'customer',
      preferredLang: u.preferredLang,
      photoUrl: u.photoUrl || '',
    });
    assert.equal(parsed.success, true);
  }

  assert.equal(TEST_COHORT_WORKERS.some((w) => w.trade === 'Electrician' && w.verificationStatus === 'verified'), true);
  assert.equal(TEST_COHORT_WORKERS.some((w) => w.trade === 'Plumber' && w.verificationStatus === 'verified'), true);
  for (const w of TEST_COHORT_WORKERS) {
    const parsed = workerProfileInputSchema.safeParse({
      name: w.name,
      trade: w.trade,
      area: w.area,
      yearsExperience: w.yearsExperience,
      bio: w.bio,
      experienceSummary: w.experienceSummary,
      skills: w.skills,
      emoji: w.emoji,
      isAvailableToday: w.isAvailableToday,
      photoUrl: w.photoUrl || '',
    });
    assert.equal(parsed.success, true);
  }

  for (const r of TEST_COHORT_REQUESTS) {
    const parsed = serviceRequestInputSchema.safeParse({
      title: r.title,
      trade: r.trade,
      area: r.area,
      urgency: r.urgency,
      details: r.details,
      photoUrls: r.photoUrls || [],
    });
    assert.equal(parsed.success, true);
  }
});


