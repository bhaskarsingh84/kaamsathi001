import { useMemo, useRef, useState } from 'react';
import { Bookmark, Globe, LocateFixed, MapPin, Search, Wrench, X } from 'lucide-react';
import type { DetectedLocation, GeoPermissionState } from '../lib/useLocationDetection.ts';
import {
  TRADES,
  computeWorkerRating,
  type Lang,
  type ServiceRequest,
  type Trade,
  type WorkerPhoto,
  type WorkerProfile,
  type WorkerReview,
} from '../shared/contracts.ts';
import {
  REQUEST_STATUS_LABELS,
  TRADE_LABELS,
  TRADE_SINGULAR,
  URGENCY_LABELS,
  formatRoleLabel,
  getTranslation,
} from '../shared/i18n.ts';
import { matchesTradeOrText } from '../shared/location.ts';
import type { InfoModalType } from './InfoMenuModals.tsx';
import { UserAvatar } from './UserAvatar.tsx';

interface MarketplaceViewProps {
  lang: Lang;
  onToggleLang: () => void;
  workers: WorkerProfile[];
  photos: WorkerPhoto[];
  reviews: WorkerReview[];
  requests: ServiceRequest[];
  savedWorkerIds: string[];
  loading: boolean;
  showRequestsPrimary?: boolean;
  detectingLocation: boolean;
  locationPermission: GeoPermissionState;
  detectedLocation: DetectedLocation | null;
  locationError: string;
  onDetectLocation: () => Promise<DetectedLocation | null>;
  onOpenWorker: (worker: WorkerProfile) => void;
  onToggleBookmark: (worker: WorkerProfile) => void;
  onOpenPostRequirement: () => void;
  onOpenWorkerHub: () => void;
  onOpenRespondRequest: (request: ServiceRequest) => void;
  onOpenRequestsTab: () => void;
  onOpenInfoModal: (modal: Exclude<InfoModalType, null>) => void;
}

