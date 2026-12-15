import { z } from 'zod';

export const TRADES = [
  'Electrician',
  'Plumber',
  'Painter',
  'Cook',
  'Driver',
  'Civil Mason',
  'Gardener',
  'Manufacturing & Factory',
  'Nurse/Medical Staff',
  'Carpenter',
  'Housekeeping',
  'Security',
] as const;

export type Trade = (typeof TRADES)[number];

export const URGENCY_OPTIONS = ['Today', 'This week', 'Flexible'] as const;
export type UrgencyOption = (typeof URGENCY_OPTIONS)[number];

export const USER_ROLES = ['customer', 'worker', 'admin'] as const;
export type UserRole = (typeof USER_ROLES)[number];

export const LANGS = ['en', 'hi'] as const;
export type Lang = (typeof LANGS)[number];

export const VERIFICATION_STATUSES = ['pending', 'verified', 'suspended'] as const;
export type VerificationStatus = (typeof VERIFICATION_STATUSES)[number];

export const APP_VERSION = '1.2.0';

export const REQUEST_STATUSES = ['open', 'assigned', 'complete', 'completed', 'cancelled', 'removed'] as const;
export type RequestStatus = (typeof REQUEST_STATUSES)[number];

export function isRequestComplete(status: RequestStatus): boolean {
  return status === 'complete' || status === 'completed';
}

export function isRequestCancelled(status: RequestStatus): boolean {
  return status === 'cancelled' || status === 'removed';
}

export const RESPONSE_STATUSES = ['pending', 'accepted', 'declined'] as const;
export type ResponseStatus = (typeof RESPONSE_STATUSES)[number];

export const INQUIRY_STATUSES = ['new', 'viewed', 'closed'] as const;
export type InquiryStatus = (typeof INQUIRY_STATUSES)[number];

export const FIELD_LIMITS = {
  idMax: 128,
  nameMin: 1,
  nameMax: 80,
  emailMin: 3,
  emailMax: 160,
  phoneMax: 20,
  areaMin: 2,
  areaMax: 80,
  bioMin: 10,
  bioMax: 600,
  experienceMax: 200,
  skillsMin: 1,
  skillsMax: 10,
  skillItemMax: 40,
  emojiMax: 16,
  titleMin: 3,
  titleMax: 120,
  detailsMin: 5,
  detailsMax: 1000,
  commentMin: 5,
  commentMax: 800,
  captionMin: 2,
  captionMax: 140,
  altMin: 2,
  altMax: 200,
  imageUrlMax: 500,
  maxPhotoBytes: 5 * 1024 * 1024, // 5 MB
} as const;

export const ID_PATTERN = /^[a-zA-Z0-9_-]+$/;

export const BOOTSTRAPPED_ADMIN_EMAIL = 'coolbhaskar2@gmail.com';

export const ALLOWED_IMAGE_MIMES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export type AllowedImageMime = (typeof ALLOWED_IMAGE_MIMES)[number];

const optionalSafePhotoSchema = z
  .string()
  .trim()
  .max(FIELD_LIMITS.imageUrlMax)
  .refine((val) => val === '' || isSafePhotoUrl(val), {
    message: 'Profile picture must be a valid HTTPS or uploaded image URL.',
  })
  .optional()
  .default('');

export const userUpdateSchema = z.object({
  name: z.string().trim().min(FIELD_LIMITS.nameMin).max(FIELD_LIMITS.nameMax),
  phone: z.string().trim().max(FIELD_LIMITS.phoneMax),
  area: z.string().trim().min(FIELD_LIMITS.areaMin).max(FIELD_LIMITS.areaMax),
  role: z.enum(['customer', 'worker']),
  preferredLang: z.enum(LANGS),
  photoUrl: optionalSafePhotoSchema,
});

export const workerProfileInputSchema = z.object({
  name: z.string().trim().min(FIELD_LIMITS.nameMin).max(FIELD_LIMITS.nameMax),
  trade: z.enum(TRADES),
  area: z.string().trim().min(FIELD_LIMITS.areaMin).max(FIELD_LIMITS.areaMax),
  yearsExperience: z.number().int().min(0).max(65),
  bio: z.string().trim().min(FIELD_LIMITS.bioMin).max(FIELD_LIMITS.bioMax),
  experienceSummary: z.string().trim().max(FIELD_LIMITS.experienceMax),
  skills: z
    .array(z.string().trim().min(1).max(FIELD_LIMITS.skillItemMax))
    .min(FIELD_LIMITS.skillsMin)
    .max(FIELD_LIMITS.skillsMax),
  emoji: z.string().trim().min(1).max(FIELD_LIMITS.emojiMax),
  isAvailableToday: z.boolean(),
  photoUrl: optionalSafePhotoSchema,
});

export const workerPhotoInputSchema = z.object({
  caption: z.string().trim().min(FIELD_LIMITS.captionMin).max(FIELD_LIMITS.captionMax),
  alt: z.string().trim().min(FIELD_LIMITS.altMin).max(FIELD_LIMITS.altMax),
});

