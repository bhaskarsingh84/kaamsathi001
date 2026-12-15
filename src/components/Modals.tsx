import { useEffect, useState } from 'react';
import { LocateFixed, Upload, X } from 'lucide-react';
import { uploadProfilePhotoFile } from '../lib/firestoreService.ts';
import type { DetectedLocation } from '../lib/useLocationDetection.ts';
import {
  TRADES,
  URGENCY_OPTIONS,
  requestResponseInputSchema,
  serviceRequestInputSchema,
  userUpdateSchema,
  type Lang,
  type ServiceRequest,
  type Trade,
  type UrgencyOption,
  type UserProfile,
} from '../shared/contracts.ts';
import { formatRoleLabel, getTranslation, TRADE_SINGULAR, URGENCY_LABELS } from '../shared/i18n.ts';
import { UserAvatar } from './UserAvatar.tsx';

interface PostRequirementModalProps {
  lang: Lang;
  open: boolean;
  defaultArea: string;
  detectingLocation?: boolean;
  onDetectLocation?: () => Promise<DetectedLocation | null>;
  onClose: () => void;
  onSubmit: (payload: {
    title: string;
    trade: Trade;
    area: string;
    urgency: UrgencyOption;
    details: string;
    photoUrls: string[];
  }) => Promise<void>;
}

