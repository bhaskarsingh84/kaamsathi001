import { useState } from 'react';
import {
  Bookmark,
  CheckCircle2,
  ImageOff,
  MessageSquareReply,
  Send,
  Star,
  Tag,
  UserCheck,
  X,
} from 'lucide-react';
import {
  computeWorkerRating,
  directInquiryInputSchema,
  reviewInputSchema,
  reviewReplyInputSchema,
  type Lang,
  type ServiceRequest,
  type UserProfile,
  type WorkerPhoto,
  type WorkerProfile,
  type WorkerReview,
} from '../shared/contracts.ts';
import { formatRoleLabel, getTranslation, TRADE_SINGULAR } from '../shared/i18n.ts';
import { UserAvatar } from './UserAvatar.tsx';

interface WorkerProfileModalProps {
  lang: Lang;
  worker: WorkerProfile | null;
  photos: WorkerPhoto[];
  reviews: WorkerReview[];
  user: UserProfile | null;
  isSaved: boolean;
  myOpenRequests?: ServiceRequest[];
  onClose: () => void;
  onToggleBookmark: (worker: WorkerProfile) => void;
  onSubmitInquiry: (worker: WorkerProfile, details: string) => Promise<void>;
  onSubmitReview: (worker: WorkerProfile, rating: number, comment: string) => Promise<void>;
  onReplyToReview?: (reviewId: string, reply: string) => Promise<void>;
  onTagToRequest?: (request: ServiceRequest, worker: WorkerProfile) => Promise<void>;
  onAssignToRequest?: (request: ServiceRequest, worker: WorkerProfile) => Promise<void>;
  onRequireSignIn: () => void;
}

