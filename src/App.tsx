import { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { AdminConsoleView } from './components/AdminConsoleView.tsx';
import { CustomerHubView } from './components/CustomerHubView.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { InfoMenuModals, type InfoModalType } from './components/InfoMenuModals.tsx';
import { MarketplaceView } from './components/MarketplaceView.tsx';
import { AccountModal, PostRequirementModal, RespondRequestModal } from './components/Modals.tsx';
import { TopBar, type ActiveTab } from './components/TopBar.tsx';
import { WorkerHubView } from './components/WorkerHubView.tsx';
import { WorkerProfileModal } from './components/WorkerProfileModal.tsx';
import { BASELINE_PHOTOS, BASELINE_REQUESTS, BASELINE_WORKERS } from './data/baselineCatalog.ts';
import { auth, logOut, signInWithGoogle, testConnection } from './lib/firebase.ts';
import {
  adminModerateRequest,
  adminSeedBaselineCatalog,
  adminSeedTestCohort,
  adminSetWorkerVerification,
  adminToggleReviewVisibility,
  assignResponseToRequest,
  assignWorkerToRequest,
  cancelServiceRequest,
  completeServiceRequest,
  createServiceRequest,
  deleteWorkerPhotoRecord,
  fetchAdminUsersAndLogs,
  fetchAllWorkerPhotos,
  fetchCustomerInquiries,
  fetchCustomerResponses,
  fetchPublicWorkers,
  fetchSavedWorkerIds,
  fetchServiceRequests,
  fetchVisibleReviews,
  fetchWorkerInquiries,
  fetchWorkerSentResponses,
  reopenServiceRequest,
  replyToWorkerReview,
  respondToServiceRequest,
  sendDirectInquiry,
  submitWorkerReview,
  syncAuthenticatedUser,
  toggleSavedWorker,
  toggleTagWorkerOnRequest,
  updateCurrentUserProfile,
  updateInquiryStatus,
  uploadAndSaveWorkerPhoto,
  upsertMyWorkerProfile,
} from './lib/firestoreService.ts';
import { useLocationDetection } from './lib/useLocationDetection.ts';
import type {
  AuditLog,
  DirectInquiry,
  Lang,
  RequestResponse,
  RequestStatus,
  ServiceRequest,
  Trade,
  UrgencyOption,
  UserProfile,
  VerificationStatus,
  WorkerPhoto,
  WorkerProfile,
  WorkerReview,
} from './shared/contracts.ts';

function KaamSaathiApp() {
  const [lang, setLang] = useState<Lang>('en');
  const [activeTab, setActiveTab] = useState<ActiveTab>('directory');
  const [user, setUser] = useState<UserProfile | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);

  const [dbWorkers, setDbWorkers] = useState<WorkerProfile[]>([]);
  const [dbPhotos, setDbPhotos] = useState<WorkerPhoto[]>([]);
  const [dbRequests, setDbRequests] = useState<ServiceRequest[]>([]);
  const [reviews, setReviews] = useState<WorkerReview[]>([]);
  const [loadingPublic, setLoadingPublic] = useState(true);

  const [savedWorkerIds, setSavedWorkerIds] = useState<string[]>([]);
  const [customerResponses, setCustomerResponses] = useState<RequestResponse[]>([]);
  const [customerInquiries, setCustomerInquiries] = useState<DirectInquiry[]>([]);
  const [workerInquiries, setWorkerInquiries] = useState<DirectInquiry[]>([]);
  const [workerSentResponses, setWorkerSentResponses] = useState<RequestResponse[]>([]);
  const [adminUsers, setAdminUsers] = useState<UserProfile[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);

  const [selectedWorker, setSelectedWorker] = useState<WorkerProfile | null>(null);
  const [postReqOpen, setPostReqOpen] = useState(false);
  const [respondingRequest, setRespondingRequest] = useState<ServiceRequest | null>(null);
  const [accountOpen, setAccountOpen] = useState(false);
  const [infoModal, setInfoModal] = useState<InfoModalType>(null);
  const [toastMsg, setToastMsg] = useState('');

  const {
    detecting: detectingLocation,
    permissionState: locationPermission,
    detectedLocation,
    error: locationError,
    detectLocation,
  } = useLocationDetection();

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
  }, []);

  useEffect(() => {
    if (!toastMsg) return;
    const timer = window.setTimeout(() => setToastMsg(''), 3000);
    return () => window.clearTimeout(timer);
  }, [toastMsg]);

  const loadPublicData = useCallback(async (isAdminUser: boolean) => {
    setLoadingPublic(true);
    try {
      const [workersList, photosList, requestsList, reviewsList] = await Promise.all([
        fetchPublicWorkers(),
        fetchAllWorkerPhotos(),
        fetchServiceRequests(),
        fetchVisibleReviews(isAdminUser),
      ]);
      setDbWorkers(workersList);
      setDbPhotos(photosList);
      setDbRequests(requestsList);
      setReviews(reviewsList);
    } catch (err) {
      console.error('Public data fetch error:', err);
    } finally {
      setLoadingPublic(false);
    }
  }, []);

  const loadUserScopedData = useCallback(async (profile: UserProfile) => {
    try {
      const [savedIds, custResps, custInqs, workInqs, sentResps] = await Promise.all([
        fetchSavedWorkerIds(profile.uid),
        fetchCustomerResponses(profile.uid),
        fetchCustomerInquiries(profile.uid),
        fetchWorkerInquiries(profile.uid),
        fetchWorkerSentResponses(profile.uid),
      ]);
      setSavedWorkerIds(savedIds);
      setCustomerResponses(custResps);
      setCustomerInquiries(custInqs);
      setWorkerInquiries(workInqs);
      setWorkerSentResponses(sentResps);

      if (profile.role === 'admin') {
        const adminData = await fetchAdminUsersAndLogs();
        setAdminUsers(adminData.users);
        setAuditLogs(adminData.auditLogs);
      } else {
        setAdminUsers([]);
        setAuditLogs([]);
      }
    } catch (err) {
      console.error('User-scoped data fetch error:', err);
    }
  }, []);

  useEffect(() => {
    void testConnection();
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      if (!fbUser) {
        setUser(null);
        setSavedWorkerIds([]);
        setCustomerResponses([]);
        setCustomerInquiries([]);
        setWorkerInquiries([]);
        setWorkerSentResponses([]);
        setAdminUsers([]);
        setAuditLogs([]);
        setAuthReady(true);
        void loadPublicData(false);
        return;
      }

      try {
        const synced = await syncAuthenticatedUser(fbUser);
        setUser(synced);
        setLang(synced.preferredLang);
        setAuthReady(true);
        await Promise.all([loadPublicData(synced.role === 'admin'), loadUserScopedData(synced)]);
      } catch (err) {
        console.error('Auth sync failed:', err);
        setAuthReady(true);
        showToast(err instanceof Error ? err.message : 'Sign-in sync error');
      }
    });

    return unsub;
  }, [loadPublicData, loadUserScopedData, showToast]);

  // Merge Firestore live records with baseline Gurugram showcase entries that haven't been seeded yet
  const workers = useMemo(() => {
    const dbIds = new Set(dbWorkers.map((w) => w.id));
    const missingBaseline = BASELINE_WORKERS.filter((bw) => !dbIds.has(bw.id));
    return [...dbWorkers, ...missingBaseline];
  }, [dbWorkers]);

  const photos = useMemo(() => {
    const dbIds = new Set(dbPhotos.map((p) => p.id));
    const missingBaseline = BASELINE_PHOTOS.filter((bp) => !dbIds.has(bp.id));
    return [...dbPhotos, ...missingBaseline];
  }, [dbPhotos]);

  const requests = useMemo(() => {
    const dbIds = new Set(dbRequests.map((r) => r.id));
    const missingBaseline = BASELINE_REQUESTS.filter((br) => !dbIds.has(br.id));
    return [...dbRequests, ...missingBaseline];
  }, [dbRequests]);

  const myWorkerProfile = useMemo(() => {
    if (!user) return null;
    return workers.find((w) => w.ownerUid === user.uid) || null;
  }, [workers, user]);

  const myWorkerPhotos = useMemo(() => {
    if (!myWorkerProfile) return [];
    return photos.filter((p) => p.workerId === myWorkerProfile.id);
  }, [photos, myWorkerProfile]);

  const myCustomerRequests = useMemo(() => {
    if (!user) return [];
    return requests.filter((r) => r.customerUid === user.uid);
  }, [requests, user]);

  const myOpenCustomerRequests = useMemo(() => {
    return myCustomerRequests.filter((r) => r.status === 'open');
  }, [myCustomerRequests]);

  const savedWorkersList = useMemo(() => {
    return workers.filter((w) => savedWorkerIds.includes(w.id));
  }, [workers, savedWorkerIds]);

  const handleSignIn = async () => {
    setAuthLoading(true);
    try {
      await signInWithGoogle();
      showToast(lang === 'hi' ? 'साइन इन सफल रहा' : 'Signed in successfully');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Sign-in cancelled');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSignOut = async () => {
    await logOut();
    setAccountOpen(false);
    setActiveTab('directory');
    showToast(lang === 'hi' ? 'साइन आउट हो गया' : 'Signed out');
  };

  const handleToggleLang = async () => {
    const nextLang: Lang = lang === 'en' ? 'hi' : 'en';
    setLang(nextLang);
    if (user) {
      try {
        await updateCurrentUserProfile(
          user.uid,
          {
            name: user.name,
            phone: user.phone,
            area: user.area,
            role: user.role === 'worker' ? 'worker' : 'customer',
            preferredLang: nextLang,
            photoUrl: user.photoUrl,
          },
          user.role,
        );
        setUser({ ...user, preferredLang: nextLang });
      } catch {
        // UI language already updated
      }
    }
  };

  const handleToggleBookmark = async (worker: WorkerProfile) => {
    if (!user) {
      showToast(lang === 'hi' ? 'प्रोफ़ाइल सहेजने के लिए साइन इन करें' : 'Sign in to save profiles');
      await handleSignIn();
      return;
    }
    if (worker.isBaselineOnly) {
      showToast('Showcase profile is read-only until synced by Admin.');
      return;
    }
    const currentlySaved = savedWorkerIds.includes(worker.id);
    const nextSaved = await toggleSavedWorker(user.uid, worker.id, currentlySaved);
    setSavedWorkerIds((prev) =>
      nextSaved ? [...new Set([...prev, worker.id])] : prev.filter((id) => id !== worker.id),
    );
    showToast(nextSaved ? 'Profile saved' : 'Removed from saved');
  };

  const handleCreateRequest = async (payload: {
    title: string;
    trade: Trade;
    area: string;
    urgency: UrgencyOption;
    details: string;
    photoUrls?: string[];
  }) => {
    if (!user) {
      await handleSignIn();
      return;
    }
    await createServiceRequest(user.uid, user.name, payload);
    await loadPublicData(user.role === 'admin');
    showToast('Work request posted as Open');
  };

  const handleOpenRespondRequest = (req: ServiceRequest) => {
    if (!user) {
      void handleSignIn();
      return;
    }
    if (req.status !== 'open') {
      showToast('Only Open requests can receive responses from Service Professionals.');
      return;
    }
    if (!myWorkerProfile) {
      setActiveTab('worker');
      showToast('Set up your Service Professional profile first to respond.');
      return;
    }
    if (workerSentResponses.some((r) => r.requestId === req.id)) {
      setActiveTab('worker');
      showToast('You already have a 1-to-1 conversation thread on this Open request.');
      return;
    }
    setRespondingRequest(req);
  };

  const handleRespondRequest = async (request: ServiceRequest, message: string) => {
    if (!user) {
      await handleSignIn();
      return;
    }
    if (request.status !== 'open') {
      showToast('Only Open requests can receive responses from Service Professionals.');
      return;
    }
    if (!myWorkerProfile) {
      setActiveTab('worker');
      showToast('Create your Service Professional profile in the hub before responding.');
      return;
    }
    if (workerSentResponses.some((r) => r.requestId === request.id)) {
      showToast('You already responded to this request. Continue in your 1-to-1 conversation.');
      return;
    }
    if (request.isBaselineOnly) {
      showToast('This is a showcase example request. Respond to live customer requests.');
      return;
    }
    await respondToServiceRequest(request, myWorkerProfile, message);
    await Promise.all([loadPublicData(user.role === 'admin'), loadUserScopedData(user)]);
    showToast('1-to-1 response sent to customer');
  };

  const handleTagWorker = async (request: ServiceRequest, worker: WorkerProfile) => {
    if (!user) {
      await handleSignIn();
      return;
    }
    const res = await toggleTagWorkerOnRequest(request, worker);
    await loadPublicData(user.role === 'admin');
    showToast(
      res.tagged
        ? `Tagged ${worker.name} to notify them (request stays Open)`
        : `Removed tag for ${worker.name}`,
    );
  };

  const handleAssignWorker = async (
    request: ServiceRequest,
    worker: WorkerProfile,
    matchingPendingResponse?: RequestResponse,
  ) => {
    if (!user) {
      await handleSignIn();
      return;
    }
    const pendingResp =
      matchingPendingResponse ||
      customerResponses.find(
        (r) => r.requestId === request.id && r.workerId === worker.id && r.status === 'pending',
      );
    await assignWorkerToRequest(request, worker, pendingResp);
    await Promise.all([loadPublicData(user.role === 'admin'), loadUserScopedData(user)]);
    showToast(`Assigned ${worker.name} to request`);
  };

  const handleReplyToReview = async (reviewId: string, reply: string) => {
    if (!user) {
      await handleSignIn();
      return;
    }
    await replyToWorkerReview(reviewId, reply, user.uid);
    await loadPublicData(user.role === 'admin');
    showToast('Response to review posted');
  };

  return (
    <div className="min-h-screen bg-[#f7f6f2] text-[#172b26]">
      <TopBar
        lang={lang}
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        user={user}
        authLoading={authLoading || !authReady}
        onSignIn={handleSignIn}
        onOpenAccount={() => setAccountOpen(true)}
        onOpenInfoModal={setInfoModal}
      />

      <main>
        {(activeTab === 'directory' || activeTab === 'requests') && (
          <MarketplaceView
            lang={lang}
            onToggleLang={handleToggleLang}
            workers={workers}
            photos={photos}
            reviews={reviews}
            requests={requests}
            savedWorkerIds={savedWorkerIds}
            loading={loadingPublic}
            showRequestsPrimary={activeTab === 'requests'}
            detectingLocation={detectingLocation}
            locationPermission={locationPermission}
            detectedLocation={detectedLocation}
            locationError={locationError}
            onDetectLocation={detectLocation}
            onOpenWorker={setSelectedWorker}
            onToggleBookmark={handleToggleBookmark}
            onOpenPostRequirement={() => {
              if (!user) {
                void handleSignIn();
                return;
              }
              setPostReqOpen(true);
            }}
            onOpenWorkerHub={() => setActiveTab('worker')}
            onOpenRespondRequest={handleOpenRespondRequest}
            onOpenRequestsTab={() => setActiveTab('requests')}
            onOpenInfoModal={setInfoModal}
          />
        )}

        {activeTab === 'customer' && (
          <CustomerHubView
            lang={lang}
            user={user}
            myRequests={myCustomerRequests}
            responses={customerResponses}
            inquiries={customerInquiries}
            savedWorkers={savedWorkersList}
            allWorkers={workers}
            reviews={reviews}
            onSignIn={handleSignIn}
            onOpenPostRequirement={() => setPostReqOpen(true)}
            onAssignResponse={async (resp) => {
              await assignResponseToRequest(resp);
              if (user) {
                await Promise.all([loadPublicData(user.role === 'admin'), loadUserScopedData(user)]);
              }
              showToast(`Assigned ${resp.workerName}`);
            }}
            onTagWorker={handleTagWorker}
            onAssignWorker={handleAssignWorker}
            onCancelRequest={async (requestId) => {
              await cancelServiceRequest(requestId);
              if (user) {
                await Promise.all([loadPublicData(user.role === 'admin'), loadUserScopedData(user)]);
              }
              showToast('Request marked Cancelled');
            }}
            onReopenRequest={async (requestId) => {
              await reopenServiceRequest(requestId);
              if (user) {
                await Promise.all([loadPublicData(user.role === 'admin'), loadUserScopedData(user)]);
              }
              showToast('Request re-opened');
            }}
            onCompleteRequest={async (requestId) => {
              await completeServiceRequest(requestId);
              if (user) {
                await Promise.all([loadPublicData(user.role === 'admin'), loadUserScopedData(user)]);
              }
              showToast('Marked request Complete');
            }}
            onSubmitReview={async (workerId, rating, comment, requestContext) => {
              if (!user) return;
              await submitWorkerReview(workerId, user.uid, user.name, rating, comment, requestContext);
              await loadPublicData(user.role === 'admin');
              showToast('Review published');
            }}
            onOpenWorker={setSelectedWorker}
            onToggleBookmark={handleToggleBookmark}
          />
        )}

        {activeTab === 'worker' && (
          <WorkerHubView
            lang={lang}
            user={user}
            myWorkerProfile={myWorkerProfile}
            myPhotos={myWorkerPhotos}
            allRequests={requests}
            reviews={reviews}
            sentResponses={workerSentResponses}
            incomingInquiries={workerInquiries}
            detectingLocation={detectingLocation}
            onDetectLocation={detectLocation}
            onSignIn={handleSignIn}
            onSaveWorkerProfile={async (payload) => {
              if (!user) return;
              await upsertMyWorkerProfile(user.uid, payload, user.role === 'admin');
              if (typeof payload.photoUrl === 'string') {
                setUser((prev) => (prev ? { ...prev, photoUrl: payload.photoUrl } : prev));
              }
              await loadPublicData(user.role === 'admin');
              showToast('Service Professional profile saved');
            }}
            onCompleteAssignedRequest={async (requestId) => {
              await completeServiceRequest(requestId);
              if (user) {
                await Promise.all([loadPublicData(user.role === 'admin'), loadUserScopedData(user)]);
              }
              showToast('Marked request Complete');
            }}
            onReplyToReview={handleReplyToReview}
            onUploadPhoto={async (file, caption, alt) => {
              if (!user || !myWorkerProfile) return;
              await uploadAndSaveWorkerPhoto(myWorkerProfile.id, user.uid, file, caption, alt);
              await loadPublicData(user.role === 'admin');
              showToast('Work photo uploaded');
            }}
            onDeletePhoto={async (photoId) => {
              if (!user) return;
              await deleteWorkerPhotoRecord(photoId);
              await loadPublicData(user.role === 'admin');
              showToast('Photo removed');
            }}
            onOpenRespondRequest={handleOpenRespondRequest}
            onUpdateInquiryStatus={async (inquiryId, status) => {
              if (!user) return;
              await updateInquiryStatus(inquiryId, status);
              await loadUserScopedData(user);
              showToast('Inquiry status updated');
            }}
          />
        )}

        {activeTab === 'admin' && (
          <AdminConsoleView
            lang={lang}
            user={user}
            workers={workers}
            requests={requests}
            reviews={reviews}
            adminUsers={adminUsers}
            auditLogs={auditLogs}
            onSeedBaseline={async () => {
              if (!user) return;
              const count = await adminSeedBaselineCatalog(user);
              await Promise.all([loadPublicData(true), loadUserScopedData(user)]);
              showToast(`Synced ${count} Gurugram baseline profiles to Firestore`);
            }}
            onSeedTestCohort={async () => {
              if (!user) return;
              const res = await adminSeedTestCohort(user);
              await Promise.all([loadPublicData(true), loadUserScopedData(user)]);
              showToast(
                res.usersCreated + res.workersCreated + res.requestsCreated > 0
                  ? `Created ${res.usersCreated} test accounts, ${res.workersCreated} Service Professionals, and ${res.requestsCreated} test requests`
                  : 'Test Customers & Service Professionals are already in Firestore',
              );
            }}
            onSetWorkerVerification={async (worker, status: VerificationStatus) => {
              if (!user) return;
              await adminSetWorkerVerification(user, worker, status);
              await Promise.all([loadPublicData(true), loadUserScopedData(user)]);
              showToast(`${worker.name} updated to ${status}`);
            }}
            onModerateRequest={async (req, status: RequestStatus) => {
              if (!user) return;
              await adminModerateRequest(user, req, status);
              await Promise.all([loadPublicData(true), loadUserScopedData(user)]);
              showToast(`Request updated to ${status}`);
            }}
            onToggleReviewVisibility={async (rev, isHidden) => {
              if (!user) return;
              await adminToggleReviewVisibility(user, rev, isHidden);
              await Promise.all([loadPublicData(true), loadUserScopedData(user)]);
              showToast(isHidden ? 'Review hidden' : 'Review restored');
            }}
          />
        )}
      </main>

      <WorkerProfileModal
        lang={lang}
        worker={selectedWorker}
        photos={selectedWorker ? photos.filter((p) => p.workerId === selectedWorker.id) : []}
        reviews={selectedWorker ? reviews.filter((r) => r.workerId === selectedWorker.id) : []}
        user={user}
        isSaved={selectedWorker ? savedWorkerIds.includes(selectedWorker.id) : false}
        myOpenRequests={myOpenCustomerRequests}
        onClose={() => setSelectedWorker(null)}
        onToggleBookmark={handleToggleBookmark}
        onRequireSignIn={handleSignIn}
        onTagToRequest={handleTagWorker}
        onAssignToRequest={async (req, worker) => {
          await handleAssignWorker(req, worker);
        }}
        onReplyToReview={handleReplyToReview}
        onSubmitInquiry={async (worker, details) => {
          if (!user) return;
          await sendDirectInquiry(user.uid, user.name, worker, details);
          await loadUserScopedData(user);
          showToast(`Work inquiry sent to ${worker.name}`);
        }}
        onSubmitReview={async (worker, rating, comment) => {
          if (!user) return;
          await submitWorkerReview(worker.id, user.uid, user.name, rating, comment);
          await loadPublicData(user.role === 'admin');
          showToast('Review published');
        }}
      />

      <PostRequirementModal
        lang={lang}
        open={postReqOpen}
        defaultArea={detectedLocation?.area || user?.area || 'Sector 56'}
        detectingLocation={detectingLocation}
        onDetectLocation={detectLocation}
        onClose={() => setPostReqOpen(false)}
        onSubmit={handleCreateRequest}
      />

      <RespondRequestModal
        request={respondingRequest}
        onClose={() => setRespondingRequest(null)}
        onSubmit={handleRespondRequest}
      />

      <AccountModal
        lang={lang}
        open={accountOpen}
        user={user}
        onClose={() => setAccountOpen(false)}
        onSaveAccount={async (payload) => {
          if (!user) return;
          const nextPhotoUrl = typeof payload.photoUrl === 'string' ? payload.photoUrl : user.photoUrl;
          await updateCurrentUserProfile(
            user.uid,
            {
              ...payload,
              photoUrl: nextPhotoUrl,
            },
            user.role,
          );
          setUser({
            ...user,
            name: payload.name,
            phone: payload.phone,
            area: payload.area,
            role: user.role === 'admin' ? 'admin' : payload.role,
            preferredLang: payload.preferredLang,
            photoUrl: nextPhotoUrl,
          });
          setLang(payload.preferredLang);
          await loadPublicData(user.role === 'admin');
          showToast('Account preferences saved');
        }}
        onSignOut={handleSignOut}
      />

      <InfoMenuModals
        lang={lang}
        activeModal={infoModal}
        onClose={() => setInfoModal(null)}
        onNavigateRequests={() => setActiveTab('requests')}
      />

      {toastMsg && (
        <div
          role="status"
          className="fixed bottom-5 left-1/2 -translate-x-1/2 z-50 bg-[#183c31] text-white text-xs font-semibold px-4 py-3 rounded-xl shadow-lg"
        >
          {toastMsg}
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <KaamSaathiApp />
    </ErrorBoundary>
  );
}