export function PostRequirementModal({
  lang,
  open,
  defaultArea,
  detectingLocation = false,
  onDetectLocation,
  onClose,
  onSubmit,
}: PostRequirementModalProps) {
  const [title, setTitle] = useState('');
  const [trade, setTrade] = useState<Trade>('Electrician');
  const [area, setArea] = useState(defaultArea || 'Sector 56');
  const [urgency, setUrgency] = useState<UrgencyOption>('Today');
  const [details, setDetails] = useState('');
  const [photoUrls, setPhotoUrls] = useState<string[]>([]);
  const [uploadingPhotos, setUploadingPhotos] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (defaultArea) setArea(defaultArea);
  }, [defaultArea]);

  if (!open) return null;

  const handleFilesSelected = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setError('');
    const remainingSlots = 4 - photoUrls.length;
    if (remainingSlots <= 0) {
      setError('You can attach up to 4 photos per work request.');
      return;
    }
    const chosen = Array.from(files).slice(0, remainingSlots);
    setUploadingPhotos(true);
    try {
      const uploaded: string[] = [];
      for (const file of chosen) {
        const url = await uploadProfilePhotoFile(file);
        uploaded.push(url);
      }
      setPhotoUrls((prev) => [...prev, ...uploaded].slice(0, 4));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Photo upload failed.');
    } finally {
      setUploadingPhotos(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const parsed = serviceRequestInputSchema.safeParse({
      title,
      trade,
      area,
      urgency,
      details,
      photoUrls,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message || 'Please complete all fields.');
      return;
    }
    setSubmitting(true);
    try {
      await onSubmit(parsed.data);
      setTitle('');
      setDetails('');
      setPhotoUrls([]);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not post requirement.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#152720]/60 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="post-req-title"
      onClick={onClose}
    >
      <div
        className="bg-white border border-[#e5e6df] rounded-2xl w-full max-w-md max-h-[90vh] overflow-y-auto p-6 relative"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="absolute right-4 top-4 w-8 h-8 rounded-full bg-[#f0eee8] grid place-items-center"
        >
          <X className="w-4 h-4" />
        </button>
        <h2 id="post-req-title" className="text-xl font-bold text-[#172b26] mb-1">
          {getTranslation(lang).postRequirement}
        </h2>
        <p className="text-xs text-[#5e6d67] mb-4">Tell nearby skilled Service Professionals what work you need done.</p>

        <form onSubmit={handleSubmit} className="space-y-3">
          <label className="block">
            <span className="text-xs font-semibold text-[#5e6d67]">What work do you need?</span>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Fix a leaking kitchen tap"
              className="mt-1 w-full rounded-xl border border-[#e5e6df] px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#176b50]"
            />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="text-xs font-semibold text-[#5e6d67]">Trade</span>
              <select
                value={trade}
                onChange={(e) => setTrade(e.target.value as Trade)}
                className="mt-1 w-full rounded-xl border border-[#e5e6df] px-3 py-2.5 text-sm bg-white"
              >
                {TRADES.map((tr) => (
                  <option key={tr} value={tr}>
                    {TRADE_SINGULAR[tr][lang]}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="text-xs font-semibold text-[#5e6d67]">When?</span>
              <select
                value={urgency}
                onChange={(e) => setUrgency(e.target.value as UrgencyOption)}
                className="mt-1 w-full rounded-xl border border-[#e5e6df] px-3 py-2.5 text-sm bg-white"
              >
                {URGENCY_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {URGENCY_LABELS[opt][lang]}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div>
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#5e6d67]">Neighbourhood / Sector</span>
              {onDetectLocation && (
                <button
                  type="button"
                  disabled={detectingLocation}
                  onClick={async () => {
                    const loc = await onDetectLocation();
                    if (loc) setArea(loc.area);
                  }}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#176b50] hover:underline"
                >
                  <LocateFixed className="w-3 h-3" />
                  <span>{detectingLocation ? 'Detecting...' : getTranslation(lang).detectLocation}</span>
                </button>
              )}
            </div>
            <input
              type="text"
              required
              value={area}
              onChange={(e) => setArea(e.target.value)}
              className="mt-1 w-full rounded-xl border border-[#e5e6df] px-3.5 py-2.5 text-sm"
            />
          </div>
          <label className="block">
            <span className="text-xs font-semibold text-[#5e6d67]">Details</span>
            <textarea
              rows={3}
              required
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              placeholder="Share details so Service Professionals can respond accurately..."
              className="mt-1 w-full rounded-xl border border-[#e5e6df] px-3.5 py-2.5 text-sm"
            />
          </label>

          {/* Work Photo Upload Option */}
          <div>
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <span className="text-xs font-semibold text-[#5e6d67]">
                {getTranslation(lang).uploadReqPhotos}
              </span>
              <span className="text-[11px] font-mono-tabular text-[#5e6d67]">
                {photoUrls.length}/4
              </span>
            </div>
            <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#e5e6df] bg-[#f7f6f2] text-xs font-semibold text-[#172b26] hover:border-[#176b50] cursor-pointer">
              <Upload className="w-3.5 h-3.5 text-[#176b50]" />
              <span>{uploadingPhotos ? 'Uploading...' : 'Choose photo(s)'}</span>
              <input
                type="file"
                multiple
                accept="image/jpeg,image/png,image/webp"
                disabled={uploadingPhotos || photoUrls.length >= 4}
                onChange={(e) => {
                  void handleFilesSelected(e.target.files);
                  e.target.value = '';
                }}
                className="sr-only"
              />
            </label>
            {photoUrls.length > 0 && (
              <div className="mt-2.5 grid grid-cols-4 gap-2">
                {photoUrls.map((url, idx) => (
                  <div
                    key={`${url}-${idx}`}
                    className="relative h-16 rounded-lg overflow-hidden border border-[#e5e6df] bg-[#f7f6f2]"
                  >
                    <img
                      src={url}
                      alt={`Uploaded work reference ${idx + 1}`}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                    <button
                      type="button"
                      onClick={() => setPhotoUrls((prev) => prev.filter((_, i) => i !== idx))}
                      aria-label="Remove uploaded photo"
                      className="absolute top-1 right-1 w-5 h-5 rounded-full bg-black/70 text-white grid place-items-center text-[10px]"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {error && <p className="text-xs text-red-700">{error}</p>}
          <button
            type="submit"
            disabled={submitting || uploadingPhotos}
            className="w-full py-3 rounded-xl bg-[#176b50] text-white text-xs font-semibold hover:bg-[#135942] disabled:opacity-50"
          >
            {submitting ? 'Posting...' : getTranslation(lang).postRequirement}
          </button>
        </form>
      </div>
    </div>
  );
}

interface RespondRequestModalProps {
  request: ServiceRequest | null;
  onClose: () => void;
  onSubmit: (request: ServiceRequest, message: string) => Promise<void>;
}

export function RespondRequestModal({ request, onClose, onSubmit }: RespondRequestModalProps) {
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  if (!request) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const parsed = requestResponseInputSchema.safeParse({ message });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message || 'Enter a message (min 5 characters).');
      return;
    }
    setSubmitting(true);
    try {
      await onSubmit(request, parsed.data.message);
      setMessage('');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send response.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#152720]/60 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      onClick={onClose}
    >
      <div className="bg-white border border-[#e5e6df] rounded-2xl w-full max-w-md p-6 relative" onClick={(e) => e.stopPropagation()}>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="absolute right-4 top-4 w-8 h-8 rounded-full bg-[#f0eee8] grid place-items-center"
        >
          <X className="w-4 h-4" />
        </button>
        <h2 className="text-xl font-bold text-[#172b26] mb-1">Respond to request</h2>
        <p className="text-xs text-[#5e6d67] mb-4">
          {request.title} · {request.area}
        </p>
        <form onSubmit={handleSubmit} className="space-y-3">
          <label className="block">
            <span className="text-xs font-semibold text-[#5e6d67]">Message to customer</span>
            <textarea
              rows={3}
              required
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Share when you are available and how you can help..."
              className="mt-1 w-full rounded-xl border border-[#e5e6df] px-3.5 py-2.5 text-sm"
            />
          </label>
          {error && <p className="text-xs text-red-700">{error}</p>}
          <button
            type="submit"
            disabled={submitting}
            className="w-full py-3 rounded-xl bg-[#176b50] text-white text-xs font-semibold hover:bg-[#135942] disabled:opacity-50"
          >
            {submitting ? 'Sending...' : 'Send response'}
          </button>
        </form>
      </div>
    </div>
  );
}

interface AccountModalProps {
  lang: Lang;
  open: boolean;
  user: UserProfile | null;
  onClose: () => void;
  onSaveAccount: (payload: {
    name: string;
    phone: string;
    area: string;
    role: 'customer' | 'worker';
    preferredLang: Lang;
    photoUrl?: string;
  }) => Promise<void>;
  onSignOut: () => Promise<void>;
}

export function AccountModal({
  lang,
  open,
  user,
  onClose,
  onSaveAccount,
  onSignOut,
}: AccountModalProps) {
  const t = getTranslation(lang);
  const [name, setName] = useState(user?.name || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [area, setArea] = useState(user?.area || 'Gurugram');
  const [role, setRole] = useState<'customer' | 'worker'>(user?.role === 'worker' ? 'worker' : 'customer');
  const [preferredLang, setPreferredLang] = useState<Lang>(user?.preferredLang || lang);
  const [photoUrl, setPhotoUrl] = useState(user?.photoUrl || '');
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (user) {
      setName(user.name);
      setPhone(user.phone);
      setArea(user.area);
      setRole(user.role === 'worker' ? 'worker' : 'customer');
      setPreferredLang(user.preferredLang);
      setPhotoUrl(user.photoUrl || '');
    }
  }, [user]);

  if (!open || !user) return null;

  const handlePhotoFileChange = async (file: File | null) => {
    if (!file) return;
    setError('');
    setUploadingPhoto(true);
    try {
      const url = await uploadProfilePhotoFile(file);
      setPhotoUrl(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Profile picture upload failed.');
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const parsed = userUpdateSchema.safeParse({ name, phone, area, role, preferredLang, photoUrl });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message || 'Check your account details.');
      return;
    }
    setSaving(true);
    try {
      await onSaveAccount(parsed.data);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update account.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#152720]/60 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      onClick={onClose}
    >
      <div
        className="bg-white border border-[#e5e6df] rounded-2xl w-full max-w-md max-h-[90vh] overflow-y-auto p-6 relative"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="absolute right-4 top-4 w-8 h-8 rounded-full bg-[#f0eee8] grid place-items-center"
        >
          <X className="w-4 h-4" />
        </button>
        <h2 className="text-xl font-bold text-[#172b26] mb-3">{t.accountSettings}</h2>

        {/* User Name with PIC and Role underneath */}
        <div className="mb-4 rounded-xl bg-[#f7f6f2] border border-[#e5e6df] p-3.5">
          <p className="text-sm font-bold text-[#172b26]">{name || user.name}</p>
          <div className="mt-1.5 flex items-center gap-2.5">
            <UserAvatar name={name || user.name} photoUrl={photoUrl} size="sm" />
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#176b50]">
                {user.role === 'admin'
                  ? formatRoleLabel('admin', lang)
                  : formatRoleLabel(role, lang)}
              </p>
              <p className="text-[11px] text-[#5e6d67] truncate">{user.email}</p>
            </div>
          </div>
        </div>

        <form onSubmit={handleSave} className="space-y-3">
          <div>
            <span className="text-xs font-semibold text-[#5e6d67] block mb-1">{t.profilePicLabel}</span>
            <div className="flex items-center gap-3">
              <UserAvatar name={name || user.name} photoUrl={photoUrl} size="md" />
              <div className="flex-1 space-y-1.5">
                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#f0eee8] text-xs font-semibold text-[#172b26] hover:bg-[#e5e6df] cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  <span>{uploadingPhoto ? 'Uploading...' : 'Upload photo'}</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    disabled={uploadingPhoto}
                    onChange={(e) => void handlePhotoFileChange(e.target.files?.[0] || null)}
                    className="sr-only"
                  />
                </label>
                {photoUrl && (
                  <button
                    type="button"
                    onClick={() => setPhotoUrl('')}
                    className="ml-2 text-[11px] font-semibold text-[#5e6d67] hover:text-red-700"
                  >
                    Remove
                  </button>
                )}
              </div>
            </div>
          </div>

          <label className="block">
            <span className="text-xs font-semibold text-[#5e6d67]">Display name</span>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="mt-1 w-full rounded-xl border border-[#e5e6df] px-3.5 py-2.5 text-sm"
            />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="text-xs font-semibold text-[#5e6d67]">Phone (optional)</span>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 98..."
                className="mt-1 w-full rounded-xl border border-[#e5e6df] px-3.5 py-2.5 text-sm"
              />
            </label>
            <label className="block">
              <span className="text-xs font-semibold text-[#5e6d67]">Sector / Area</span>
              <input
                type="text"
                required
                value={area}
                onChange={(e) => setArea(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[#e5e6df] px-3.5 py-2.5 text-sm"
              />
            </label>
          </div>
          {user.role !== 'admin' && (
            <label className="block">
              <span className="text-xs font-semibold text-[#5e6d67]">Primary role</span>
              <select
                value={role}
                onChange={(e) => setRole(e.target.value as 'customer' | 'worker')}
                className="mt-1 w-full rounded-xl border border-[#e5e6df] px-3 py-2.5 text-sm bg-white"
              >
                <option value="customer">Customer</option>
                <option value="worker">Service Professional</option>
              </select>
            </label>
          )}
          <label className="block">
            <span className="text-xs font-semibold text-[#5e6d67]">Preferred language</span>
            <select
              value={preferredLang}
              onChange={(e) => setPreferredLang(e.target.value as Lang)}
              className="mt-1 w-full rounded-xl border border-[#e5e6df] px-3 py-2.5 text-sm bg-white"
            >
              <option value="en">English</option>
              <option value="hi">हिन्दी (Hindi)</option>
            </select>
          </label>
          {error && <p className="text-xs text-red-700">{error}</p>}
          <div className="pt-2 flex items-center gap-3">
            <button
              type="submit"
              disabled={saving || uploadingPhoto}
              className="flex-1 py-2.5 rounded-xl bg-[#176b50] text-white text-xs font-semibold hover:bg-[#135942] disabled:opacity-50"
            >
              {saving ? 'Saving...' : 'Save changes'}
            </button>
            <button
              type="button"
              onClick={onSignOut}
              className="px-4 py-2.5 rounded-xl border border-[#e5e6df] text-xs font-semibold text-[#172b26] hover:bg-[#f0eee8]"
            >
              {t.signOut}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
