import { useEffect, useMemo, useState } from 'react';
import { Bell, CheckCircle2, LocateFixed, MessageSquareReply, Trash2, Upload } from 'lucide-react';
import { uploadProfilePhotoFile } from '../lib/firestoreService.ts';
import type { DetectedLocation } from '../lib/useLocationDetection.ts';
import {
  TRADES,
  isRequestComplete,
  reviewReplyInputSchema,
  workerPhotoInputSchema,
  workerProfileInputSchema,
  type DirectInquiry,
  type Lang,
  type RequestResponse,
  type ServiceRequest,
  type Trade,
  type UserProfile,
  type WorkerPhoto,
  type WorkerProfile,
  type WorkerReview,
} from '../shared/contracts.ts';
import {
  TRADE_SINGULAR,
  URGENCY_LABELS,
  formatRoleLabel,
  getTranslation,
} from '../shared/i18n.ts';
import { isRequestRelevantToWorker } from '../shared/location.ts';
import { RequestThreadChat } from './RequestThreadChat.tsx';
import { UserAvatar } from './UserAvatar.tsx';

interface WorkerHubViewProps {
  lang: Lang;
  user: UserProfile | null;
  myWorkerProfile: WorkerProfile | null;
  myPhotos: WorkerPhoto[];
  allRequests: ServiceRequest[];
  reviews: WorkerReview[];
  sentResponses: RequestResponse[];
  incomingInquiries: DirectInquiry[];
  detectingLocation: boolean;
  onDetectLocation: () => Promise<DetectedLocation | null>;
  onSignIn: () => void;
  onSaveWorkerProfile: (payload: {
    name: string;
    trade: Trade;
    area: string;
    yearsExperience: number;
    bio: string;
    experienceSummary: string;
    skills: string[];
    emoji: string;
    isAvailableToday: boolean;
    photoUrl?: string;
  }) => Promise<void>;
  onCompleteAssignedRequest: (requestId: string) => Promise<void>;
  onReplyToReview: (reviewId: string, reply: string) => Promise<void>;
  onUploadPhoto: (file: File, caption: string, alt: string) => Promise<void>;
  onDeletePhoto: (photoId: string) => Promise<void>;
  onOpenRespondRequest: (request: ServiceRequest) => void;
  onUpdateInquiryStatus: (inquiryId: string, status: 'viewed' | 'closed') => Promise<void>;
}

const WORKER_EMOJIS = ['👨🏽‍🔧', '👩🏽‍🔧', '🧑🏽‍🎨', '👩🏽‍🍳', '🧑🏽‍✈️', '👷🏽', '🧑🏽‍🌾', '🧑🏽‍🏭', '👩🏽‍⚕️', '🧰'];

