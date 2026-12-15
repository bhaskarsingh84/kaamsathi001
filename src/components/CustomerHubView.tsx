import { useMemo, useState } from 'react';
import {
  Bookmark,
  CheckCircle2,
  Plus,
  RotateCcw,
  Search,
  Star,
  Tag,
  UserCheck,
  XCircle,
} from 'lucide-react';
import {
  isRequestCancelled,
  isRequestComplete,
  reviewInputSchema,
  type DirectInquiry,
  type Lang,
  type RequestResponse,
  type ServiceRequest,
  type UserProfile,
  type WorkerProfile,
  type WorkerReview,
} from '../shared/contracts.ts';
import {
  REQUEST_STATUS_LABELS,
  TRADE_SINGULAR,
  URGENCY_LABELS,
  formatRoleLabel,
  getTranslation,
} from '../shared/i18n.ts';
import { searchRelevantWorkers } from '../shared/location.ts';
import { RequestThreadChat } from './RequestThreadChat.tsx';
import { UserAvatar } from './UserAvatar.tsx';

interface CustomerHubViewProps {
  lang: Lang;
  user: UserProfile | null;
  myRequests: ServiceRequest[];
  responses: RequestResponse[];
  inquiries: DirectInquiry[];
  savedWorkers: WorkerProfile[];
  allWorkers: WorkerProfile[];
  reviews: WorkerReview[];
  onSignIn: () => void;
  onOpenPostRequirement: () => void;
  onAssignResponse: (response: RequestResponse) => Promise<void>;
  onTagWorker: (request: ServiceRequest, worker: WorkerProfile) => Promise<void>;
  onAssignWorker: (
    request: ServiceRequest,
    worker: WorkerProfile,
    matchingPendingResponse?: RequestResponse,
  ) => Promise<void>;
  onCancelRequest: (requestId: string) => Promise<void>;
  onReopenRequest: (requestId: string) => Promise<void>;
  onCompleteRequest: (requestId: string) => Promise<void>;
  onSubmitReview: (
    workerId: string,
    rating: number,
    comment: string,
    requestContext?: { requestId: string; requestTitle: string },
  ) => Promise<void>;
  onOpenWorker: (worker: WorkerProfile) => void;
  onToggleBookmark: (worker: WorkerProfile) => void;
}