export function MarketplaceView({
  lang,
  onToggleLang,
  workers,
  photos,
  reviews,
  requests,
  savedWorkerIds,
  loading,
  showRequestsPrimary = false,
  detectingLocation,
  locationPermission,
  detectedLocation,
  locationError,
  onDetectLocation,
  onOpenWorker,
  onToggleBookmark,
  onOpenPostRequirement,
  onOpenWorkerHub,
  onOpenRespondRequest,
  onOpenRequestsTab,
  onOpenInfoModal,
}: MarketplaceViewProps) {
  const t = getTranslation(lang);
  const [searchQuery, setSearchQuery] = useState('');
  const [areaQuery, setAreaQuery] = useState('');
  const [tradeQuery, setTradeQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState<'all' | 'available' | 'verified' | Trade>('all');
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const resultsRef = useRef<HTMLDivElement | null>(null);

  const hasActiveSearch =
    Boolean(searchQuery.trim()) ||
    Boolean(areaQuery.trim()) ||
    Boolean(tradeQuery.trim()) ||
    activeFilter !== 'all';

  const clearAllFilters = () => {
    setSearchQuery('');
    setAreaQuery('');
    setTradeQuery('');
    setActiveFilter('all');
  };

  const handleDetectClick = async () => {
    const loc = await onDetectLocation();
    if (loc && loc.withinServiceRegion) {
      setAreaQuery(loc.area);
    }
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setSearchQuery((prev) => prev.trim());
    setAreaQuery((prev) => prev.trim());
    setTradeQuery((prev) => prev.trim());
    resultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const visibleWorkers = useMemo(() => {
    return workers
      .filter((w) => w.verificationStatus !== 'suspended')
      .filter((w) => {
        const tradeNames = [
          w.trade,
          TRADE_LABELS[w.trade].en,
          TRADE_SINGULAR[w.trade].hi,
          TRADE_LABELS[w.trade].hi,
        ];
        const haystack = [w.name, ...tradeNames, w.area, w.bio, w.experienceSummary, ...w.skills]
          .join(' ')
          .toLowerCase();
        const areaHaystack = w.area.toLowerCase();
        const tradeHaystack = tradeNames.join(' ').toLowerCase();

        const matchesQ = matchesTradeOrText(haystack, searchQuery);
        const matchesArea = matchesTradeOrText(areaHaystack, areaQuery);
        const matchesTrade = matchesTradeOrText(tradeHaystack, tradeQuery);
        const matchesFilter =
          activeFilter === 'all' ||
          (activeFilter === 'available' && w.isAvailableToday) ||
          (activeFilter === 'verified' && w.verificationStatus === 'verified') ||
          w.trade === activeFilter;

        return matchesQ && matchesArea && matchesTrade && matchesFilter;
      });
  }, [workers, searchQuery, areaQuery, tradeQuery, activeFilter]);

  const visibleRequests = useMemo(() => {
    return requests
      .filter((r) => r.status !== 'removed')
      .filter((r) => {
        const tradeNames = [
          r.trade,
          TRADE_LABELS[r.trade].en,
          TRADE_SINGULAR[r.trade].hi,
          TRADE_LABELS[r.trade].hi,
        ];
        const haystack = [r.title, r.details, r.area, ...tradeNames].join(' ').toLowerCase();
        const matchesQ = matchesTradeOrText(haystack, searchQuery);
        const matchesArea = matchesTradeOrText(r.area.toLowerCase(), areaQuery);
        const matchesTrade = matchesTradeOrText(tradeNames.join(' ').toLowerCase(), tradeQuery);
        const matchesFilter =
          activeFilter === 'all' ||
          activeFilter === 'available' ||
          activeFilter === 'verified' ||
          r.trade === activeFilter;
        return matchesQ && matchesArea && matchesTrade && matchesFilter;
      });
  }, [requests, searchQuery, areaQuery, tradeQuery, activeFilter]);

  const featuredWorker = workers.find((w) => w.name === 'Ramesh Kumar') || workers[0];

  const getWorkerPhotos = (workerId: string) => photos.filter((p) => p.workerId === workerId);
  const getWorkerRatingInfo = (w: WorkerProfile) => {
    const workerRevs = reviews.filter((r) => r.workerId === w.id);
    return computeWorkerRating(w.baselineRating, w.baselineReviews, workerRevs);
  };

  return (
    <div className="max-w-[1200px] mx-auto px-6 pb-16">
      {/* Utility Language & Location Strip */}
      <div className="pt-5 flex flex-wrap items-center justify-between gap-4 border-b border-[#e5e6df] pb-3">
        <div className="flex flex-wrap items-center gap-3 text-xs">
          <span className="font-semibold text-[#176b50]">{t.eyebrowRegion}</span>
          {detectedLocation && (
            <span className="text-[#5e6d67]">
              · Detected: <strong className="text-[#172b26]">{detectedLocation.area}</strong>
              {!detectedLocation.withinServiceRegion && ` (${detectedLocation.city})`}
            </span>
          )}
        </div>
        <div className="flex items-center gap-4">
          <button
            type="button"
            disabled={detectingLocation}
            onClick={handleDetectClick}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#176b50] hover:underline disabled:opacity-60 whitespace-nowrap shrink-0"
          >
            <LocateFixed className={`w-3.5 h-3.5 ${detectingLocation ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>{detectingLocation ? t.detectingLocation : t.detectLocation}</span>
          </button>
          <button
            type="button"
            onClick={onToggleLang}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#172b26] hover:text-[#176b50] transition-colors whitespace-nowrap shrink-0"
          >
            <Globe className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{t.langSwitchLabel}</span>
          </button>
        </div>
      </div>

      {locationError && (
        <div className="mt-3 rounded-xl bg-amber-50 border border-amber-200 px-4 py-2.5 text-xs text-amber-900">
          {locationError}
        </div>
      )}

      {detectedLocation && !detectedLocation.withinServiceRegion && (
        <div className="mt-3 rounded-xl bg-white border border-[#e5e6df] px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs text-[#5e6d67]">
          <span>
            Your GPS location is in <strong className="text-[#172b26]">{detectedLocation.area}</strong>. Showing Gurugram directory profiles below.
          </span>
          <button
            type="button"
            onClick={() => setAreaQuery(detectedLocation.area)}
            className="font-semibold text-[#176b50] hover:underline"
          >
            Filter by {detectedLocation.area}
          </button>
        </div>
      )}

      {/* Hero Section */}
      {!showRequestsPrimary && (
        <section className="py-10 lg:py-14 grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
          <div className="lg:col-span-7 flex flex-col justify-center">
            <h1 className="text-4xl sm:text-5xl lg:text-[56px] font-extrabold tracking-tight leading-[1.04] text-[#172b26] mb-5 max-w-xl">
              {t.heroTitleStart}
              <span className="text-[#176b50]">{t.heroTitleAccent}</span>
            </h1>
            <p className="text-base text-[#5e6d67] leading-relaxed max-w-lg mb-7">{t.heroBody}</p>
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={onOpenPostRequirement}
                className="px-5 py-3 rounded-xl bg-[#176b50] text-white text-sm font-semibold hover:bg-[#135942] transition-colors whitespace-nowrap shrink-0"
              >
                {t.heroPrimaryCta}
              </button>
              <button
                type="button"
                onClick={onOpenWorkerHub}
                className="px-5 py-3 rounded-xl bg-white border border-[#e5e6df] text-[#172b26] text-sm font-semibold hover:border-[#176b50] transition-colors whitespace-nowrap shrink-0"
              >
                {t.heroSecondaryCta}
              </button>
              <a
                href="#discover-directory"
                className="px-3 py-3 text-sm font-semibold text-[#176b50] hover:underline whitespace-nowrap shrink-0"
              >
                {t.heroBrowseLink}
              </a>
            </div>
            <p className="mt-6 text-xs text-[#5e6d67]">{t.proofCaption}</p>
          </div>

          <div className="lg:col-span-5 flex items-center justify-center">
            <article
              onClick={() => featuredWorker && onOpenWorker(featuredWorker)}
              className="w-full max-w-md bg-white border border-[#e5e6df] rounded-2xl p-6 cursor-pointer hover:border-[#176b50]/50 transition-colors"
            >
              <div className="flex items-center justify-between text-xs text-[#5e6d67] mb-4">
                <span className="font-semibold text-[#172b26]">{t.cardProfileLabel}</span>
                <span>{t.availableToday}</span>
              </div>

              <div className="mb-4">
                <h2 className="text-base font-bold text-[#172b26] truncate">
                  {featuredWorker?.name || 'Ramesh Kumar'}
                </h2>
                <div className="mt-2 flex items-center gap-3.5">
                  <UserAvatar
                    name={featuredWorker?.name || 'Ramesh Kumar'}
                    photoUrl={featuredWorker?.photoUrl}
                    fallbackEmoji={featuredWorker?.emoji || '👨🏽‍🔧'}
                    size="lg"
                  />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[#176b50]">
                      {formatRoleLabel('worker', lang)} ·{' '}
                      {featuredWorker ? TRADE_SINGULAR[featuredWorker.trade][lang] : 'Electrician'}
                    </p>
                    <p className="text-xs text-[#5e6d67] mt-0.5">
                      {featuredWorker?.area || 'Sector 56'} ·{' '}
                      <span className="font-mono-tabular text-[#c26537]">
                        ★ 4.9 · 38 {t.reviewsShort} · 12 {t.yearsExpShort}
                      </span>
                    </p>
                  </div>
                </div>
              </div>

              <p className="text-xs text-[#5e6d67] mb-4">
                {(featuredWorker?.skills || ['Wiring', 'Fans & lights', 'Switchboards']).join(' · ')}
              </p>

              <div className="relative h-44 rounded-xl overflow-hidden bg-[#ece9df] border border-[#e5e6df]">
                {!heroImgFailed ? (
                  <img
                    src="/assets/aistudio/electrician-switchboard_f068b6f6.png"
                    alt="Newly fitted wall switchboard in an apartment"
                    referrerPolicy="no-referrer"
                    onError={() => setHeroImgFailed(true)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center p-4 text-center bg-gradient-to-br from-[#e6f1eb] to-[#f0eee8]">
                    <Wrench className="w-6 h-6 text-[#176b50] mb-2" />
                    <span className="text-xs font-semibold text-[#172b26]">
                      Switchboard installation · Sector 56
                    </span>
                  </div>
                )}
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/40 to-transparent px-3.5 py-2.5">
                  <p className="text-xs font-medium text-white">
                    {t.recentWork} · Switchboard installation
                  </p>
                </div>
              </div>
            </article>
          </div>
        </section>
      )}

      {/* Search Panel (Available in both Professionals & Requests views) */}
      <section id="discover-directory" className="pt-4">
        <form
          onSubmit={handleSearchSubmit}
          className="bg-white border border-[#e5e6df] rounded-2xl p-2 grid grid-cols-1 md:grid-cols-12 gap-2 mb-8"
        >
          <label className="md:col-span-4 flex items-center gap-2.5 px-3 py-2.5">
            <Search className="w-4 h-4 text-[#5e6d67] shrink-0" aria-hidden="true" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t.searchPlaceholder}
              aria-label={t.searchPlaceholder}
              className="w-full text-sm bg-transparent text-[#172b26] placeholder:text-[#7e8a84] focus:outline-none"
            />
          </label>
          <div className="md:col-span-3 flex items-center gap-2 px-3 py-2.5 md:border-l border-[#e5e6df]">
            <MapPin className="w-4 h-4 text-[#5e6d67] shrink-0" aria-hidden="true" />
            <input
              type="text"
              value={areaQuery}
              onChange={(e) => setAreaQuery(e.target.value)}
              placeholder={t.areaPlaceholder}
              aria-label={t.areaPlaceholder}
              className="w-full text-sm bg-transparent text-[#172b26] placeholder:text-[#7e8a84] focus:outline-none min-w-0"
            />
            <button
              type="button"
              disabled={detectingLocation}
              onClick={handleDetectClick}
              title={
                locationPermission === 'denied'
                  ? 'Location permission blocked in browser settings'
                  : t.detectLocation
              }
              aria-label={t.detectLocation}
              className="p-1.5 rounded-lg text-[#176b50] hover:bg-[#e6f1eb] disabled:opacity-50 shrink-0"
            >
              <LocateFixed className={`w-4 h-4 ${detectingLocation ? 'animate-spin' : ''}`} />
            </button>
          </div>
          <label className="md:col-span-3 flex items-center gap-2.5 px-3 py-2.5 md:border-l border-[#e5e6df]">
            <Wrench className="w-4 h-4 text-[#5e6d67] shrink-0" aria-hidden="true" />
            <input
              type="text"
              value={tradeQuery}
              onChange={(e) => setTradeQuery(e.target.value)}
              placeholder={t.tradePlaceholder}
              aria-label={t.tradePlaceholder}
              className="w-full text-sm bg-transparent text-[#172b26] placeholder:text-[#7e8a84] focus:outline-none"
            />
          </label>
          <button
            type="submit"
            className="md:col-span-2 rounded-xl bg-[#176b50] text-white text-xs font-semibold px-4 py-3 hover:bg-[#135942] transition-colors whitespace-nowrap shrink-0"
          >
            {t.findBtn}
          </button>
        </form>
      </section>

      {/* Professionals Directory */}
      {!showRequestsPrimary && (
        <section ref={resultsRef}>
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 mb-5">
            <div>
              <p className="text-xs font-semibold text-[#176b50] mb-1">{t.directoryEyebrow}</p>
              <h2 className="text-2xl font-bold tracking-tight text-[#172b26]">{t.directoryTitle}</h2>
            </div>
            <div className="flex items-center gap-3">
              {hasActiveSearch && (
                <button
                  type="button"
                  onClick={clearAllFilters}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#176b50] hover:underline"
                >
                  <X className="w-3.5 h-3.5" />
                  <span>{t.clearFilters}</span>
                </button>
              )}
              <p className="text-xs text-[#5e6d67]">{t.directorySubtitle}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 mb-5" role="group" aria-label="Filter professionals">
            <button
              type="button"
              onClick={() => setActiveFilter('all')}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                activeFilter === 'all'
                  ? 'bg-[#176b50] text-white'
                  : 'bg-white border border-[#e5e6df] text-[#5e6d67] hover:text-[#172b26]'
              }`}
            >
              {t.filterEveryone}
            </button>
            {TRADES.map((trade) => (
              <button
                key={trade}
                type="button"
                onClick={() => setActiveFilter(trade)}
                className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  activeFilter === trade
                    ? 'bg-[#176b50] text-white'
                    : 'bg-white border border-[#e5e6df] text-[#5e6d67] hover:text-[#172b26]'
                }`}
              >
                {TRADE_LABELS[trade][lang]}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setActiveFilter('available')}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                activeFilter === 'available'
                  ? 'bg-[#176b50] text-white'
                  : 'bg-white border border-[#e5e6df] text-[#5e6d67] hover:text-[#172b26]'
              }`}
            >
              {t.filterAvailable}
            </button>
            <button
              type="button"
              onClick={() => setActiveFilter('verified')}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                activeFilter === 'verified'
                  ? 'bg-[#176b50] text-white'
                  : 'bg-white border border-[#e5e6df] text-[#5e6d67] hover:text-[#172b26]'
              }`}
            >
              {t.filterVerified}
            </button>
          </div>

          <div className="flex items-center justify-between text-xs text-[#5e6d67] mb-4 font-mono-tabular">
            <span>
              {visibleWorkers.length}{' '}
              {visibleWorkers.length === 1 ? t.professionalCountSingular : t.professionalsCount}
            </span>
            <span>{areaQuery.trim() ? areaQuery.trim() : 'Gurugram'}</span>
          </div>

          {loading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {Array.from({ length: 6 }).map((_, idx) => (
                <div key={idx} className="h-44 rounded-2xl bg-white border border-[#e5e6df] animate-pulse p-5" />
              ))}
            </div>
          ) : visibleWorkers.length === 0 ? (
            <div className="bg-white border border-dashed border-[#d4d8cf] rounded-2xl p-10 text-center space-y-3">
              <p className="text-sm text-[#5e6d67]">{t.noWorkerMatches}</p>
              {hasActiveSearch && (
                <button
                  type="button"
                  onClick={clearAllFilters}
                  className="px-4 py-2 rounded-xl bg-[#f0eee8] text-xs font-semibold text-[#172b26] hover:bg-[#e5e6df]"
                >
                  {t.clearFilters}
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {visibleWorkers.map((worker) => {
                const { avgRating, totalReviews } = getWorkerRatingInfo(worker);
                const workerPhotoCount = getWorkerPhotos(worker.id).length;
                const isSaved = savedWorkerIds.includes(worker.id);

                return (
                  <article
                    key={worker.id}
                    onClick={() => onOpenWorker(worker)}
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onOpenWorker(worker);
                      }
                    }}
                    className="bg-white border border-[#e5e6df] rounded-2xl p-5 cursor-pointer hover:border-[#176b50]/60 transition-colors flex flex-col justify-between"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <h3 className="text-sm font-bold text-[#172b26] truncate">{worker.name}</h3>
                          <div className="mt-1.5 flex items-center gap-2.5 min-w-0">
                            <UserAvatar
                              name={worker.name}
                              photoUrl={worker.photoUrl}
                              fallbackEmoji={worker.emoji}
                              size="sm"
                            />
                            <div className="min-w-0">
                              <p className="text-[11px] font-semibold text-[#176b50] truncate">
                                {formatRoleLabel('worker', lang)}
                              </p>
                              <p className="text-xs text-[#5e6d67] truncate">
                                {TRADE_SINGULAR[worker.trade][lang]} ·{' '}
                                <span className="font-mono-tabular">{worker.yearsExperience}</span> {t.yearsExpShort}
                              </p>
                            </div>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onToggleBookmark(worker);
                          }}
                          aria-label={isSaved ? t.savedProfile : t.saveProfile}
                          className={`p-2 rounded-lg transition-colors shrink-0 ${
                            isSaved ? 'text-[#176b50] bg-[#e6f1eb]' : 'text-[#5e6d67] hover:bg-[#f0eee8]'
                          }`}
                        >
                          <Bookmark className="w-4 h-4" fill={isSaved ? 'currentColor' : 'none'} />
                        </button>
                      </div>

                      <div className="mt-3 text-xs font-mono-tabular text-[#c26537]">
                        {totalReviews > 0 ? (
                          <>
                            ★ {avgRating.toFixed(1)}{' '}
                            <span className="text-[#5e6d67]">
                              ({totalReviews} {t.reviewsShort})
                            </span>
                          </>
                        ) : (
                          <span className="text-[#5e6d67]">New profile</span>
                        )}
                        {workerPhotoCount > 0 && (
                          <span className="text-[#5e6d67]"> · {workerPhotoCount} photos</span>
                        )}
                      </div>

                      <p className="mt-2 text-xs text-[#5e6d67] line-clamp-2">{worker.skills.join(' · ')}</p>
                    </div>

                    <div className="mt-4 pt-3 border-t border-[#eff0eb] flex items-center justify-between gap-2 text-xs">
                      <span className="text-[#5e6d67] truncate">
                        {worker.area}
                        {worker.isAvailableToday ? ` · ${t.availableToday}` : ''}
                        {worker.verificationStatus === 'verified' ? ` · ${t.verificationVerified}` : ''}
                      </span>
                      <span className="text-[#176b50] font-semibold whitespace-nowrap shrink-0">
                        {t.viewProfile}
                      </span>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Customer Requests Board */}
      <section className={showRequestsPrimary ? 'pt-2' : 'pt-14'} aria-labelledby="requests-heading">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-5">
          <div>
            <p className="text-xs font-semibold text-[#176b50] mb-1">{t.requestsEyebrow}</p>
            <h2 id="requests-heading" className="text-2xl font-bold tracking-tight text-[#172b26]">
              {t.requestsTitle}
            </h2>
            <p className="text-xs text-[#5e6d67] mt-1">{t.requestsSubtitle}</p>
          </div>
          <button
            type="button"
            onClick={onOpenPostRequirement}
            className="px-4 py-2.5 rounded-xl bg-[#176b50] text-white text-xs font-semibold hover:bg-[#135942] transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto"
          >
            {t.postRequirement}
          </button>
        </div>

        {visibleRequests.length === 0 ? (
          <div className="bg-white border border-dashed border-[#d4d8cf] rounded-2xl p-10 text-center space-y-3">
            <p className="text-sm text-[#5e6d67]">{t.noRequestsYet}</p>
            {hasActiveSearch && (
              <button
                type="button"
                onClick={clearAllFilters}
                className="px-4 py-2 rounded-xl bg-[#f0eee8] text-xs font-semibold text-[#172b26]"
              >
                {t.clearFilters}
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {visibleRequests.map((req) => (
              <article
                key={req.id}
                className="bg-white border border-[#e5e6df] rounded-2xl p-5 flex flex-col justify-between"
              >
                <div>
                  <div className="text-xs text-[#5e6d67] mb-2">
                    <span className="font-semibold text-[#176b50]">{TRADE_SINGULAR[req.trade][lang]}</span>
                    {' · '}
                    <span>{req.area}</span>
                    {' · '}
                    <span>{URGENCY_LABELS[req.urgency][lang]}</span>
                  </div>
                  <h3 className="text-sm font-bold text-[#172b26] mb-1.5">{req.title}</h3>
                  <p className="text-xs text-[#5e6d67] leading-relaxed">{req.details}</p>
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
                            alt={`${req.title} attachment ${idx + 1}`}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        </a>
                      ))}
                    </div>
                  )}
                </div>

                <div className="mt-4 pt-3 border-t border-[#eff0eb] flex items-center justify-between gap-2">
                  <span className="text-xs text-[#5e6d67] font-mono-tabular">
                    {req.responseCount}{' '}
                    {req.responseCount === 1 ? t.responseSingular : t.responsesLabel}
                    {req.taggedWorkerIds && req.taggedWorkerIds.length > 0
                      ? ` · ${req.taggedWorkerIds.length} tagged`
                      : ''}
                    {req.sample ? ` · ${t.sampleBadge}` : ''}
                    {' · '}
                    <strong className="text-[#172b26]">{REQUEST_STATUS_LABELS[req.status][lang]}</strong>
                  </span>
                  {req.status === 'open' && (
                    <button
                      type="button"
                      onClick={() => onOpenRespondRequest(req)}
                      className="px-3 py-1.5 rounded-lg bg-[#e6f1eb] text-[#176b50] text-xs font-semibold hover:bg-[#d5eadf] transition-colors whitespace-nowrap shrink-0"
                    >
                      {t.respondAction}
                    </button>
                  )}
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {!showRequestsPrimary && (
        <section className="mt-14 rounded-2xl bg-[#183c31] text-white p-7 sm:p-9 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
          <div>
            <h2 className="text-xl sm:text-2xl font-bold tracking-tight mb-1.5">{t.ctaBannerTitle}</h2>
            <p className="text-sm text-[#c7d6cd] max-w-xl">{t.ctaBannerBody}</p>
          </div>
          <button
            type="button"
            onClick={onOpenWorkerHub}
            className="px-5 py-3 rounded-xl bg-[#f7f6f2] text-[#172b26] text-xs font-bold hover:bg-white transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto"
          >
            {t.ctaBannerButton}
          </button>
        </section>
      )}

      <footer className="mt-14 pt-6 border-t border-[#e5e6df] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-[#5e6d67]">
        <span>{t.footerLeft}</span>
        <div className="flex flex-wrap items-center gap-4">
          <button type="button" onClick={onOpenRequestsTab} className="font-semibold text-[#172b26] hover:text-[#176b50]">
            {t.navRequests}
          </button>
          <button type="button" onClick={() => onOpenInfoModal('support')} className="font-semibold text-[#172b26] hover:text-[#176b50]">
            {t.navSupport24x7}
          </button>
          <button type="button" onClick={() => onOpenInfoModal('about')} className="font-semibold text-[#172b26] hover:text-[#176b50]">
            {t.navAboutUs}
          </button>
          <button type="button" onClick={() => onOpenInfoModal('version')} className="font-semibold text-[#172b26] hover:text-[#176b50]">
            {t.navVersion}
          </button>
          <a href="/api/docs" target="_blank" rel="noreferrer" className="text-[#176b50] font-semibold hover:underline">
            API Docs
          </a>
        </div>
      </footer>
    </div>
  );
}