export function WorkerHubView({
  lang,
  user,
  myWorkerProfile,
  myPhotos,
  allRequests,
  reviews,
  sentResponses,
  incomingInquiries,
  detectingLocation,
  onDetectLocation,
  onSignIn,
  onSaveWorkerProfile,
  onCompleteAssignedRequest,
  onReplyToReview,
  onUploadPhoto,
  onDeletePhoto,
  onOpenRespondRequest,
  onUpdateInquiryStatus,
}: WorkerHubViewProps) {
  const t = getTranslation(lang);

  const [name, setName] = useState(myWorkerProfile?.name || user?.name || '');
  const [trade, setTrade] = useState<Trade>(myWorkerProfile?.trade || 'Electrician');
  const [area, setArea] = useState(myWorkerProfile?.area || user?.area || 'Sector 56');
  const [yearsExperience, setYearsExperience] = useState(myWorkerProfile?.yearsExperience ?? 3);
  const [bio, setBio] = useState(
    myWorkerProfile?.bio ||
      'Skilled local Service Professional taking on residential and commercial work in Gurugram.',
  );
  const [experienceSummary, setExperienceSummary] = useState(
    myWorkerProfile?.experienceSummary || '',
  );
  const [skillsText, setSkillsText] = useState(
    myWorkerProfile?.skills.join(', ') || 'Wiring, Repairs, Maintenance',
  );
  const [emoji, setEmoji] = useState(myWorkerProfile?.emoji || '🧰');
  const [photoUrl, setPhotoUrl] = useState(myWorkerProfile?.photoUrl || user?.photoUrl || '');
  const [uploadingPic, setUploadingPic] = useState(false);
  const [isAvailableToday, setIsAvailableToday] = useState(
    myWorkerProfile?.isAvailableToday ?? true,
  );
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileError, setProfileError] = useState('');

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [caption, setCaption] = useState('');
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const [busyJobId, setBusyJobId] = useState<string | null>(null);
  const [requestFilterMode, setRequestFilterMode] = useState<'matching' | 'tagged' | 'all'>('matching');
  const [replyDraftByReviewId, setReplyDraftByReviewId] = useState<Record<string, string>>({});
  const [replyErrorByReviewId, setReplyErrorByReviewId] = useState<Record<string, string>>({});
  const [replyBusyId, setReplyBusyId] = useState<string | null>(null);

  useEffect(() => {
    if (myWorkerProfile) {
      setName(myWorkerProfile.name);
      setTrade(myWorkerProfile.trade);
      setArea(myWorkerProfile.area);
      setYearsExperience(myWorkerProfile.yearsExperience);
      setBio(myWorkerProfile.bio);
      setExperienceSummary(myWorkerProfile.experienceSummary);
      setSkillsText(myWorkerProfile.skills.join(', '));
      setEmoji(myWorkerProfile.emoji);
      setPhotoUrl(myWorkerProfile.photoUrl || user?.photoUrl || '');
      setIsAvailableToday(myWorkerProfile.isAvailableToday);
    } else if (user) {
      setName(user.name);
      setArea(user.area || 'Gurugram');
      setPhotoUrl(user.photoUrl || '');
    }
  }, [myWorkerProfile, user]);

  const activeDraftWorker = useMemo(
    () => ({
      trade: myWorkerProfile?.trade || trade,
      skills:
        myWorkerProfile?.skills ||
        skillsText
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
    }),
    [myWorkerProfile, trade, skillsText],
  );

  // Strictly only Open requests can be responded to
  const openRequestsAll = useMemo(
    () => allRequests.filter((r) => r.status === 'open'),
    [allRequests],
  );

  const taggedOpenRequests = useMemo(() => {
    if (!myWorkerProfile) return [];
    return openRequestsAll.filter((r) => r.taggedWorkerIds?.includes(myWorkerProfile.id));
  }, [openRequestsAll, myWorkerProfile]);

  const matchingOpenRequests = useMemo(() => {
    return openRequestsAll
      .map((req) => ({
        req,
        match: isRequestRelevantToWorker(req, activeDraftWorker),
      }))
      .filter((entry) => entry.match.relevant);
  }, [openRequestsAll, activeDraftWorker]);

  const assignedJobs = useMemo(() => {
    if (!myWorkerProfile) return [];
    return allRequests.filter(
      (r) => r.status === 'assigned' && r.assignedWorkerId === myWorkerProfile.id,
    );
  }, [allRequests, myWorkerProfile]);

  const completedPastRequests = useMemo(() => {
    if (!myWorkerProfile) return [];
    return allRequests.filter(
      (r) => isRequestComplete(r.status) && r.assignedWorkerId === myWorkerProfile.id,
    );
  }, [allRequests, myWorkerProfile]);

  const myReviews = useMemo(() => {
    if (!myWorkerProfile) return [];
    return reviews.filter((rev) => rev.workerId === myWorkerProfile.id && !rev.isHidden);
  }, [reviews, myWorkerProfile]);

  if (!user) {
    return (
      <div className="max-w-[900px] mx-auto px-6 py-16">
        <div className="bg-white border border-[#e5e6df] rounded-2xl p-8 text-center">
          <h1 className="text-2xl font-bold text-[#172b26] mb-2">{t.workerHubTitle}</h1>
          <p className="text-sm text-[#5e6d67] max-w-md mx-auto mb-6">{t.authPromptDesc}</p>
          <button
            type="button"
            onClick={onSignIn}
            className="px-5 py-3 rounded-xl bg-[#176b50] text-white text-xs font-semibold hover:bg-[#135942] transition-colors"
          >
            {t.signIn}
          </button>
        </div>
      </div>
    );
  }

  const handleProfilePicUpload = async (file: File | null) => {
    if (!file) return;
    setProfileError('');
    setUploadingPic(true);
    try {
      const url = await uploadProfilePhotoFile(file);
      setPhotoUrl(url);
    } catch (err) {
      setProfileError(err instanceof Error ? err.message : 'Profile picture upload failed.');
    } finally {
      setUploadingPic(false);
    }
  };

  const handleProfileSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileError('');
    const skills = skillsText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    const parsed = workerProfileInputSchema.safeParse({
      name,
      trade,
      area,
      yearsExperience: Number(yearsExperience),
      bio,
      experienceSummary,
      skills,
      emoji,
      isAvailableToday,
      photoUrl,
    });

    if (!parsed.success) {
      setProfileError(parsed.error.issues[0]?.message || 'Please check your profile fields.');
      return;
    }

    setSavingProfile(true);
    try {
      await onSaveWorkerProfile(parsed.data);
    } catch (err) {
      setProfileError(
        err instanceof Error ? err.message : 'Could not save Service Professional profile.',
      );
    } finally {
      setSavingProfile(false);
    }
  };

  const handlePhotoUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    setUploadError('');
    if (!myWorkerProfile) {
      setUploadError(
        'Save your Service Professional profile first before uploading portfolio photos.',
      );
      return;
    }
    if (!selectedFile) {
      setUploadError('Select a JPEG, PNG, or WebP image file first.');
      return;
    }
    const parsedMeta = workerPhotoInputSchema.safeParse({
      caption,
      alt: `${myWorkerProfile.trade} completed work: ${caption}`,
    });
    if (!parsedMeta.success) {
      setUploadError(
        parsedMeta.error.issues[0]?.message || 'Enter a short caption (2–140 characters).',
      );
      return;
    }

    setUploading(true);
    try {
      await onUploadPhoto(selectedFile, parsedMeta.data.caption, parsedMeta.data.alt);
      setSelectedFile(null);
      setCaption('');
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setUploading(false);
    }
  };

  const handleReplySubmit = async (e: React.FormEvent, reviewId: string) => {
    e.preventDefault();
    setReplyErrorByReviewId((prev) => ({ ...prev, [reviewId]: '' }));
    const parsed = reviewReplyInputSchema.safeParse({ reply: replyDraftByReviewId[reviewId] || '' });
    if (!parsed.success) {
      setReplyErrorByReviewId((prev) => ({
        ...prev,
        [reviewId]: parsed.error.issues[0]?.message || 'Enter at least 2 characters.',
      }));
      return;
    }
    setReplyBusyId(reviewId);
    try {
      await onReplyToReview(reviewId, parsed.data.reply);
      setReplyDraftByReviewId((prev) => ({ ...prev, [reviewId]: '' }));
    } catch (err) {
      setReplyErrorByReviewId((prev) => ({
        ...prev,
        [reviewId]: err instanceof Error ? err.message : 'Could not post review response.',
      }));
    } finally {
      setReplyBusyId(null);
    }
  };

  const displayedOpenRequests =
    requestFilterMode === 'matching'
      ? matchingOpenRequests
      : requestFilterMode === 'tagged'
        ? taggedOpenRequests.map((req) => ({
            req,
            match: isRequestRelevantToWorker(req, activeDraftWorker),
          }))
        : openRequestsAll.map((req) => ({
            req,
            match: isRequestRelevantToWorker(req, activeDraftWorker),
          }));

  return (
    <div className="max-w-[1200px] mx-auto px-6 py-10 space-y-10">
      <div className="pb-6 border-b border-[#e5e6df] flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#172b26]">{t.workerHubTitle}</h1>
          <div className="mt-2">
            <p className="text-sm font-bold text-[#172b26]">{name || user.name}</p>
            <div className="mt-1 flex items-center gap-2 text-xs font-semibold text-[#176b50]">
              <UserAvatar name={name || user.name} photoUrl={photoUrl} fallbackEmoji={emoji} size="sm" />
              <span>{formatRoleLabel('worker', lang)}</span>
            </div>
          </div>
          <p className="text-sm text-[#5e6d67] mt-2">{t.workerHubSub}</p>
        </div>
        {myWorkerProfile && (
          <p className="text-xs font-semibold text-[#176b50]">
            {myWorkerProfile.verificationStatus === 'verified'
              ? t.verificationVerified
              : myWorkerProfile.verificationStatus === 'suspended'
                ? t.verificationSuspended
                : t.verificationPending}
          </p>
        )}
      </div>

      {/* Tagged Notification Banner */}
      {myWorkerProfile && taggedOpenRequests.length > 0 && (
        <div className="rounded-2xl bg-[#e6f1eb] border border-[#176b50]/25 px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Bell className="w-5 h-5 text-[#176b50] shrink-0" />
            <p className="text-xs sm:text-sm text-[#172b26]">
              <strong>
                You were tagged by a customer on {taggedOpenRequests.length} Open{' '}
                {taggedOpenRequests.length === 1 ? 'request' : 'requests'}.
              </strong>{' '}
              Respond directly to open a 1-to-1 conversation.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setRequestFilterMode('tagged')}
            className="px-3.5 py-2 rounded-lg bg-[#176b50] text-white text-xs font-semibold hover:bg-[#135942] whitespace-nowrap self-start sm:self-auto"
          >
            View {t.taggedForYou}
          </button>
        </div>
      )}

      {/* Skill-Relevant Open Work Requests + 1-to-1 Threads + Assigned/Complete Jobs */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <section className="lg:col-span-7 bg-white border border-[#e5e6df] rounded-2xl p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <h2 className="text-lg font-bold text-[#172b26]">{t.relevantOpenRequests}</h2>
            <div className="flex flex-wrap items-center gap-1 p-1 bg-[#f0eee8] rounded-lg text-xs">
              <button
                type="button"
                onClick={() => setRequestFilterMode('matching')}
                className={`px-3 py-1.5 rounded-md font-semibold transition-colors ${
                  requestFilterMode === 'matching' ? 'bg-white text-[#172b26]' : 'text-[#5e6d67]'
                }`}
              >
                Skill match ({matchingOpenRequests.length})
              </button>
              <button
                type="button"
                onClick={() => setRequestFilterMode('tagged')}
                className={`px-3 py-1.5 rounded-md font-semibold transition-colors ${
                  requestFilterMode === 'tagged' ? 'bg-white text-[#172b26]' : 'text-[#5e6d67]'
                }`}
              >
                {t.taggedForYou} ({taggedOpenRequests.length})
              </button>
              <button
                type="button"
                onClick={() => setRequestFilterMode('all')}
                className={`px-3 py-1.5 rounded-md font-semibold transition-colors ${
                  requestFilterMode === 'all' ? 'bg-white text-[#172b26]' : 'text-[#5e6d67]'
                }`}
              >
                {t.allOpenRequests} ({openRequestsAll.length})
              </button>
            </div>
          </div>

          {!myWorkerProfile && (
            <p className="text-xs text-[#5e6d67] bg-[#f7f6f2] rounded-xl p-3 mb-4">
              Save your Service Professional profile below with your trade and skills so you can respond directly to Open requests.
            </p>
          )}

          {displayedOpenRequests.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#d4d8cf] p-6 text-center text-xs text-[#5e6d67]">
              {requestFilterMode === 'tagged'
                ? 'No customers have tagged you on an Open request yet.'
                : `No Open requests currently match ${TRADE_SINGULAR[activeDraftWorker.trade][lang]}. Try switching to "${t.allOpenRequests}" or add more skills to your profile.`}
            </div>
          ) : (
            <div className="space-y-3">
              {displayedOpenRequests.map(({ req, match }) => {
                const existingResp = sentResponses.find((r) => r.requestId === req.id);
                const isTaggedForMe = Boolean(
                  myWorkerProfile && req.taggedWorkerIds?.includes(myWorkerProfile.id),
                );
                return (
                  <div key={req.id} className="rounded-xl bg-[#f7f6f2] p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[#176b50]">
                          {TRADE_SINGULAR[req.trade][lang]} · {req.area} · {URGENCY_LABELS[req.urgency][lang]}
                          {match.reason ? ` · ${match.reason}` : ''}
                          {isTaggedForMe ? ` · ${t.taggedForYou}` : ''}
                        </p>
                        <h3 className="text-sm font-bold text-[#172b26] mt-0.5">{req.title}</h3>
                        <p className="text-xs text-[#5e6d67] mt-1">{req.details}</p>
                        {req.photoUrls && req.photoUrls.length > 0 && (
                          <div className="mt-2.5 flex flex-wrap gap-2">
                            {req.photoUrls.map((url, idx) => (
                              <a
                                key={`${url}-${idx}`}
                                href={url}
                                target="_blank"
                                rel="noreferrer"
                                className="block w-14 h-14 rounded-lg overflow-hidden border border-[#e5e6df] bg-white"
                              >
                                <img
                                  src={url}
                                  alt={`${req.title} photo ${idx + 1}`}
                                  referrerPolicy="no-referrer"
                                  className="w-full h-full object-cover"
                                />
                              </a>
                            ))}
                          </div>
                        )}
                      </div>
                      {existingResp ? (
                        <span className="text-xs font-semibold text-[#176b50] whitespace-nowrap shrink-0">
                          {t.alreadyResponded}
                        </span>
                      ) : (
                        <button
                          type="button"
                          disabled={!myWorkerProfile || req.isBaselineOnly || req.status !== 'open'}
                          onClick={() => onOpenRespondRequest(req)}
                          className="px-3 py-1.5 rounded-lg bg-[#176b50] text-white text-xs font-semibold disabled:opacity-50 whitespace-nowrap shrink-0"
                        >
                          {t.respondAction}
                        </button>
                      )}
                    </div>

                    {existingResp && (
                      <RequestThreadChat
                        lang={lang}
                        response={existingResp}
                        requestStatus={req.status}
                        currentUserUid={user.uid}
                        currentUserName={myWorkerProfile?.name || user.name}
                        currentUserRole="worker"
                        peerName={req.customerName}
                      />
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Assigned Active Jobs (can mark Complete!) & Past Completed Requests */}
        <section className="lg:col-span-5 space-y-6">
          <div className="bg-white border border-[#e5e6df] rounded-2xl p-6">
            <h2 className="text-base font-bold text-[#172b26] mb-3">
              {t.activeAssignedJobs}{' '}
              <span className="font-mono-tabular text-xs text-[#5e6d67]">({assignedJobs.length})</span>
            </h2>
            {assignedJobs.length === 0 ? (
              <p className="text-xs text-[#5e6d67]">No active assigned jobs at the moment.</p>
            ) : (
              <div className="space-y-3">
                {assignedJobs.map((job) => (
                  <div key={job.id} className="rounded-xl bg-[#f7f6f2] p-3.5 text-xs space-y-2.5">
                    <div>
                      <p className="font-bold text-[#172b26]">{job.title}</p>
                      <p className="text-[#5e6d67] mt-0.5">
                        {job.customerName} · {job.area} · {URGENCY_LABELS[job.urgency][lang]}
                      </p>
                      <p className="text-[#5e6d67] mt-1">{job.details}</p>
                      {job.photoUrls && job.photoUrls.length > 0 && (
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {job.photoUrls.map((url, idx) => (
                            <a
                              key={`${url}-${idx}`}
                              href={url}
                              target="_blank"
                              rel="noreferrer"
                              className="block w-12 h-12 rounded-lg overflow-hidden border border-[#e5e6df] bg-white"
                            >
                              <img
                                src={url}
                                alt={`${job.title} photo ${idx + 1}`}
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-cover"
                              />
                            </a>
                          ))}
                        </div>
                      )}
                    </div>
                    <button
                      type="button"
                      disabled={busyJobId === job.id}
                      onClick={async () => {
                        setBusyJobId(job.id);
                        try {
                          await onCompleteAssignedRequest(job.id);
                        } finally {
                          setBusyJobId(null);
                        }
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#176b50] text-white text-xs font-semibold hover:bg-[#135942] disabled:opacity-50"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>{busyJobId === job.id ? 'Updating...' : t.markCompleted}</span>
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-white border border-[#e5e6df] rounded-2xl p-6">
            <h2 className="text-base font-bold text-[#172b26] mb-3">
              {t.pastCompletedRequests}{' '}
              <span className="font-mono-tabular text-xs text-[#5e6d67]">({completedPastRequests.length})</span>
            </h2>
            {completedPastRequests.length === 0 ? (
              <p className="text-xs text-[#5e6d67]">
                Assigned jobs marked Complete by you or the customer will appear here.
              </p>
            ) : (
              <div className="space-y-3">
                {completedPastRequests.map((job) => {
                  const linkedReview = myReviews.find((rev) => rev.requestId === job.id);
                  return (
                    <div key={job.id} className="rounded-xl bg-[#f7f6f2] p-3.5 space-y-2.5">
                      <div>
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-semibold text-[#176b50] inline-flex items-center gap-1">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Complete</span>
                          </span>
                          <span className="text-[#5e6d67]">{job.area}</span>
                        </div>
                        <h3 className="text-sm font-bold text-[#172b26] mt-1">{job.title}</h3>
                        <p className="text-xs text-[#5e6d67] mt-0.5">
                          Customer: {job.customerName} · {job.details}
                        </p>
                      </div>

                      {linkedReview && (
                        <div className="rounded-lg bg-white border border-[#e5e6df] p-3 text-xs space-y-2">
                          <div className="flex items-center justify-between">
                            <span className="font-semibold text-[#172b26]">
                              Customer rating &amp; review
                            </span>
                            <span className="font-mono-tabular font-semibold text-[#c26537]">
                              ★ {linkedReview.rating}.0
                            </span>
                          </div>
                          <p className="text-[#5e6d67]">{linkedReview.comment}</p>

                          {linkedReview.workerReply ? (
                            <div className="pt-2 border-t border-[#eff0eb]">
                              <p className="font-semibold text-[#176b50]">Your response:</p>
                              <p className="text-[#5e6d67] mt-0.5">{linkedReview.workerReply}</p>
                            </div>
                          ) : (
                            <form
                              onSubmit={(e) => void handleReplySubmit(e, linkedReview.id)}
                              className="pt-2 border-t border-[#eff0eb] space-y-2"
                            >
                              <textarea
                                rows={2}
                                value={replyDraftByReviewId[linkedReview.id] || ''}
                                onChange={(e) =>
                                  setReplyDraftByReviewId((prev) => ({
                                    ...prev,
                                    [linkedReview.id]: e.target.value,
                                  }))
                                }
                                placeholder="Write a response to this customer's review..."
                                className="w-full rounded-lg border border-[#e5e6df] px-2.5 py-1.5 text-xs"
                              />
                              {replyErrorByReviewId[linkedReview.id] && (
                                <p className="text-[11px] text-red-700">
                                  {replyErrorByReviewId[linkedReview.id]}
                                </p>
                              )}
                              <button
                                type="submit"
                                disabled={replyBusyId === linkedReview.id}
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#176b50] text-white text-[11px] font-semibold hover:bg-[#135942] disabled:opacity-50"
                              >
                                <MessageSquareReply className="w-3 h-3" />
                                <span>
                                  {replyBusyId === linkedReview.id
                                    ? 'Posting...'
                                    : t.respondToReview}
                                </span>
                              </button>
                            </form>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Service Professional Profile Editor & Portfolio Uploader */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <section className="lg:col-span-7 bg-white border border-[#e5e6df] rounded-2xl p-6">
          <h2 className="text-lg font-bold text-[#172b26] mb-4">Service Professional Profile</h2>
          <form onSubmit={handleProfileSave} className="space-y-4">
            <div className="flex items-center gap-4 rounded-xl bg-[#f7f6f2] p-3.5">
              <UserAvatar name={name || user.name} photoUrl={photoUrl} fallbackEmoji={emoji} size="lg" />
              <div className="space-y-1">
                <p className="text-xs font-semibold text-[#172b26]">{t.profilePicLabel}</p>
                <div className="flex items-center gap-2">
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-[#e5e6df] text-xs font-semibold text-[#172b26] hover:border-[#176b50] cursor-pointer">
                    <Upload className="w-3.5 h-3.5" />
                    <span>{uploadingPic ? 'Uploading...' : 'Upload photo'}</span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      disabled={uploadingPic}
                      onChange={(e) => void handleProfilePicUpload(e.target.files?.[0] || null)}
                      className="sr-only"
                    />
                  </label>
                  {photoUrl && (
                    <button
                      type="button"
                      onClick={() => setPhotoUrl('')}
                      className="text-xs font-semibold text-[#5e6d67] hover:text-red-700"
                    >
                      Remove
                    </button>
                  )}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="block">
                <span className="text-xs font-semibold text-[#5e6d67]">Full Name</span>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#e5e6df] px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#176b50]"
                />
              </label>
              <label className="block">
                <span className="text-xs font-semibold text-[#5e6d67]">Primary Trade</span>
                <select
                  value={trade}
                  onChange={(e) => setTrade(e.target.value as Trade)}
                  className="mt-1 w-full rounded-xl border border-[#e5e6df] px-3.5 py-2.5 text-sm bg-white focus:outline-none focus:border-[#176b50]"
                >
                  {TRADES.map((tr) => (
                    <option key={tr} value={tr}>
                      {TRADE_SINGULAR[tr][lang]}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="sm:col-span-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#5e6d67]">Sector / Neighbourhood</span>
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
                    <span>{detectingLocation ? t.detectingLocation : t.detectLocation}</span>
                  </button>
                </div>
                <input
                  type="text"
                  required
                  value={area}
                  onChange={(e) => setArea(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#e5e6df] px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#176b50]"
                />
              </div>
              <label className="block">
                <span className="text-xs font-semibold text-[#5e6d67]">Years Experience</span>
                <input
                  type="number"
                  min={0}
                  max={65}
                  required
                  value={yearsExperience}
                  onChange={(e) => setYearsExperience(Number(e.target.value))}
                  className="mt-1 w-full rounded-xl border border-[#e5e6df] px-3.5 py-2.5 text-sm font-mono-tabular focus:outline-none focus:border-[#176b50]"
                />
              </label>
            </div>

            <label className="block">
              <span className="text-xs font-semibold text-[#5e6d67]">Skills (comma-separated)</span>
              <input
                type="text"
                required
                value={skillsText}
                onChange={(e) => setSkillsText(e.target.value)}
                placeholder="Wiring, Switchboards, Ceiling fans"
                className="mt-1 w-full rounded-xl border border-[#e5e6df] px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#176b50]"
              />
            </label>

            <label className="block">
              <span className="text-xs font-semibold text-[#5e6d67]">About your work</span>
              <textarea
                rows={3}
                required
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[#e5e6df] px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#176b50]"
              />
            </label>

            <label className="block">
              <span className="text-xs font-semibold text-[#5e6d67]">Previous experience summary</span>
              <input
                type="text"
                value={experienceSummary}
                onChange={(e) => setExperienceSummary(e.target.value)}
                placeholder="e.g. Independent Service Professional · Gurugram · 2019–present"
                className="mt-1 w-full rounded-xl border border-[#e5e6df] px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#176b50]"
              />
            </label>

            <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
              <div className="flex items-center gap-1.5">
                {WORKER_EMOJIS.map((em) => (
                  <button
                    key={em}
                    type="button"
                    onClick={() => setEmoji(em)}
                    className={`w-8 h-8 rounded-lg text-base grid place-items-center border ${
                      emoji === em ? 'border-[#176b50] bg-[#e6f1eb]' : 'border-transparent hover:bg-[#f0eee8]'
                    }`}
                  >
                    {em}
                  </button>
                ))}
              </div>

              <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#172b26] cursor-pointer">
                <input
                  type="checkbox"
                  checked={isAvailableToday}
                  onChange={(e) => setIsAvailableToday(e.target.checked)}
                  className="accent-[#176b50] w-4 h-4"
                />
                <span>{t.availabilityToggle}</span>
              </label>
            </div>

            {profileError && <p className="text-xs text-red-700">{profileError}</p>}

            <button
              type="submit"
              disabled={savingProfile || uploadingPic}
              className="px-5 py-2.5 rounded-xl bg-[#176b50] text-white text-xs font-semibold hover:bg-[#135942] disabled:opacity-50 transition-colors"
            >
              {savingProfile ? 'Saving...' : t.saveWorkerProfile}
            </button>
          </form>
        </section>

        <section className="lg:col-span-5 bg-white border border-[#e5e6df] rounded-2xl p-6 space-y-5">
          <div>
            <h2 className="text-lg font-bold text-[#172b26]">{t.uploadPhotoHeading}</h2>
            <p className="text-xs text-[#5e6d67] mt-1">{t.uploadPhotoSub}</p>
          </div>

          <form onSubmit={handlePhotoUpload} className="space-y-3">
            <label className="block">
              <span className="text-xs font-semibold text-[#5e6d67]">Work photo file</span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
                className="mt-1 block w-full text-xs text-[#5e6d67] file:mr-3 file:py-2 file:px-3.5 file:rounded-lg file:border file:border-[#e5e6df] file:text-xs file:font-semibold file:bg-[#f7f6f2] file:text-[#172b26] hover:file:bg-[#e5e6df]"
              />
            </label>
            <label className="block">
              <span className="text-xs font-semibold text-[#5e6d67]">Job caption</span>
              <input
                type="text"
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
                placeholder="e.g. Modular switchboard installation"
                className="mt-1 w-full rounded-xl border border-[#e5e6df] px-3.5 py-2 text-sm focus:outline-none focus:border-[#176b50]"
              />
            </label>
            {uploadError && <p className="text-xs text-red-700">{uploadError}</p>}
            <button
              type="submit"
              disabled={uploading || !myWorkerProfile}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#176b50] text-white text-xs font-semibold hover:bg-[#135942] disabled:opacity-50 transition-colors"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>{uploading ? 'Uploading...' : t.uploadPhotoBtn}</span>
            </button>
          </form>

          <div className="pt-4 border-t border-[#e5e6df]">
            <h3 className="text-xs font-bold text-[#5e6d67] uppercase tracking-wider mb-3">
              Uploaded Portfolio ({myPhotos.length})
            </h3>
            {myPhotos.length === 0 ? (
              <p className="text-xs text-[#5e6d67]">No photos uploaded to your portfolio yet.</p>
            ) : (
              <div className="grid grid-cols-2 gap-3">
                {myPhotos.map((photo) => (
                  <div key={photo.id} className="relative rounded-xl overflow-hidden border border-[#e5e6df] bg-[#f7f6f2]">
                    <img
                      src={photo.imageUrl}
                      alt={photo.alt}
                      referrerPolicy="no-referrer"
                      className="w-full h-28 object-cover"
                    />
                    <div className="p-2 flex items-center justify-between gap-2 bg-white">
                      <span className="text-[11px] font-medium text-[#172b26] truncate">{photo.caption}</span>
                      <button
                        type="button"
                        onClick={() => onDeletePhoto(photo.id)}
                        aria-label="Delete photo"
                        className="text-[#5e6d67] hover:text-red-700 shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Customer Reviews & Your Responses */}
      <section className="bg-white border border-[#e5e6df] rounded-2xl p-6">
        <h2 className="text-lg font-bold text-[#172b26] mb-4">
          {t.customerReviews}{' '}
          <span className="font-mono-tabular text-xs text-[#5e6d67]">({myReviews.length})</span>
        </h2>
        {myReviews.length === 0 ? (
          <p className="text-xs text-[#5e6d67]">
            Customer ratings and reviews for your completed work will appear here so you can respond to them.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {myReviews.map((rev) => (
              <div key={rev.id} className="rounded-xl bg-[#f7f6f2] p-4 space-y-2.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <span className="font-bold text-[#172b26]">{rev.customerName}</span>
                    {rev.requestTitle && (
                      <span className="text-[#5e6d67]"> · {rev.requestTitle}</span>
                    )}
                  </div>
                  <span className="font-mono-tabular font-semibold text-[#c26537]">
                    ★ {rev.rating}.0
                  </span>
                </div>
                <p className="text-[#172b26] leading-relaxed">{rev.comment}</p>

                {rev.workerReply ? (
                  <div className="rounded-lg bg-white border border-[#e5e6df] p-3">
                    <p className="font-semibold text-[#176b50]">{t.professionalResponseLabel}:</p>
                    <p className="text-[#5e6d67] mt-0.5">{rev.workerReply}</p>
                  </div>
                ) : (
                  <form
                    onSubmit={(e) => void handleReplySubmit(e, rev.id)}
                    className="space-y-2 pt-1"
                  >
                    <textarea
                      rows={2}
                      value={replyDraftByReviewId[rev.id] || ''}
                      onChange={(e) =>
                        setReplyDraftByReviewId((prev) => ({ ...prev, [rev.id]: e.target.value }))
                      }
                      placeholder="Thank the customer or share context about the work done..."
                      className="w-full rounded-lg border border-[#e5e6df] bg-white px-3 py-2 text-xs"
                    />
                    {replyErrorByReviewId[rev.id] && (
                      <p className="text-[11px] text-red-700">{replyErrorByReviewId[rev.id]}</p>
                    )}
                    <button
                      type="submit"
                      disabled={replyBusyId === rev.id}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#176b50] text-white text-xs font-semibold hover:bg-[#135942] disabled:opacity-50"
                    >
                      <MessageSquareReply className="w-3.5 h-3.5" />
                      <span>{replyBusyId === rev.id ? 'Posting...' : t.respondToReview}</span>
                    </button>
                  </form>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Incoming Direct Inquiries */}
      <section className="bg-white border border-[#e5e6df] rounded-2xl p-6">
        <h2 className="text-lg font-bold text-[#172b26] mb-4">{t.incomingInquiries}</h2>
        {incomingInquiries.length === 0 ? (
          <p className="text-xs text-[#5e6d67]">No direct customer inquiries received yet.</p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {incomingInquiries.map((inq) => (
              <div key={inq.id} className="rounded-xl bg-[#f7f6f2] p-4">
                <div className="flex items-center justify-between text-xs mb-1">
                  <span className="font-bold text-[#172b26]">{inq.customerName}</span>
                  <span className="uppercase font-mono-tabular text-[#5e6d67]">{inq.status}</span>
                </div>
                <p className="text-xs text-[#5e6d67] mb-2">{inq.details}</p>
                {inq.status === 'new' && (
                  <button
                    type="button"
                    onClick={() => onUpdateInquiryStatus(inq.id, 'viewed')}
                    className="text-xs font-semibold text-[#176b50] hover:underline"
                  >
                    Mark as viewed
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