export function WorkerProfileModal({
  lang,
  worker,
  photos,
  reviews,
  user,
  isSaved,
  myOpenRequests = [],
  onClose,
  onToggleBookmark,
  onSubmitInquiry,
  onSubmitReview,
  onReplyToReview,
  onTagToRequest,
  onAssignToRequest,
  onRequireSignIn,
}: WorkerProfileModalProps) {
  const t = getTranslation(lang);
  const [inquiryText, setInquiryText] = useState('');
  const [submittingInquiry, setSubmittingInquiry] = useState(false);
  const [inquiryError, setInquiryError] = useState('');
  const [selectedReqId, setSelectedReqId] = useState('');
  const [actionBusy, setActionBusy] = useState<'tag' | 'assign' | null>(null);

  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);
  const [reviewError, setReviewError] = useState('');
  const [replyDraftByRev, setReplyDraftByRev] = useState<Record<string, string>>({});
  const [replyErrByRev, setReplyErrByRev] = useState<Record<string, string>>({});
  const [replyBusyRevId, setReplyBusyRevId] = useState<string | null>(null);

  const [failedPhotoIds, setFailedPhotoIds] = useState<Record<string, boolean>>({});

  if (!worker) return null;

  const { avgRating, totalReviews } = computeWorkerRating(
    worker.baselineRating,
    worker.baselineReviews,
    reviews,
  );

  const visibleReviews = reviews.filter((r) => !r.isHidden);

  const handleInquirySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setInquiryError('');
    if (!user) {
      onRequireSignIn();
      return;
    }
    const parsed = directInquiryInputSchema.safeParse({ details: inquiryText });
    if (!parsed.success) {
      setInquiryError(parsed.error.issues[0]?.message || 'Please enter at least 5 characters.');
      return;
    }
    setSubmittingInquiry(true);
    try {
      await onSubmitInquiry(worker, parsed.data.details);
      setInquiryText('');
    } catch (err) {
      setInquiryError(err instanceof Error ? err.message : 'Could not send inquiry.');
    } finally {
      setSubmittingInquiry(false);
    }
  };

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setReviewError('');
    if (!user) {
      onRequireSignIn();
      return;
    }
    const parsed = reviewInputSchema.safeParse({
      rating: reviewRating,
      comment: reviewComment,
    });
    if (!parsed.success) {
      setReviewError(parsed.error.issues[0]?.message || 'Please enter a valid comment (min 5 characters).');
      return;
    }
    setSubmittingReview(true);
    try {
      await onSubmitReview(worker, parsed.data.rating, parsed.data.comment);
      setReviewComment('');
      setReviewRating(5);
    } catch (err) {
      setReviewError(err instanceof Error ? err.message : 'Could not submit review.');
    } finally {
      setSubmittingReview(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#152720]/60 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="worker-modal-title"
      onClick={onClose}
    >
      <div
        className="bg-white border border-[#e5e6df] rounded-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto p-6 sm:p-7 relative"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close profile"
          className="absolute right-4 top-4 w-9 h-9 rounded-full bg-[#f0eee8] text-[#172b26] grid place-items-center hover:bg-[#e5e6df] transition-colors"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="pr-10">
          <p className="text-xs font-semibold text-[#176b50] mb-2">
            {TRADE_SINGULAR[worker.trade][lang]} · {worker.area}
            {worker.verificationStatus === 'verified' ? ` · ${t.verificationVerified}` : ` · ${t.verificationPending}`}
          </p>

          <div className="flex items-start justify-between gap-4 bg-[#f7f6f2] rounded-xl p-4">
            <div className="min-w-0">
              <h2 id="worker-modal-title" className="text-xl font-bold text-[#172b26] truncate">
                {worker.name}
              </h2>
              <div className="mt-1.5 flex items-center gap-3 min-w-0">
                <UserAvatar
                  name={worker.name}
                  photoUrl={worker.photoUrl}
                  fallbackEmoji={worker.emoji}
                  size="lg"
                />
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[#176b50]">
                    {formatRoleLabel('worker', lang)} · {TRADE_SINGULAR[worker.trade][lang]}
                  </p>
                  <p className="text-xs text-[#5e6d67] mt-0.5">
                    <span className="font-mono-tabular">{worker.yearsExperience}</span> {t.yearsExpShort} ·{' '}
                    {worker.isAvailableToday ? t.availableToday : worker.area}
                  </p>
                  <p className="text-xs font-mono-tabular text-[#c26537] mt-0.5">
                    {totalReviews > 0 ? `★ ${avgRating.toFixed(1)} · ${totalReviews} ${t.reviewsShort}` : 'New profile'}
                  </p>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => onToggleBookmark(worker)}
              className={`px-3 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 border transition-colors shrink-0 ${
                isSaved
                  ? 'bg-[#e6f1eb] border-[#176b50] text-[#176b50]'
                  : 'bg-white border-[#e5e6df] text-[#172b26] hover:border-[#176b50]'
              }`}
            >
              <Bookmark className="w-3.5 h-3.5" fill={isSaved ? 'currentColor' : 'none'} />
              <span>{isSaved ? t.savedProfile : t.saveProfile}</span>
            </button>
          </div>
        </div>

        {/* About & Skills */}
        <div className="mt-5 space-y-4">
          <div>
            <h3 className="text-xs font-bold text-[#5e6d67] uppercase tracking-wider mb-1">{t.aboutWork}</h3>
            <p className="text-sm text-[#172b26] leading-relaxed">{worker.bio}</p>
          </div>

          <div>
            <h3 className="text-xs font-bold text-[#5e6d67] uppercase tracking-wider mb-1">{t.skillsHeading}</h3>
            <p className="text-sm font-medium text-[#172b26]">{worker.skills.join(' · ')}</p>
          </div>

          <div>
            <h3 className="text-xs font-bold text-[#5e6d67] uppercase tracking-wider mb-1">{t.prevExperience}</h3>
            <p className="text-sm text-[#5e6d67]">
              {worker.experienceSummary || 'Independent skilled work experience.'}
            </p>
          </div>
        </div>

        {/* Recent Work Photos */}
        <div className="mt-6 pt-5 border-t border-[#e5e6df]">
          <h3 className="text-xs font-bold text-[#5e6d67] uppercase tracking-wider mb-3">{t.recentWork}</h3>
          {photos.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#d4d8cf] bg-[#f7f6f2] p-5 text-xs text-[#5e6d67]">
              No completed job photos uploaded yet.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {photos.map((photo) => (
                <figure key={photo.id} className="m-0">
                  <div className="relative h-36 rounded-xl overflow-hidden bg-[#f0eee8] border border-[#e5e6df]">
                    {!failedPhotoIds[photo.id] ? (
                      <img
                        src={photo.imageUrl}
                        alt={photo.alt}
                        referrerPolicy="no-referrer"
                        onError={() => setFailedPhotoIds((prev) => ({ ...prev, [photo.id]: true }))}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full flex flex-col items-center justify-center p-3 text-center">
                        <ImageOff className="w-5 h-5 text-[#5e6d67] mb-1" />
                        <span className="text-xs text-[#5e6d67]">{photo.caption}</span>
                      </div>
                    )}
                    <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 via-black/30 to-transparent px-3 py-2">
                      <figcaption className="text-xs font-medium text-white">{photo.caption}</figcaption>
                    </div>
                  </div>
                </figure>
              ))}
            </div>
          )}
        </div>

        {/* Separate Tag (Notify without changing status) vs Assign (Open -> Assigned) */}
        {user &&
          (onTagToRequest || onAssignToRequest) &&
          myOpenRequests.length > 0 &&
          !worker.isBaselineOnly && (() => {
            const targetReq =
              myOpenRequests.find((r) => r.id === (selectedReqId || myOpenRequests[0]?.id)) ||
              myOpenRequests[0];
            const isAlreadyTagged = Boolean(
              targetReq && targetReq.taggedWorkerIds?.includes(worker.id),
            );
            return (
              <div className="mt-6 pt-5 border-t border-[#e5e6df] space-y-2.5">
                <div>
                  <h3 className="text-sm font-bold text-[#172b26]">
                    Tag or Assign to Your Open Request
                  </h3>
                  <p className="text-[11px] text-[#5e6d67]">
                    Tagging notifies {worker.name} while keeping your request Open. Assigning switches status to Assigned.
                  </p>
                </div>
                <select
                  value={targetReq?.id || ''}
                  onChange={(e) => setSelectedReqId(e.target.value)}
                  className="w-full rounded-xl border border-[#e5e6df] bg-white px-3 py-2 text-xs text-[#172b26]"
                >
                  {myOpenRequests.map((req) => (
                    <option key={req.id} value={req.id}>
                      {req.title} ({req.area})
                    </option>
                  ))}
                </select>
                <div className="flex flex-wrap items-center gap-2">
                  {onTagToRequest && targetReq && (
                    <button
                      type="button"
                      disabled={actionBusy !== null}
                      onClick={async () => {
                        setActionBusy('tag');
                        try {
                          await onTagToRequest(targetReq, worker);
                        } finally {
                          setActionBusy(null);
                        }
                      }}
                      className={`inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl border text-xs font-semibold transition-colors whitespace-nowrap ${
                        isAlreadyTagged
                          ? 'bg-[#e6f1eb] border-[#176b50] text-[#176b50]'
                          : 'bg-white border-[#e5e6df] text-[#172b26] hover:border-[#176b50]'
                      }`}
                    >
                      <Tag className="w-3.5 h-3.5" />
                      <span>
                        {actionBusy === 'tag'
                          ? 'Updating...'
                          : isAlreadyTagged
                            ? `${t.taggedBadge} (Remove)`
                            : t.tagToNotify}
                      </span>
                    </button>
                  )}
                  {onAssignToRequest && targetReq && (
                    <button
                      type="button"
                      disabled={actionBusy !== null}
                      onClick={async () => {
                        setActionBusy('assign');
                        try {
                          await onAssignToRequest(targetReq, worker);
                          onClose();
                        } finally {
                          setActionBusy(null);
                        }
                      }}
                      className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[#176b50] text-white text-xs font-semibold hover:bg-[#135942] disabled:opacity-50 whitespace-nowrap"
                    >
                      <UserCheck className="w-3.5 h-3.5" />
                      <span>{actionBusy === 'assign' ? 'Assigning...' : t.assignWorker}</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })()}

        {/* Direct Inquiry Form */}
        <div className="mt-6 pt-5 border-t border-[#e5e6df]">
          <h3 className="text-sm font-bold text-[#172b26] mb-2">{t.requestThisPro}</h3>
          {worker.isBaselineOnly && (
            <p className="text-xs text-[#5e6d67] mb-2">
              Note: This showcase profile must be synced to Firestore by an Admin before receiving live inquiries or assignments.
            </p>
          )}
          <form onSubmit={handleInquirySubmit} className="space-y-3">
            <textarea
              rows={2}
              value={inquiryText}
              onChange={(e) => setInquiryText(e.target.value)}
              placeholder="Describe the work, location sector, and preferred timing..."
              className="w-full rounded-xl border border-[#e5e6df] px-3.5 py-2.5 text-sm text-[#172b26] focus:outline-none focus:border-[#176b50]"
            />
            {inquiryError && <p className="text-xs text-red-700">{inquiryError}</p>}
            <button
              type="submit"
              disabled={submittingInquiry || worker.isBaselineOnly}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#176b50] text-white text-xs font-semibold hover:bg-[#135942] disabled:opacity-50 transition-colors"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{submittingInquiry ? 'Sending...' : t.requestThisPro}</span>
            </button>
          </form>
        </div>

        {/* Customer Reviews & Leave Review */}
        <div className="mt-6 pt-5 border-t border-[#e5e6df]">
          <h3 className="text-sm font-bold text-[#172b26] mb-3">{t.customerReviews}</h3>
          {visibleReviews.length > 0 ? (
            <div className="space-y-2.5 mb-4">
              {visibleReviews.map((rev) => {
                const isThisProfessional = Boolean(user && user.uid === worker.ownerUid);
                return (
                  <div key={rev.id} className="rounded-xl bg-[#f7f6f2] p-3.5 space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <div>
                        <span className="font-semibold text-[#172b26]">{rev.customerName}</span>
                        {rev.requestTitle && (
                          <span className="text-[#5e6d67]"> · {rev.requestTitle}</span>
                        )}
                      </div>
                      <span className="font-mono-tabular text-[#c26537]">★ {rev.rating}.0</span>
                    </div>
                    <p className="text-xs text-[#5e6d67]">{rev.comment}</p>
                    {rev.workerReply ? (
                      <div className="pt-2 border-t border-[#e5e6df] text-xs">
                        <p className="font-semibold text-[#176b50]">
                          {t.professionalResponseLabel}:
                        </p>
                        <p className="text-[#5e6d67] mt-0.5">{rev.workerReply}</p>
                      </div>
                    ) : (
                      isThisProfessional &&
                      onReplyToReview && (
                        <form
                          onSubmit={async (e) => {
                            e.preventDefault();
                            setReplyErrByRev((prev) => ({ ...prev, [rev.id]: '' }));
                            const parsed = reviewReplyInputSchema.safeParse({
                              reply: replyDraftByRev[rev.id] || '',
                            });
                            if (!parsed.success) {
                              setReplyErrByRev((prev) => ({
                                ...prev,
                                [rev.id]:
                                  parsed.error.issues[0]?.message || 'Enter at least 2 characters.',
                              }));
                              return;
                            }
                            setReplyBusyRevId(rev.id);
                            try {
                              await onReplyToReview(rev.id, parsed.data.reply);
                              setReplyDraftByRev((prev) => ({ ...prev, [rev.id]: '' }));
                            } catch (err) {
                              setReplyErrByRev((prev) => ({
                                ...prev,
                                [rev.id]:
                                  err instanceof Error ? err.message : 'Could not post reply.',
                              }));
                            } finally {
                              setReplyBusyRevId(null);
                            }
                          }}
                          className="pt-2 border-t border-[#e5e6df] space-y-2"
                        >
                          <textarea
                            rows={2}
                            value={replyDraftByRev[rev.id] || ''}
                            onChange={(e) =>
                              setReplyDraftByRev((prev) => ({ ...prev, [rev.id]: e.target.value }))
                            }
                            placeholder="Write your response to this customer review..."
                            className="w-full rounded-lg border border-[#e5e6df] bg-white px-2.5 py-1.5 text-xs"
                          />
                          {replyErrByRev[rev.id] && (
                            <p className="text-[11px] text-red-700">{replyErrByRev[rev.id]}</p>
                          )}
                          <button
                            type="submit"
                            disabled={replyBusyRevId === rev.id}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#176b50] text-white text-[11px] font-semibold hover:bg-[#135942] disabled:opacity-50"
                          >
                            <MessageSquareReply className="w-3 h-3" />
                            <span>
                              {replyBusyRevId === rev.id ? 'Posting...' : t.respondToReview}
                            </span>
                          </button>
                        </form>
                      )
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="text-xs text-[#5e6d67] mb-4">
              {worker.baselineReviews > 0
                ? `${worker.baselineReviews} verified household ratings on file. Be the first to add a written review.`
                : 'No written reviews yet.'}
            </p>
          )}

          <form onSubmit={handleReviewSubmit} className="rounded-xl border border-[#e5e6df] p-4 space-y-3">
            <div className="flex items-center justify-between gap-4">
              <span className="text-xs font-semibold text-[#172b26]">{t.leaveReview}</span>
              <div className="flex items-center gap-1" role="group" aria-label="Rating">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    onClick={() => setReviewRating(star)}
                    className={`p-1 ${star <= reviewRating ? 'text-[#c26537]' : 'text-[#d4d8cf]'}`}
                    aria-label={`${star} stars`}
                  >
                    <Star className="w-4 h-4" fill="currentColor" />
                  </button>
                ))}
              </div>
            </div>
            <textarea
              rows={2}
              value={reviewComment}
              onChange={(e) => setReviewComment(e.target.value)}
              placeholder="Share feedback on punctuality, quality, and clarity..."
              className="w-full rounded-lg border border-[#e5e6df] px-3 py-2 text-xs text-[#172b26] focus:outline-none focus:border-[#176b50]"
            />
            {reviewError && <p className="text-xs text-red-700">{reviewError}</p>}
            <button
              type="submit"
              disabled={submittingReview || worker.isBaselineOnly}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#f0eee8] text-[#172b26] text-xs font-semibold hover:bg-[#e5e6df] disabled:opacity-50 transition-colors"
            >
              <CheckCircle2 className="w-3.5 h-3.5 text-[#176b50]" />
              <span>{submittingReview ? 'Submitting...' : t.leaveReview}</span>
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