export function CustomerHubView({
  lang,
  user,
  myRequests,
  responses,
  inquiries,
  savedWorkers,
  allWorkers,
  reviews,
  onSignIn,
  onOpenPostRequirement,
  onAssignResponse,
  onTagWorker,
  onAssignWorker,
  onCancelRequest,
  onReopenRequest,
  onCompleteRequest,
  onSubmitReview,
  onOpenWorker,
  onToggleBookmark,
}: CustomerHubViewProps) {
  const t = getTranslation(lang);
  const [subTab, setSubTab] = useState<'requests' | 'saved' | 'inquiries'>('requests');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [proSearchByReq, setProSearchByReq] = useState<Record<string, string>>({});
  const [onlyTradeByReq, setOnlyTradeByReq] = useState<Record<string, boolean>>({});
  const [reviewRatingByReq, setReviewRatingByReq] = useState<Record<string, number>>({});
  const [reviewCommentByReq, setReviewCommentByReq] = useState<Record<string, string>>({});
  const [reviewErrorByReq, setReviewErrorByReq] = useState<Record<string, string>>({});

  const assignableWorkers = useMemo(
    () =>
      allWorkers.filter(
        (w) => !w.isBaselineOnly && w.verificationStatus !== 'suspended',
      ),
    [allWorkers],
  );

  const currentRequests = useMemo(
    () => myRequests.filter((r) => r.status === 'open' || r.status === 'assigned'),
    [myRequests],
  );

  const pastRequests = useMemo(
    () =>
      myRequests.filter(
        (r) => isRequestComplete(r.status) || isRequestCancelled(r.status),
      ),
    [myRequests],
  );

  if (!user) {
    return (
      <div className="max-w-[900px] mx-auto px-6 py-16">
        <div className="bg-white border border-[#e5e6df] rounded-2xl p-8 text-center">
          <h1 className="text-2xl font-bold text-[#172b26] mb-2">{t.customerPortalTitle}</h1>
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

  const handleReviewSubmit = async (e: React.FormEvent, req: ServiceRequest) => {
    e.preventDefault();
    setReviewErrorByReq((prev) => ({ ...prev, [req.id]: '' }));
    if (!req.assignedWorkerId) return;
    const rating = reviewRatingByReq[req.id] ?? 5;
    const comment = reviewCommentByReq[req.id] ?? '';
    const parsed = reviewInputSchema.safeParse({
      rating,
      comment,
    });
    if (!parsed.success) {
      setReviewErrorByReq((prev) => ({
        ...prev,
        [req.id]: parsed.error.issues[0]?.message || 'Enter at least 5 characters.',
      }));
      return;
    }
    setBusyId(req.id);
    try {
      await onSubmitReview(req.assignedWorkerId, parsed.data.rating, parsed.data.comment, {
        requestId: req.id,
        requestTitle: req.title,
      });
      setReviewCommentByReq((prev) => ({ ...prev, [req.id]: '' }));
      setReviewRatingByReq((prev) => ({ ...prev, [req.id]: 5 }));
    } catch (err) {
      setReviewErrorByReq((prev) => ({
        ...prev,
        [req.id]: err instanceof Error ? err.message : 'Could not publish review.',
      }));
    } finally {
      setBusyId(null);
    }
  };

  const renderRequestCard = (req: ServiceRequest) => {
    const reqResponses = responses.filter((r) => r.requestId === req.id);
    const taggedIds = req.taggedWorkerIds || [];
    const taggedNames = req.taggedWorkerNames || [];
    const searchText = proSearchByReq[req.id] || '';
    const onlyRelevantTrade = onlyTradeByReq[req.id] ?? true;

    const matchedWorkers = searchRelevantWorkers(
      assignableWorkers,
      searchText,
      req.trade,
      req.area,
      onlyRelevantTrade,
    );

    const existingCompletedReview = reviews.find(
      (rev) => rev.requestId === req.id && rev.customerUid === user.uid,
    );

    return (
      <article key={req.id} className="bg-white border border-[#e5e6df] rounded-2xl p-6">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
          <div>
            <p className="text-xs text-[#5e6d67] mb-1">
              <span className="font-semibold text-[#176b50]">{TRADE_SINGULAR[req.trade][lang]}</span>
              {' · '}
              {req.area}
              {' · '}
              {URGENCY_LABELS[req.urgency][lang]}
              {' · '}
              <strong className="text-[#172b26]">{REQUEST_STATUS_LABELS[req.status][lang]}</strong>
            </p>
            <h3 className="text-base font-bold text-[#172b26]">{req.title}</h3>
            <p className="text-xs text-[#5e6d67] mt-1">{req.details}</p>

            {req.photoUrls && req.photoUrls.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-2">
                {req.photoUrls.map((url, idx) => (
                  <a
                    key={`${url}-${idx}`}
                    href={url}
                    target="_blank"
                    rel="noreferrer"
                    className="block w-16 h-16 rounded-lg overflow-hidden border border-[#e5e6df] bg-[#f7f6f2]"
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

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {req.status === 'open' && (
              <button
                type="button"
                disabled={busyId === req.id}
                onClick={async () => {
                  setBusyId(req.id);
                  try {
                    await onCancelRequest(req.id);
                  } finally {
                    setBusyId(null);
                  }
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#e5e6df] bg-white text-[#172b26] text-xs font-semibold hover:bg-red-50 hover:text-red-700 hover:border-red-200 disabled:opacity-50 whitespace-nowrap"
              >
                <XCircle className="w-3.5 h-3.5" />
                <span>{t.cancelRequest}</span>
              </button>
            )}

            {req.status === 'cancelled' && (
              <button
                type="button"
                disabled={busyId === req.id}
                onClick={async () => {
                  setBusyId(req.id);
                  try {
                    await onReopenRequest(req.id);
                  } finally {
                    setBusyId(null);
                  }
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#176b50] text-white text-xs font-semibold hover:bg-[#135942] disabled:opacity-50 whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{t.reopenRequest}</span>
              </button>
            )}

            {req.status === 'assigned' && (
              <button
                type="button"
                disabled={busyId === req.id}
                onClick={async () => {
                  setBusyId(req.id);
                  try {
                    await onCompleteRequest(req.id);
                  } finally {
                    setBusyId(null);
                  }
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#176b50] text-white text-xs font-semibold hover:bg-[#135942] disabled:opacity-50 whitespace-nowrap"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>{t.markCompleted}</span>
              </button>
            )}
          </div>
        </div>

        {taggedNames.length > 0 && req.status === 'open' && (
          <p className="mt-3 text-xs text-[#176b50] font-medium">
            <span className="font-semibold">Tagged &amp; notified ({taggedNames.length}):</span>{' '}
            {taggedNames.join(', ')}
          </p>
        )}

        {req.assignedWorkerName && (
          <p className="mt-3 text-xs font-semibold text-[#176b50]">
            Assigned Service Professional: {req.assignedWorkerName}
          </p>
        )}

        {/* Separate Search, Tag (Notify Multiple), and Assign Panel for Open Requests */}
        {req.status === 'open' && (
          <div className="mt-4 rounded-xl bg-[#f7f6f2] border border-[#e5e6df] p-4 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <p className="text-xs font-bold text-[#172b26]">
                  Find &amp; Search Service Professionals to Tag or Assign
                </p>
                <p className="text-[11px] text-[#5e6d67]">
                  Tagging notifies multiple Service Professionals while keeping the request Open. Assigning changes status to Assigned.
                </p>
              </div>
              <div className="flex items-center gap-1 p-1 bg-[#e9eae3] rounded-lg text-[11px] shrink-0 self-start">
                <button
                  type="button"
                  onClick={() => setOnlyTradeByReq((prev) => ({ ...prev, [req.id]: true }))}
                  className={`px-2.5 py-1 rounded-md font-semibold transition-colors whitespace-nowrap ${
                    onlyRelevantTrade ? 'bg-white text-[#172b26]' : 'text-[#5e6d67]'
                  }`}
                >
                  Relevant ({TRADE_SINGULAR[req.trade][lang]})
                </button>
                <button
                  type="button"
                  onClick={() => setOnlyTradeByReq((prev) => ({ ...prev, [req.id]: false }))}
                  className={`px-2.5 py-1 rounded-md font-semibold transition-colors whitespace-nowrap ${
                    !onlyRelevantTrade ? 'bg-white text-[#172b26]' : 'text-[#5e6d67]'
                  }`}
                >
                  All ({assignableWorkers.length})
                </button>
              </div>
            </div>

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[#5e6d67] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={searchText}
                onChange={(e) =>
                  setProSearchByReq((prev) => ({ ...prev, [req.id]: e.target.value }))
                }
                placeholder={t.searchProPlaceholder}
                className="w-full rounded-lg border border-[#e5e6df] bg-white pl-8 pr-3 py-2 text-xs text-[#172b26] focus:outline-none focus:border-[#176b50]"
              />
            </div>

            {assignableWorkers.length === 0 ? (
              <p className="text-xs text-[#5e6d67]">
                No live Service Professional profiles in Firestore yet. Ask an Admin to sync the directory or wait for a professional to create a profile.
              </p>
            ) : matchedWorkers.length === 0 ? (
              <div className="flex items-center justify-between gap-3 text-xs text-[#5e6d67] py-1">
                <span>
                  No {onlyRelevantTrade ? TRADE_SINGULAR[req.trade][lang] : ''} profiles match &ldquo;{searchText}&rdquo;.
                </span>
                {onlyRelevantTrade && (
                  <button
                    type="button"
                    onClick={() => setOnlyTradeByReq((prev) => ({ ...prev, [req.id]: false }))}
                    className="font-semibold text-[#176b50] hover:underline whitespace-nowrap"
                  >
                    Search all trades
                  </button>
                )}
              </div>
            ) : (
              <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                {matchedWorkers.slice(0, 8).map((w) => {
                  const isTagged = taggedIds.includes(w.id);
                  const matchingResp = reqResponses.find(
                    (r) => r.workerId === w.id && r.status === 'pending',
                  );
                  return (
                    <div
                      key={w.id}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 rounded-lg bg-white border border-[#e5e6df] p-2.5"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <UserAvatar
                          name={w.name}
                          photoUrl={w.photoUrl}
                          fallbackEmoji={w.emoji}
                          size="sm"
                        />
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-[#172b26] truncate">{w.name}</p>
                          <p className="text-[11px] text-[#5e6d67] truncate">
                            {TRADE_SINGULAR[w.trade][lang]} · {w.area} · {w.yearsExperience} {t.yearsExpShort}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          disabled={busyId === `tag-${req.id}-${w.id}`}
                          onClick={async () => {
                            setBusyId(`tag-${req.id}-${w.id}`);
                            try {
                              await onTagWorker(req, w);
                            } finally {
                              setBusyId(null);
                            }
                          }}
                          className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition-colors whitespace-nowrap ${
                            isTagged
                              ? 'bg-[#e6f1eb] border-[#176b50] text-[#176b50]'
                              : 'bg-white border-[#e5e6df] text-[#172b26] hover:border-[#176b50]'
                          }`}
                        >
                          <Tag className="w-3 h-3" />
                          <span>{isTagged ? `${t.taggedBadge} (Remove)` : t.tagToNotify}</span>
                        </button>
                        <button
                          type="button"
                          disabled={busyId === `assign-${req.id}-${w.id}`}
                          onClick={async () => {
                            setBusyId(`assign-${req.id}-${w.id}`);
                            try {
                              await onAssignWorker(req, w, matchingResp);
                            } finally {
                              setBusyId(null);
                            }
                          }}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#176b50] text-white text-xs font-semibold hover:bg-[#135942] disabled:opacity-50 whitespace-nowrap"
                        >
                          <UserCheck className="w-3 h-3" />
                          <span>
                            {busyId === `assign-${req.id}-${w.id}` ? 'Assigning...' : 'Assign'}
                          </span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Completed Work Rating, Review, and Assigned Professional's Response */}
        {isRequestComplete(req.status) && req.assignedWorkerId && (
          <div className="mt-4 pt-4 border-t border-[#eff0eb]">
            {existingCompletedReview ? (
              <div className="rounded-xl bg-[#f7f6f2] p-4 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-[#172b26]">Your rating &amp; review</span>
                  <span className="font-mono-tabular font-semibold text-[#c26537]">
                    ★ {existingCompletedReview.rating}.0
                  </span>
                </div>
                <p className="text-xs text-[#172b26]">{existingCompletedReview.comment}</p>
                {existingCompletedReview.workerReply && (
                  <div className="mt-2 pt-2 border-t border-[#e5e6df] text-xs">
                    <p className="font-semibold text-[#176b50]">
                      {t.professionalResponseLabel} ({req.assignedWorkerName || 'Service Professional'}):
                    </p>
                    <p className="text-[#5e6d67] mt-0.5">{existingCompletedReview.workerReply}</p>
                  </div>
                )}
              </div>
            ) : (
              <form
                onSubmit={(e) => handleReviewSubmit(e, req)}
                className="rounded-xl bg-[#f7f6f2] p-4 space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[#172b26]">
                    {t.rateCompletedWork} ({req.assignedWorkerName || 'Service Professional'})
                  </span>
                  <div className="flex items-center gap-1" role="group" aria-label="Rating">
                    {[1, 2, 3, 4, 5].map((star) => {
                      const activeRating = reviewRatingByReq[req.id] ?? 5;
                      return (
                        <button
                          key={star}
                          type="button"
                          onClick={() =>
                            setReviewRatingByReq((prev) => ({ ...prev, [req.id]: star }))
                          }
                          className={`p-1 ${star <= activeRating ? 'text-[#c26537]' : 'text-[#d4d8cf]'}`}
                          aria-label={`${star} stars`}
                        >
                          <Star className="w-4 h-4" fill="currentColor" />
                        </button>
                      );
                    })}
                  </div>
                </div>
                <textarea
                  rows={2}
                  value={reviewCommentByReq[req.id] ?? ''}
                  onChange={(e) =>
                    setReviewCommentByReq((prev) => ({ ...prev, [req.id]: e.target.value }))
                  }
                  placeholder="Share feedback on work done, punctuality, and quality..."
                  className="w-full rounded-lg border border-[#e5e6df] bg-white px-3 py-2 text-xs"
                />
                {reviewErrorByReq[req.id] && (
                  <p className="text-xs text-red-700">{reviewErrorByReq[req.id]}</p>
                )}
                <button
                  type="submit"
                  disabled={busyId === req.id}
                  className="px-4 py-2 rounded-lg bg-[#176b50] text-white text-xs font-semibold hover:bg-[#135942] disabled:opacity-50"
                >
                  {busyId === req.id ? 'Submitting...' : 'Submit rating & review'}
                </button>
              </form>
            )}
          </div>
        )}

        {(req.status === 'open' || req.status === 'assigned') && (
          <div className="mt-4 pt-4 border-t border-[#eff0eb]">
            {reqResponses.length === 0 ? (
              <p className="text-xs text-[#5e6d67]">{t.noRepliesYet}</p>
            ) : (
              <div className="space-y-3">
                {reqResponses.map((resp) => (
                  <div key={resp.id} className="rounded-xl bg-[#f7f6f2] p-3.5">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        <p className="text-xs font-bold text-[#172b26]">
                          {resp.workerName} ·{' '}
                          <span className="font-normal text-[#5e6d67]">
                            {formatRoleLabel('worker', lang)} ({TRADE_SINGULAR[resp.workerTrade][lang]}) · {resp.status}
                          </span>
                        </p>
                      </div>
                      {req.status === 'open' && resp.status === 'pending' && (
                        <button
                          type="button"
                          disabled={busyId === resp.id}
                          onClick={async () => {
                            setBusyId(resp.id);
                            try {
                              await onAssignResponse(resp);
                            } finally {
                              setBusyId(null);
                            }
                          }}
                          className="px-3.5 py-2 rounded-lg bg-[#176b50] text-white text-xs font-semibold hover:bg-[#135942] disabled:opacity-50 whitespace-nowrap shrink-0 self-start sm:self-auto"
                        >
                          {t.assignWorker}
                        </button>
                      )}
                    </div>

                    {/* 1-to-1 Private Communication Thread */}
                    <RequestThreadChat
                      lang={lang}
                      response={resp}
                      requestStatus={req.status}
                      currentUserUid={user.uid}
                      currentUserName={user.name}
                      currentUserRole="customer"
                      peerName={resp.workerName}
                    />
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </article>
    );
  };

  return (
    <div className="max-w-[1200px] mx-auto px-6 py-10">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-[#e5e6df]">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#172b26]">{t.customerPortalTitle}</h1>
          <div className="mt-2">
            <p className="text-sm font-bold text-[#172b26]">{user.name}</p>
            <div className="mt-1 flex items-center gap-2 text-xs text-[#176b50] font-semibold">
              <UserAvatar name={user.name} photoUrl={user.photoUrl} size="sm" />
              <span>{formatRoleLabel(user.role, lang)}</span>
            </div>
          </div>
          <p className="text-sm text-[#5e6d67] mt-2">{t.customerPortalSub}</p>
        </div>
        <button
          type="button"
          onClick={onOpenPostRequirement}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#176b50] text-white text-xs font-semibold hover:bg-[#135942] transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>{t.openNewRequest}</span>
        </button>
      </div>

      {/* Sub-navigation tabs */}
      <div className="mt-6 flex flex-wrap items-center gap-1 p-1 bg-[#f0eee8] rounded-xl w-fit">
        {(
          [
            { id: 'requests', label: `${t.myRequestsTab} (${myRequests.length})` },
            { id: 'saved', label: `${t.savedWorkersTab} (${savedWorkers.length})` },
            { id: 'inquiries', label: `${t.directInquiriesTab} (${inquiries.length})` },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setSubTab(tab.id)}
            className={`px-4 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              subTab === tab.id ? 'bg-white text-[#172b26]' : 'text-[#5e6d67] hover:text-[#172b26]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {subTab === 'requests' && (
        <div className="mt-6 space-y-8">
          {/* Current & Active Requests */}
          <section>
            <div className="flex items-center justify-between gap-3 mb-4">
              <h2 className="text-base font-bold text-[#172b26]">
                {t.currentRequests}{' '}
                <span className="font-mono-tabular text-xs text-[#5e6d67]">({currentRequests.length})</span>
              </h2>
              <button
                type="button"
                onClick={onOpenPostRequirement}
                className="text-xs font-semibold text-[#176b50] hover:underline inline-flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{t.openNewRequest}</span>
              </button>
            </div>
            {currentRequests.length === 0 ? (
              <div className="bg-white border border-dashed border-[#d4d8cf] rounded-2xl p-8 text-center">
                <p className="text-sm text-[#5e6d67] mb-4">
                  You have no active work requests right now.
                </p>
                <button
                  type="button"
                  onClick={onOpenPostRequirement}
                  className="px-4 py-2.5 rounded-xl bg-[#176b50] text-white text-xs font-semibold"
                >
                  {t.openNewRequest}
                </button>
              </div>
            ) : (
              <div className="space-y-4">{currentRequests.map(renderRequestCard)}</div>
            )}
          </section>

          {/* Past & Cancelled Requests */}
          <section>
            <h2 className="text-base font-bold text-[#172b26] mb-4">
              {t.pastRequests}{' '}
              <span className="font-mono-tabular text-xs text-[#5e6d67]">({pastRequests.length})</span>
            </h2>
            {pastRequests.length === 0 ? (
              <div className="bg-white border border-[#e5e6df] rounded-2xl p-6 text-xs text-[#5e6d67]">
                Complete or cancelled work requests will appear in your history here.
              </div>
            ) : (
              <div className="space-y-4">{pastRequests.map(renderRequestCard)}</div>
            )}
          </section>
        </div>
      )}

      {subTab === 'saved' && (
        <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {savedWorkers.length === 0 ? (
            <div className="col-span-full bg-white border border-dashed border-[#d4d8cf] rounded-2xl p-10 text-center text-sm text-[#5e6d67]">
              No saved Service Professionals yet. Bookmark Service Professionals from the directory to compare them here.
            </div>
          ) : (
            savedWorkers.map((worker) => (
              <article key={worker.id} className="bg-white border border-[#e5e6df] rounded-2xl p-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="text-sm font-bold text-[#172b26] truncate">{worker.name}</h3>
                    <div className="mt-1.5 flex items-center gap-2">
                      <UserAvatar
                        name={worker.name}
                        photoUrl={worker.photoUrl}
                        fallbackEmoji={worker.emoji}
                        size="sm"
                      />
                      <p className="text-xs text-[#5e6d67] truncate">
                        {formatRoleLabel('worker', lang)} · {TRADE_SINGULAR[worker.trade][lang]} · {worker.area}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onToggleBookmark(worker)}
                    aria-label="Remove saved"
                    className="p-2 rounded-lg bg-[#e6f1eb] text-[#176b50]"
                  >
                    <Bookmark className="w-4 h-4" fill="currentColor" />
                  </button>
                </div>
                <p className="text-xs text-[#5e6d67] mt-3">{worker.skills.join(' · ')}</p>
                <button
                  type="button"
                  onClick={() => onOpenWorker(worker)}
                  className="mt-4 text-xs font-semibold text-[#176b50] hover:underline"
                >
                  {t.viewProfile}
                </button>
              </article>
            ))
          )}
        </div>
      )}

      {subTab === 'inquiries' && (
        <div className="mt-6 space-y-3">
          {inquiries.length === 0 ? (
            <div className="bg-white border border-dashed border-[#d4d8cf] rounded-2xl p-10 text-center text-sm text-[#5e6d67]">
              You have not sent any direct work inquiries yet.
            </div>
          ) : (
            inquiries.map((inq) => (
              <div key={inq.id} className="bg-white border border-[#e5e6df] rounded-2xl p-5">
                <div className="flex items-center justify-between text-xs mb-1">
                  <span className="font-bold text-[#172b26]">To: {inq.workerName}</span>
                  <span className="uppercase font-mono-tabular text-[#5e6d67]">{inq.status}</span>
                </div>
                <p className="text-xs text-[#5e6d67]">{inq.details}</p>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