export const serviceRequestInputSchema = z.object({
  title: z.string().trim().min(FIELD_LIMITS.titleMin).max(FIELD_LIMITS.titleMax),
  trade: z.enum(TRADES),
  area: z.string().trim().min(FIELD_LIMITS.areaMin).max(FIELD_LIMITS.areaMax),
  urgency: z.enum(URGENCY_OPTIONS),
  details: z.string().trim().min(FIELD_LIMITS.detailsMin).max(FIELD_LIMITS.detailsMax),
  photoUrls: z
    .array(
      z
        .string()
        .trim()
        .min(5)
        .max(FIELD_LIMITS.imageUrlMax)
        .refine((val) => isSafePhotoUrl(val), {
          message: 'Uploaded photo must be a valid image URL.',
        }),
    )
    .max(4)
    .optional()
    .default([]),
});

export const requestResponseInputSchema = z.object({
  message: z.string().trim().min(FIELD_LIMITS.detailsMin).max(FIELD_LIMITS.detailsMax),
});

export const directInquiryInputSchema = z.object({
  details: z.string().trim().min(FIELD_LIMITS.detailsMin).max(FIELD_LIMITS.detailsMax),
});

export const reviewInputSchema = z.object({
  rating: z.number().int().min(1).max(5),
  comment: z.string().trim().min(FIELD_LIMITS.commentMin).max(FIELD_LIMITS.commentMax),
});

export const reviewReplyInputSchema = z.object({
  reply: z.string().trim().min(2).max(FIELD_LIMITS.commentMax),
});

export const requestMessageInputSchema = z.object({
  text: z.string().trim().min(1).max(FIELD_LIMITS.detailsMax),
});

export interface UserProfile {
  uid: string;
  email: string;
  name: string;
  phone: string;
  area: string;
  role: UserRole;
  preferredLang: Lang;
  photoUrl?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface WorkerProfile {
  id: string;
  ownerUid: string;
  name: string;
  trade: Trade;
  area: string;
  yearsExperience: number;
  bio: string;
  experienceSummary: string;
  skills: string[];
  emoji: string;
  isAvailableToday: boolean;
  verificationStatus: VerificationStatus;
  baselineRating: number;
  baselineReviews: number;
  sample: boolean;
  photoUrl?: string;
  isBaselineOnly?: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface WorkerPhoto {
  id: string;
  workerId: string;
  ownerUid: string;
  imageUrl: string;
  caption: string;
  alt: string;
  createdAt?: string;
}

export interface ServiceRequest {
  id: string;
  customerUid: string;
  customerName: string;
  title: string;
  trade: Trade;
  area: string;
  urgency: UrgencyOption;
  details: string;
  status: RequestStatus;
  assignedWorkerId: string;
  assignedWorkerName: string;
  taggedWorkerIds?: string[];
  taggedWorkerNames?: string[];
  photoUrls?: string[];
  responseCount: number;
  sample: boolean;
  isBaselineOnly?: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface RequestResponse {
  id: string;
  requestId: string;
  requestCustomerUid: string;
  workerId: string;
  workerUid: string;
  workerName: string;
  workerTrade: Trade;
  message: string;
  status: ResponseStatus;
  createdAt?: string;
}

export interface RequestMessage {
  id: string;
  responseId: string;
  requestId: string;
  senderUid: string;
  senderName: string;
  senderRole: 'customer' | 'worker';
  text: string;
  createdAt?: string;
}

export interface DirectInquiry {
  id: string;
  customerUid: string;
  customerName: string;
  workerId: string;
  workerUid: string;
  workerName: string;
  details: string;
  status: InquiryStatus;
  createdAt?: string;
}

export interface WorkerReview {
  id: string;
  workerId: string;
  customerUid: string;
  customerName: string;
  rating: number;
  comment: string;
  requestId?: string;
  requestTitle?: string;
  workerReply?: string;
  workerReplyByUid?: string;
  workerReplyAt?: string;
  isHidden: boolean;
  createdAt?: string;
}

export interface AuditLog {
  id: string;
  actorUid: string;
  actorEmail: string;
  action: string;
  targetType: string;
  targetId: string;
  summary: string;
  createdAt?: string;
}

export function computeWorkerRating(
  baselineRating: number,
  baselineReviews: number,
  liveReviews: Pick<WorkerReview, 'rating' | 'isHidden'>[],
): { avgRating: number; totalReviews: number } {
  const visible = liveReviews.filter((r) => !r.isHidden);
  const totalReviews = baselineReviews + visible.length;
  if (totalReviews === 0) {
    return { avgRating: 0, totalReviews: 0 };
  }
  const baselineSum = baselineRating * baselineReviews;
  const liveSum = visible.reduce((sum, r) => sum + r.rating, 0);
  const avgRating = Math.round(((baselineSum + liveSum) / totalReviews) * 10) / 10;
  return { avgRating, totalReviews };
}

export function detectImageMimeFromBytes(buffer: Uint8Array): AllowedImageMime | null {
  if (buffer.length < 12) return null;
  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'image/jpeg';
  }
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return 'image/png';
  }
  // WebP: "RIFF" .... "WEBP"
  if (
    buffer[0] === 0x52 &&
    buffer[1] === 0x49 &&
    buffer[2] === 0x46 &&
    buffer[3] === 0x46 &&
    buffer[8] === 0x57 &&
    buffer[9] === 0x45 &&
    buffer[10] === 0x42 &&
    buffer[11] === 0x50
  ) {
    return 'image/webp';
  }
  return null;
}

export function isSafePhotoUrl(url: string): boolean {
  const trimmed = url.trim();
  if (trimmed.startsWith('/assets/') || trimmed.startsWith('/uploads/')) {
    return !trimmed.includes('..');
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}
