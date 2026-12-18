import { useState } from 'react';
import { RefreshCw, ShieldCheck, UserPlus } from 'lucide-react';
import type {
  AuditLog,
  Lang,
  RequestStatus,
  ServiceRequest,
  UserProfile,
  VerificationStatus,
  WorkerProfile,
  WorkerReview,
} from '../shared/contracts.ts';
import { REQUEST_STATUS_LABELS, TRADE_SINGULAR, formatRoleLabel, getTranslation } from '../shared/i18n.ts';

interface AdminConsoleViewProps {
  lang: Lang;
  user: UserProfile | null;
  workers: WorkerProfile[];
  requests: ServiceRequest[];
  reviews: WorkerReview[];
  adminUsers: UserProfile[];
  auditLogs: AuditLog[];
  onSeedBaseline: () => Promise<void>;
  onSeedTestCohort: () => Promise<void>;
  onSetWorkerVerification: (worker: WorkerProfile, status: VerificationStatus) => Promise<void>;
  onModerateRequest: (request: ServiceRequest, status: RequestStatus) => Promise<void>;
  onToggleReviewVisibility: (review: WorkerReview, isHidden: boolean) => Promise<void>;
}

export function AdminConsoleView({
  lang,
  user,
  workers,
  requests,
  reviews,
  adminUsers,
  auditLogs,
  onSeedBaseline,
  onSeedTestCohort,
  onSetWorkerVerification,
  onModerateRequest,
  onToggleReviewVisibility,
}: AdminConsoleViewProps) {
  const t = getTranslation(lang);
  const [seeding, setSeeding] = useState(false);
  const [seedingCohort, setSeedingCohort] = useState(false);
  const [busyKey, setBusyKey] = useState<string | null>(null);

  if (!user || user.role !== 'admin') {
    return (
      <div className="max-w-[900px] mx-auto px-6 py-16">
        <div className="bg-white border border-[#e5e6df] rounded-2xl p-8 text-center">
          <h1 className="text-xl font-bold text-[#172b26] mb-2">Administrator access required</h1>
          <p className="text-sm text-[#5e6d67]">
            Sign in with a verified administrator account to access verification queues and audit logs.
          </p>
        </div>
      </div>
    );
  }

  const liveWorkers = workers.filter((w) => !w.isBaselineOnly);
  const liveRequests = requests.filter((r) => !r.isBaselineOnly);
  const verifiedCount = liveWorkers.filter((w) => w.verificationStatus === 'verified').length;
  const openRequestsCount = liveRequests.filter((r) => r.status === 'open').length;

  return (
    <div className="max-w-[1200px] mx-auto px-6 py-10 space-y-8">
      <div className="pb-6 border-b border-[#e5e6df] flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-[#176b50] mb-1 inline-flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4" />
            <span>RBAC · {user.email}</span>
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#172b26]">{t.adminTitle}</h1>
          <p className="text-sm text-[#5e6d67] mt-1">{t.adminSub}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 self-start sm:self-auto">
          <button
            type="button"
            disabled={seedingCohort}
            onClick={async () => {
              setSeedingCohort(true);
              try {
                await onSeedTestCohort();
              } finally {
                setSeedingCohort(false);
              }
            }}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#183c31] text-white text-xs font-semibold hover:bg-[#112c24] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
          >
            <UserPlus className="w-3.5 h-3.5" />
            <span>{seedingCohort ? 'Creating...' : t.seedTestCohortBtn}</span>
          </button>
          <button
            type="button"
            disabled={seeding}
            onClick={async () => {
              setSeeding(true);
              try {
                await onSeedBaseline();
              } finally {
                setSeeding(false);
              }
            }}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#176b50] text-white text-xs font-semibold hover:bg-[#135942] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${seeding ? 'animate-spin' : ''}`} />
            <span>{seeding ? 'Syncing...' : t.seedBaselineBtn}</span>
          </button>
        </div>
      </div>

      {/* Tabular KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Database Service Professionals', value: liveWorkers.length },
          { label: 'Verified Profiles', value: verifiedCount },
          { label: 'Open Requests', value: openRequestsCount },
          { label: 'Registered Accounts', value: adminUsers.length },
        ].map((kpi) => (
          <div key={kpi.label} className="bg-white border border-[#e5e6df] rounded-xl p-4">
            <p className="text-xs text-[#5e6d67]">{kpi.label}</p>
            <p className="text-2xl font-bold font-mono-tabular text-[#172b26] mt-1">{kpi.value}</p>
          </div>
        ))}
      </div>

      {/* Service Professional Verification Queue */}
      <section className="bg-white border border-[#e5e6df] rounded-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[#e5e6df] flex items-center justify-between">
          <h2 className="text-base font-bold text-[#172b26]">{t.verificationQueue}</h2>
          <span className="text-xs font-mono-tabular text-[#5e6d67]">{liveWorkers.length} records</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-[#e5e6df] bg-[#f7f6f2] text-[#5e6d67]">
                <th className="py-3 px-4 font-semibold">Service Professional</th>
                <th className="py-3 px-4 font-semibold">Trade</th>
                <th className="py-3 px-4 font-semibold">Area</th>
                <th className="py-3 px-4 font-semibold">Exp</th>
                <th className="py-3 px-4 font-semibold">Status</th>
                <th className="py-3 px-4 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {liveWorkers.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 px-4 text-center text-[#5e6d67]">
                    No database Service Professional profiles yet. Click &ldquo;{t.seedBaselineBtn}&rdquo; above to import the Gurugram directory into Firestore.
                  </td>
                </tr>
              ) : (
                liveWorkers.map((w) => (
                  <tr key={w.id} className="border-b border-[#eff0eb] hover:bg-[#f7f6f2]/60">
                    <td className="py-3 px-4 font-semibold text-[#172b26]">{w.name}</td>
                    <td className="py-3 px-4 text-[#5e6d67]">{TRADE_SINGULAR[w.trade][lang]}</td>
                    <td className="py-3 px-4 text-[#5e6d67]">{w.area}</td>
                    <td className="py-3 px-4 font-mono-tabular text-[#5e6d67]">{w.yearsExperience}y</td>
                    <td className="py-3 px-4 font-mono-tabular uppercase">
                      <span
                        className={
                          w.verificationStatus === 'verified'
                            ? 'text-[#16a34a] font-semibold'
                            : w.verificationStatus === 'suspended'
                              ? 'text-[#dc2626] font-semibold'
                              : 'text-[#d97706] font-semibold'
                        }
                      >
                        {w.verificationStatus}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right space-x-2 whitespace-nowrap">
                      {w.verificationStatus !== 'verified' && (
                        <button
                          type="button"
                          disabled={busyKey === w.id}
                          onClick={async () => {
                            setBusyKey(w.id);
                            try {
                              await onSetWorkerVerification(w, 'verified');
                            } finally {
                              setBusyKey(null);
                            }
                          }}
                          className="px-2.5 py-1 rounded bg-[#e6f1eb] text-[#176b50] font-semibold"
                        >
                          {t.verifyAction}
                        </button>
                      )}
                      {w.verificationStatus !== 'suspended' && (
                        <button
                          type="button"
                          disabled={busyKey === w.id}
                          onClick={async () => {
                            setBusyKey(w.id);
                            try {
                              await onSetWorkerVerification(w, 'suspended');
                            } finally {
                              setBusyKey(null);
                            }
                          }}
                          className="px-2.5 py-1 rounded bg-red-50 text-red-700 font-semibold"
                        >
                          {t.suspendAction}
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Service Request Moderation & Review Moderation */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="bg-white border border-[#e5e6df] rounded-2xl overflow-hidden">
          <div className="px-6 py-4 border-b border-[#e5e6df] flex items-center justify-between">
            <h2 className="text-base font-bold text-[#172b26]">{t.requestModeration}</h2>
            <span className="text-xs font-mono-tabular text-[#5e6d67]">{liveRequests.length}</span>
          </div>
          <div className="divide-y divide-[#eff0eb]">
            {liveRequests.length === 0 ? (
              <p className="p-6 text-xs text-[#5e6d67]">No live requests in Firestore yet.</p>
            ) : (
              liveRequests.map((req) => (
                <div key={req.id} className="p-4 flex items-center justify-between gap-3 text-xs">
                  <div className="min-w-0">
                    <p className="font-semibold text-[#172b26] truncate">{req.title}</p>
                    <p className="text-[#5e6d67]">
                      {req.trade} · {req.area} ·{' '}
                      <span className="font-mono-tabular uppercase">
                        {REQUEST_STATUS_LABELS[req.status][lang]}
                      </span>
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={busyKey === req.id}
                    onClick={async () => {
                      setBusyKey(req.id);
                      try {
                        await onModerateRequest(
                          req,
                          req.status === 'removed' || req.status === 'cancelled' ? 'open' : 'cancelled',
                        );
                      } finally {
                        setBusyKey(null);
                      }
                    }}
                    className="px-2.5 py-1 rounded bg-[#f0eee8] text-[#172b26] font-semibold shrink-0"
                  >
                    {req.status === 'removed' || req.status === 'cancelled' ? t.restoreAction : t.cancelRequest}
                  </button>
                </div>
              ))
            )}
          </div>
        </section>

        <section className="bg-white border border-[#e5e6df] rounded-2xl overflow-hidden">
          <div className="px-6 py-4 border-b border-[#e5e6df] flex items-center justify-between">
            <h2 className="text-base font-bold text-[#172b26]">{t.reviewModeration}</h2>
            <span className="text-xs font-mono-tabular text-[#5e6d67]">{reviews.length}</span>
          </div>
          <div className="divide-y divide-[#eff0eb]">
            {reviews.length === 0 ? (
              <p className="p-6 text-xs text-[#5e6d67]">No written customer reviews submitted yet.</p>
            ) : (
              reviews.map((rev) => (
                <div key={rev.id} className="p-4 flex items-center justify-between gap-3 text-xs">
                  <div className="min-w-0">
                    <p className="font-semibold text-[#172b26]">
                      {rev.customerName} · <span className="font-mono-tabular text-[#c26537]">★ {rev.rating}</span>
                    </p>
                    <p className="text-[#5e6d67] truncate">{rev.comment}</p>
                  </div>
                  <button
                    type="button"
                    disabled={busyKey === rev.id}
                    onClick={async () => {
                      setBusyKey(rev.id);
                      try {
                        await onToggleReviewVisibility(rev, !rev.isHidden);
                      } finally {
                        setBusyKey(null);
                      }
                    }}
                    className="px-2.5 py-1 rounded bg-[#f0eee8] text-[#172b26] font-semibold shrink-0"
                  >
                    {rev.isHidden ? t.unhideReview : t.hideReview}
                  </button>
                </div>
              ))
            )}
          </div>
        </section>
      </div>

      {/* Registered Accounts Directory */}
      <section className="bg-white border border-[#e5e6df] rounded-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[#e5e6df] flex items-center justify-between">
          <h2 className="text-base font-bold text-[#172b26]">{t.registeredAccounts}</h2>
          <span className="text-xs font-mono-tabular text-[#5e6d67]">{adminUsers.length} accounts</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-[#e5e6df] bg-[#f7f6f2] text-[#5e6d67]">
                <th className="py-3 px-4 font-semibold">Name</th>
                <th className="py-3 px-4 font-semibold">Role</th>
                <th className="py-3 px-4 font-semibold">Email</th>
                <th className="py-3 px-4 font-semibold">Area</th>
                <th className="py-3 px-4 font-semibold">Phone</th>
              </tr>
            </thead>
            <tbody>
              {adminUsers.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 px-4 text-center text-[#5e6d67]">
                    No registered accounts found yet. Click &ldquo;{t.seedTestCohortBtn}&rdquo; above to add sample test Customers and Service Professionals.
                  </td>
                </tr>
              ) : (
                adminUsers.map((acct) => (
                  <tr key={acct.uid} className="border-b border-[#eff0eb] hover:bg-[#f7f6f2]/60">
                    <td className="py-3 px-4 font-semibold text-[#172b26]">{acct.name}</td>
                    <td className="py-3 px-4 font-semibold text-[#176b50]">{formatRoleLabel(acct.role, lang)}</td>
                    <td className="py-3 px-4 text-[#5e6d67] font-mono-tabular">{acct.email}</td>
                    <td className="py-3 px-4 text-[#5e6d67]">{acct.area}</td>
                    <td className="py-3 px-4 text-[#5e6d67] font-mono-tabular">{acct.phone || '—'}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Audit Log */}
      <section className="bg-white border border-[#e5e6df] rounded-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[#e5e6df]">
          <h2 className="text-base font-bold text-[#172b26]">{t.auditTrail}</h2>
        </div>
        <div className="divide-y divide-[#eff0eb]">
          {auditLogs.length === 0 ? (
            <p className="p-6 text-xs text-[#5e6d67]">No admin moderation events logged yet.</p>
          ) : (
            auditLogs.map((log) => (
              <div key={log.id} className="px-6 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                <div>
                  <span className="font-mono-tabular font-semibold text-[#176b50] mr-2">{log.action}</span>
                  <span className="text-[#172b26]">{log.summary}</span>
                </div>
                <span className="text-[#5e6d67] font-mono-tabular shrink-0">
                  {log.actorEmail} {log.createdAt ? `· ${new Date(log.createdAt).toLocaleString()}` : ''}
                </span>
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
}
