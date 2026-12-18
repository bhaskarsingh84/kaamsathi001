import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { BASELINE_PHOTOS, BASELINE_REQUESTS, BASELINE_WORKERS } from '../data/baselineCatalog.ts';
import {
  TEST_COHORT_PHOTOS,
  TEST_COHORT_REQUESTS,
  TEST_COHORT_USERS,
  TEST_COHORT_WORKERS,
} from '../data/testCohort.ts';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  isSafePhotoUrl,
  type AuditLog,
  type DirectInquiry,
  type Lang,
  type RequestMessage,
  type RequestResponse,
  type RequestStatus,
  type ServiceRequest,
  type Trade,
  type UrgencyOption,
  type UserProfile,
  type UserRole,
  type VerificationStatus,
  type WorkerPhoto,
  type WorkerProfile,
  type WorkerReview,
} from '../shared/contracts.ts';
import { authFetch, db, handleFirestoreError, OperationType } from './firebase.ts';

function toIso(val: unknown): string | undefined {
  if (val instanceof Timestamp) {
    return val.toDate().toISOString();
  }
  if (typeof val === 'string') return val;
  return undefined;
}

function makeDocId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}-${Date.now()}-${rand}`;
}

export async function syncAuthenticatedUser(firebaseUser: User): Promise<UserProfile> {
  const userPath = `users/${firebaseUser.uid}`;
  const isBootstrappedAdmin =
    firebaseUser.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL && firebaseUser.emailVerified;

  let isInAdminsCollection = false;
  try {
    const adminSnap = await getDoc(doc(db, 'admins', firebaseUser.uid));
    isInAdminsCollection = adminSnap.exists();
  } catch {
    // Non-admins may not read missing docs if disallowed; admins/{uid} allows owner get
  }

  const targetAdmin = isBootstrappedAdmin || isInAdminsCollection;
  const userRef = doc(db, 'users', firebaseUser.uid);

  try {
    const safeAuthPhoto =
      firebaseUser.photoURL && isSafePhotoUrl(firebaseUser.photoURL)
        ? firebaseUser.photoURL.slice(0, 500)
        : '';

    const snap = await getDoc(userRef);
    if (!snap.exists()) {
      const role: UserRole = targetAdmin ? 'admin' : 'customer';
      const newUser = {
        uid: firebaseUser.uid,
        email: firebaseUser.email || `${firebaseUser.uid}@kaamsaathi.local`,
        name: (firebaseUser.displayName || 'KaamSaathi Member').slice(0, 80),
        phone: (firebaseUser.phoneNumber || '').slice(0, 20),
        area: 'Gurugram',
        role,
        preferredLang: 'en' as Lang,
        photoUrl: safeAuthPhoto,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      await setDoc(userRef, newUser);
      if (targetAdmin) {
        await setDoc(doc(db, 'admins', firebaseUser.uid), {
          uid: firebaseUser.uid,
          email: newUser.email,
          grantedAt: serverTimestamp(),
        });
      }
      return {
        ...newUser,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
    }

    const data = snap.data();
    const effectivePhoto =
      typeof data.photoUrl === 'string' && data.photoUrl.length > 0 ? data.photoUrl : safeAuthPhoto;
    if (targetAdmin && data.role !== 'admin') {
      await updateDoc(userRef, {
        role: 'admin',
        updatedAt: serverTimestamp(),
      });
      await setDoc(doc(db, 'admins', firebaseUser.uid), {
        uid: firebaseUser.uid,
        email: data.email,
        grantedAt: serverTimestamp(),
      });
    } else if (!data.photoUrl && safeAuthPhoto) {
      await updateDoc(userRef, {
        photoUrl: safeAuthPhoto,
        updatedAt: serverTimestamp(),
      });
    }
    return {
      uid: data.uid,
      email: data.email,
      name: data.name,
      phone: data.phone || '',
      area: data.area || 'Gurugram',
      role: targetAdmin ? 'admin' : (data.role as UserRole),
      preferredLang: (data.preferredLang as Lang) || 'en',
      photoUrl: effectivePhoto,
      createdAt: toIso(data.createdAt),
      updatedAt: toIso(data.updatedAt),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, userPath);
  }
}

export async function uploadProfilePhotoFile(file: File): Promise<string> {
  const formData = new FormData();
  formData.append('photo', file);

  const response = await authFetch('/api/uploads/work-photo', {
    method: 'POST',
    body: formData,
  });

  if (!response.ok) {
    const errBody = (await response.json().catch(() => ({}))) as { error?: string };
    throw new Error(errBody.error || 'Profile picture upload failed.');
  }

  const uploaded = (await response.json()) as { url: string };
  return uploaded.url;
}

export async function updateCurrentUserProfile(
  uid: string,
  payload: {
    name: string;
    phone: string;
    area: string;
    role: 'customer' | 'worker' | 'admin';
    preferredLang: Lang;
    photoUrl?: string;
  },
  currentRole: UserRole,
): Promise<void> {
  const path = `users/${uid}`;
  try {
    const nextRole = currentRole === 'admin' ? 'admin' : payload.role === 'worker' ? 'worker' : 'customer';
    const updateBody: Record<string, unknown> = {
      name: payload.name,
      phone: payload.phone,
      area: payload.area,
      role: nextRole,
      preferredLang: payload.preferredLang,
      updatedAt: serverTimestamp(),
    };
    if (typeof payload.photoUrl === 'string') {
      updateBody.photoUrl = payload.photoUrl;
    }
    await updateDoc(doc(db, 'users', uid), updateBody);

    // Keep linked Service Professional profile picture synced if one exists
    if (typeof payload.photoUrl === 'string') {
      const workerRef = doc(db, 'workers', uid);
      const workerSnap = await getDoc(workerRef);
      if (workerSnap.exists()) {
        await updateDoc(workerRef, {
          photoUrl: payload.photoUrl,
          updatedAt: serverTimestamp(),
        });
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fetchPublicWorkers(): Promise<WorkerProfile[]> {
  try {
    const q = query(collection(db, 'workers'), orderBy('createdAt', 'desc'), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        ownerUid: data.ownerUid,
        name: data.name,
        trade: data.trade as Trade,
        area: data.area,
        yearsExperience: data.yearsExperience,
        bio: data.bio,
        experienceSummary: data.experienceSummary || '',
        skills: Array.isArray(data.skills) ? data.skills : [],
        emoji: data.emoji || '🧰',
        isAvailableToday: Boolean(data.isAvailableToday),
        verificationStatus: data.verificationStatus as VerificationStatus,
        baselineRating: Number(data.baselineRating || 0),
        baselineReviews: Number(data.baselineReviews || 0),
        sample: Boolean(data.sample),
        photoUrl: typeof data.photoUrl === 'string' ? data.photoUrl : '',
        isBaselineOnly: false,
        createdAt: toIso(data.createdAt),
        updatedAt: toIso(data.updatedAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'workers');
  }
}

export async function fetchAllWorkerPhotos(): Promise<WorkerPhoto[]> {
  try {
    const q = query(collection(db, 'workerPhotos'), orderBy('createdAt', 'desc'), limit(200));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        workerId: data.workerId,
        ownerUid: data.ownerUid,
        imageUrl: data.imageUrl,
        caption: data.caption,
        alt: data.alt,
        createdAt: toIso(data.createdAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'workerPhotos');
  }
}

export async function fetchVisibleReviews(isAdminUser: boolean): Promise<WorkerReview[]> {
  try {
    const q = isAdminUser
      ? query(collection(db, 'reviews'), orderBy('createdAt', 'desc'), limit(200))
      : query(collection(db, 'reviews'), where('isHidden', '==', false), limit(200));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        workerId: data.workerId,
        customerUid: data.customerUid,
        customerName: data.customerName,
        rating: Number(data.rating),
        comment: data.comment,
        requestId: typeof data.requestId === 'string' ? data.requestId : undefined,
        requestTitle: typeof data.requestTitle === 'string' ? data.requestTitle : undefined,
        workerReply: typeof data.workerReply === 'string' ? data.workerReply : undefined,
        workerReplyByUid: typeof data.workerReplyByUid === 'string' ? data.workerReplyByUid : undefined,
        workerReplyAt: toIso(data.workerReplyAt),
        isHidden: Boolean(data.isHidden),
        createdAt: toIso(data.createdAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'reviews');
  }
}

export async function fetchServiceRequests(): Promise<ServiceRequest[]> {
  try {
    const q = query(collection(db, 'serviceRequests'), orderBy('createdAt', 'desc'), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        customerUid: data.customerUid,
        customerName: data.customerName,
        title: data.title,
        trade: data.trade as Trade,
        area: data.area,
        urgency: data.urgency as UrgencyOption,
        details: data.details,
        status: data.status as RequestStatus,
        assignedWorkerId: data.assignedWorkerId || '',
        assignedWorkerName: data.assignedWorkerName || '',
        taggedWorkerIds: Array.isArray(data.taggedWorkerIds) ? (data.taggedWorkerIds as string[]) : [],
        taggedWorkerNames: Array.isArray(data.taggedWorkerNames) ? (data.taggedWorkerNames as string[]) : [],
        photoUrls: Array.isArray(data.photoUrls) ? (data.photoUrls as string[]) : [],
        responseCount: Number(data.responseCount || 0),
        sample: Boolean(data.sample),
        isBaselineOnly: false,
        createdAt: toIso(data.createdAt),
        updatedAt: toIso(data.updatedAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'serviceRequests');
  }
}

export async function upsertMyWorkerProfile(
  uid: string,
  payload: {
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
  },
  isAdminUser: boolean,
): Promise<string> {
  const workerId = uid;
  const workerRef = doc(db, 'workers', workerId);
  try {
    const existing = await getDoc(workerRef);
    const photoField = typeof payload.photoUrl === 'string' ? { photoUrl: payload.photoUrl } : {};
    if (!existing.exists()) {
      await setDoc(workerRef, {
        ownerUid: uid,
        name: payload.name,
        trade: payload.trade,
        area: payload.area,
        yearsExperience: payload.yearsExperience,
        bio: payload.bio,
        experienceSummary: payload.experienceSummary,
        skills: payload.skills,
        emoji: payload.emoji,
        isAvailableToday: payload.isAvailableToday,
        verificationStatus: isAdminUser ? 'verified' : 'pending',
        baselineRating: 0,
        baselineReviews: 0,
        sample: false,
        photoUrl: payload.photoUrl || '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(workerRef, {
        name: payload.name,
        trade: payload.trade,
        area: payload.area,
        yearsExperience: payload.yearsExperience,
        bio: payload.bio,
        experienceSummary: payload.experienceSummary,
        skills: payload.skills,
        emoji: payload.emoji,
        isAvailableToday: payload.isAvailableToday,
        ...photoField,
        updatedAt: serverTimestamp(),
      });
    }
    if (typeof payload.photoUrl === 'string') {
      await updateDoc(doc(db, 'users', uid), {
        photoUrl: payload.photoUrl,
        updatedAt: serverTimestamp(),
      }).catch(() => {
        // Ignore if user profile doc sync not needed
      });
    }
    return workerId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `workers/${workerId}`);
  }
}

export async function uploadAndSaveWorkerPhoto(
  workerId: string,
  ownerUid: string,
  file: File,
  caption: string,
  alt: string,
): Promise<WorkerPhoto> {
  const formData = new FormData();
  formData.append('photo', file);

  const response = await authFetch('/api/uploads/work-photo', {
    method: 'POST',
    body: formData,
  });

  if (!response.ok) {
    const errBody = (await response.json().catch(() => ({}))) as { error?: string };
    throw new Error(errBody.error || 'Photo upload failed.');
  }

  const uploaded = (await response.json()) as { url: string };
  const photoId = makeDocId('photo');

  try {
    await setDoc(doc(db, 'workerPhotos', photoId), {
      workerId,
      ownerUid,
      imageUrl: uploaded.url,
      caption,
      alt,
      createdAt: serverTimestamp(),
    });
    return {
      id: photoId,
      workerId,
      ownerUid,
      imageUrl: uploaded.url,
      caption,
      alt,
      createdAt: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `workerPhotos/${photoId}`);
  }
}

export async function deleteWorkerPhotoRecord(photoId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'workerPhotos', photoId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `workerPhotos/${photoId}`);
  }
}

export async function createServiceRequest(
  customerUid: string,
  customerName: string,
  input: {
    title: string;
    trade: Trade;
    area: string;
    urgency: UrgencyOption;
    details: string;
    photoUrls?: string[];
  },
): Promise<string> {
  const requestId = makeDocId('req');
  const safePhotos = (input.photoUrls || []).filter((url) => isSafePhotoUrl(url)).slice(0, 4);
  try {
    await setDoc(doc(db, 'serviceRequests', requestId), {
      customerUid,
      customerName,
      title: input.title,
      trade: input.trade,
      area: input.area,
      urgency: input.urgency,
      details: input.details,
      status: 'open',
      assignedWorkerId: '',
      assignedWorkerName: '',
      taggedWorkerIds: [],
      taggedWorkerNames: [],
      ...(safePhotos.length > 0 ? { photoUrls: safePhotos } : {}),
      responseCount: 0,
      sample: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return requestId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `serviceRequests/${requestId}`);
  }
}

export async function respondToServiceRequest(
  request: ServiceRequest,
  worker: WorkerProfile,
  message: string,
): Promise<string> {
  if (request.status !== 'open') {
    throw new Error('Only Open requests can receive responses from Service Professionals.');
  }
  const responseId = `${request.id}_${worker.ownerUid}`;
  try {
    const existing = await getDoc(doc(db, 'requestResponses', responseId));
    if (existing.exists()) {
      throw new Error('You already have a 1-to-1 thread on this request. Use it to send messages.');
    }
    const batch = writeBatch(db);
    batch.set(doc(db, 'requestResponses', responseId), {
      requestId: request.id,
      requestCustomerUid: request.customerUid,
      workerId: worker.id,
      workerUid: worker.ownerUid,
      workerName: worker.name,
      workerTrade: worker.trade,
      message,
      status: 'pending',
      createdAt: serverTimestamp(),
    });
    batch.update(doc(db, 'serviceRequests', request.id), {
      responseCount: request.responseCount + 1,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    return responseId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `requestResponses/${responseId}`);
  }
}

export async function fetchCustomerResponses(customerUid: string): Promise<RequestResponse[]> {
  try {
    const q = query(
      collection(db, 'requestResponses'),
      where('requestCustomerUid', '==', customerUid),
      limit(100),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        requestId: data.requestId,
        requestCustomerUid: data.requestCustomerUid,
        workerId: data.workerId,
        workerUid: data.workerUid,
        workerName: data.workerName,
        workerTrade: data.workerTrade as Trade,
        message: data.message,
        status: data.status,
        createdAt: toIso(data.createdAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'requestResponses');
  }
}

export async function fetchWorkerSentResponses(workerUid: string): Promise<RequestResponse[]> {
  try {
    const q = query(collection(db, 'requestResponses'), where('workerUid', '==', workerUid), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        requestId: data.requestId,
        requestCustomerUid: data.requestCustomerUid,
        workerId: data.workerId,
        workerUid: data.workerUid,
        workerName: data.workerName,
        workerTrade: data.workerTrade as Trade,
        message: data.message,
        status: data.status,
        createdAt: toIso(data.createdAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'requestResponses');
  }
}

export async function assignResponseToRequest(response: RequestResponse): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'requestResponses', response.id), {
      status: 'accepted',
    });
    batch.update(doc(db, 'serviceRequests', response.requestId), {
      status: 'assigned',
      assignedWorkerId: response.workerId,
      assignedWorkerName: response.workerName,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `serviceRequests/${response.requestId}`);
  }
}

export async function toggleTagWorkerOnRequest(
  request: ServiceRequest,
  worker: WorkerProfile,
): Promise<{ tagged: boolean; taggedWorkerIds: string[]; taggedWorkerNames: string[] }> {
  if (request.status !== 'open') {
    throw new Error('Only Open requests can tag Service Professionals.');
  }
  if (worker.isBaselineOnly) {
    throw new Error('This showcase profile must be synced to Firestore by an Admin before tagging.');
  }
  const currentIds = request.taggedWorkerIds || [];
  const currentNames = request.taggedWorkerNames || [];
  const existingIdx = currentIds.indexOf(worker.id);

  let nextIds: string[];
  let nextNames: string[];
  let tagged: boolean;

  if (existingIdx >= 0) {
    nextIds = currentIds.filter((_, idx) => idx !== existingIdx);
    nextNames = currentNames.filter((_, idx) => idx !== existingIdx);
    tagged = false;
  } else {
    if (currentIds.length >= 10) {
      throw new Error('You can tag up to 10 Service Professionals on a single Open request.');
    }
    nextIds = [...currentIds, worker.id];
    nextNames = [...currentNames, worker.name.slice(0, 80)];
    tagged = true;
  }

  try {
    await updateDoc(doc(db, 'serviceRequests', request.id), {
      taggedWorkerIds: nextIds,
      taggedWorkerNames: nextNames,
      updatedAt: serverTimestamp(),
    });
    return { tagged, taggedWorkerIds: nextIds, taggedWorkerNames: nextNames };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `serviceRequests/${request.id}`);
  }
}

export async function assignWorkerToRequest(
  request: ServiceRequest,
  worker: WorkerProfile,
  matchingPendingResponse?: RequestResponse,
): Promise<void> {
  if (request.status !== 'open') {
    throw new Error('Only Open requests can be assigned.');
  }
  if (worker.isBaselineOnly) {
    throw new Error('This showcase profile must be synced to Firestore by an Admin before assignment.');
  }
  try {
    const batch = writeBatch(db);
    if (matchingPendingResponse && matchingPendingResponse.status === 'pending') {
      batch.update(doc(db, 'requestResponses', matchingPendingResponse.id), {
        status: 'accepted',
      });
    }
    batch.update(doc(db, 'serviceRequests', request.id), {
      status: 'assigned',
      assignedWorkerId: worker.id,
      assignedWorkerName: worker.name,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `serviceRequests/${request.id}`);
  }
}

export const tagAndAssignWorkerToRequest = assignWorkerToRequest;

export async function completeServiceRequest(requestId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'serviceRequests', requestId), {
      status: 'complete',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `serviceRequests/${requestId}`);
  }
}

export async function cancelServiceRequest(requestId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'serviceRequests', requestId), {
      status: 'cancelled',
      assignedWorkerId: '',
      assignedWorkerName: '',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `serviceRequests/${requestId}`);
  }
}

export async function reopenServiceRequest(requestId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'serviceRequests', requestId), {
      status: 'open',
      assignedWorkerId: '',
      assignedWorkerName: '',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `serviceRequests/${requestId}`);
  }
}

export function subscribeRequestMessages(
  responseId: string,
  onMessages: (messages: RequestMessage[]) => void,
  onError?: (err: unknown) => void,
): () => void {
  const q = query(
    collection(db, 'requestResponses', responseId, 'messages'),
    orderBy('createdAt', 'asc'),
    limit(100),
  );
  return onSnapshot(
    q,
    (snap) => {
      const msgs: RequestMessage[] = snap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          responseId: data.responseId,
          requestId: data.requestId,
          senderUid: data.senderUid,
          senderName: data.senderName,
          senderRole: data.senderRole,
          text: data.text,
          createdAt: toIso(data.createdAt),
        };
      });
      onMessages(msgs);
    },
    (err) => {
      if (onError) onError(err);
    },
  );
}

export async function sendRequestMessage(
  responseId: string,
  requestId: string,
  senderUid: string,
  senderName: string,
  senderRole: 'customer' | 'worker',
  text: string,
): Promise<void> {
  const msgId = makeDocId('msg');
  try {
    await setDoc(doc(db, 'requestResponses', responseId, 'messages', msgId), {
      responseId,
      requestId,
      senderUid,
      senderName: senderName.slice(0, 80),
      senderRole,
      text: text.trim().slice(0, 1000),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `requestResponses/${responseId}/messages/${msgId}`);
  }
}

export async function sendDirectInquiry(
  customerUid: string,
  customerName: string,
  worker: WorkerProfile,
  details: string,
): Promise<void> {
  const inquiryId = makeDocId('inq');
  try {
    await setDoc(doc(db, 'directInquiries', inquiryId), {
      customerUid,
      customerName,
      workerId: worker.id,
      workerUid: worker.ownerUid,
      workerName: worker.name,
      details,
      status: 'new',
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `directInquiries/${inquiryId}`);
  }
}

export async function fetchCustomerInquiries(customerUid: string): Promise<DirectInquiry[]> {
  try {
    const q = query(collection(db, 'directInquiries'), where('customerUid', '==', customerUid), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        customerUid: data.customerUid,
        customerName: data.customerName,
        workerId: data.workerId,
        workerUid: data.workerUid,
        workerName: data.workerName,
        details: data.details,
        status: data.status,
        createdAt: toIso(data.createdAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'directInquiries');
  }
}

export async function fetchWorkerInquiries(workerUid: string): Promise<DirectInquiry[]> {
  try {
    const q = query(collection(db, 'directInquiries'), where('workerUid', '==', workerUid), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        customerUid: data.customerUid,
        customerName: data.customerName,
        workerId: data.workerId,
        workerUid: data.workerUid,
        workerName: data.workerName,
        details: data.details,
        status: data.status,
        createdAt: toIso(data.createdAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'directInquiries');
  }
}

export async function updateInquiryStatus(inquiryId: string, status: 'viewed' | 'closed'): Promise<void> {
  try {
    await updateDoc(doc(db, 'directInquiries', inquiryId), { status });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `directInquiries/${inquiryId}`);
  }
}

export async function fetchSavedWorkerIds(userUid: string): Promise<string[]> {
  try {
    const q = query(collection(db, 'savedWorkers'), where('userUid', '==', userUid), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data().workerId as string);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'savedWorkers');
  }
}

export async function toggleSavedWorker(
  userUid: string,
  workerId: string,
  currentlySaved: boolean,
): Promise<boolean> {
  const saveId = `${userUid}_${workerId}`;
  try {
    if (currentlySaved) {
      await deleteDoc(doc(db, 'savedWorkers', saveId));
      return false;
    }
    await setDoc(doc(db, 'savedWorkers', saveId), {
      userUid,
      workerId,
      createdAt: serverTimestamp(),
    });
    return true;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `savedWorkers/${saveId}`);
  }
}

export async function submitWorkerReview(
  workerId: string,
  customerUid: string,
  customerName: string,
  rating: number,
  comment: string,
  requestContext?: { requestId: string; requestTitle: string },
): Promise<void> {
  const reviewId = makeDocId('rev');
  try {
    await setDoc(doc(db, 'reviews', reviewId), {
      workerId,
      customerUid,
      customerName,
      rating,
      comment,
      ...(requestContext
        ? {
            requestId: requestContext.requestId,
            requestTitle: requestContext.requestTitle.slice(0, 120),
          }
        : {}),
      isHidden: false,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `reviews/${reviewId}`);
  }
}

export async function replyToWorkerReview(
  reviewId: string,
  workerReply: string,
  workerReplyByUid: string,
): Promise<void> {
  try {
    await updateDoc(doc(db, 'reviews', reviewId), {
      workerReply: workerReply.trim().slice(0, 800),
      workerReplyByUid,
      workerReplyAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `reviews/${reviewId}`);
  }
}

// --- Administrator Operations ---

export async function writeAdminAuditLog(
  actor: UserProfile,
  action: string,
  targetType: string,
  targetId: string,
  summary: string,
): Promise<void> {
  const logId = makeDocId('audit');
  await setDoc(doc(db, 'auditLogs', logId), {
    actorUid: actor.uid,
    actorEmail: actor.email,
    action,
    targetType,
    targetId,
    summary: summary.slice(0, 300),
    createdAt: serverTimestamp(),
  });
}

export async function fetchAdminUsersAndLogs(): Promise<{
  users: UserProfile[];
  auditLogs: AuditLog[];
}> {
  try {
    const [usersSnap, logsSnap] = await Promise.all([
      getDocs(query(collection(db, 'users'), orderBy('createdAt', 'desc'), limit(100))),
      getDocs(query(collection(db, 'auditLogs'), orderBy('createdAt', 'desc'), limit(50))),
    ]);

    return {
      users: usersSnap.docs.map((d) => {
        const data = d.data();
        return {
          uid: data.uid,
          email: data.email,
          name: data.name,
          phone: data.phone || '',
          area: data.area || 'Gurugram',
          role: data.role as UserRole,
          preferredLang: (data.preferredLang as Lang) || 'en',
          photoUrl: typeof data.photoUrl === 'string' ? data.photoUrl : '',
          createdAt: toIso(data.createdAt),
          updatedAt: toIso(data.updatedAt),
        };
      }),
      auditLogs: logsSnap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          actorUid: data.actorUid,
          actorEmail: data.actorEmail,
          action: data.action,
          targetType: data.targetType,
          targetId: data.targetId,
          summary: data.summary,
          createdAt: toIso(data.createdAt),
        };
      }),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'auditLogs');
  }
}

export async function adminSetWorkerVerification(
  actor: UserProfile,
  worker: WorkerProfile,
  status: VerificationStatus,
): Promise<void> {
  try {
    await updateDoc(doc(db, 'workers', worker.id), {
      verificationStatus: status,
      updatedAt: serverTimestamp(),
    });
    await writeAdminAuditLog(
      actor,
      `worker.${status}`,
      'worker',
      worker.id,
      `Set ${worker.name} (${worker.trade}) status to ${status}`,
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `workers/${worker.id}`);
  }
}

export async function adminModerateRequest(
  actor: UserProfile,
  request: ServiceRequest,
  status: RequestStatus,
): Promise<void> {
  try {
    await updateDoc(doc(db, 'serviceRequests', request.id), {
      status,
      updatedAt: serverTimestamp(),
    });
    await writeAdminAuditLog(
      actor,
      `request.${status}`,
      'serviceRequest',
      request.id,
      `Updated request "${request.title}" to ${status}`,
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `serviceRequests/${request.id}`);
  }
}

export async function adminToggleReviewVisibility(
  actor: UserProfile,
  review: WorkerReview,
  isHidden: boolean,
): Promise<void> {
  try {
    await updateDoc(doc(db, 'reviews', review.id), { isHidden });
    await writeAdminAuditLog(
      actor,
      isHidden ? 'review.hide' : 'review.show',
      'review',
      review.id,
      `${isHidden ? 'Hid' : 'Restored'} review by ${review.customerName}`,
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `reviews/${review.id}`);
  }
}

export async function adminSeedBaselineCatalog(actor: UserProfile): Promise<number> {
  try {
    const batchWorkers = writeBatch(db);
    let workerWrites = 0;

    for (const w of BASELINE_WORKERS) {
      const ref = doc(db, 'workers', w.id);
      const snap = await getDoc(ref);
      if (!snap.exists()) {
        batchWorkers.set(ref, {
          ownerUid: w.ownerUid,
          name: w.name,
          trade: w.trade,
          area: w.area,
          yearsExperience: w.yearsExperience,
          bio: w.bio,
          experienceSummary: w.experienceSummary,
          skills: w.skills,
          emoji: w.emoji,
          isAvailableToday: w.isAvailableToday,
          verificationStatus: w.verificationStatus,
          baselineRating: w.baselineRating,
          baselineReviews: w.baselineReviews,
          sample: true,
          photoUrl: w.photoUrl || '',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        workerWrites++;
      }
    }
    if (workerWrites > 0) {
      await batchWorkers.commit();
    }

    const batchAssets = writeBatch(db);
    let assetWrites = 0;

    for (const p of BASELINE_PHOTOS) {
      const ref = doc(db, 'workerPhotos', p.id);
      const snap = await getDoc(ref);
      if (!snap.exists()) {
        batchAssets.set(ref, {
          workerId: p.workerId,
          ownerUid: p.ownerUid,
          imageUrl: p.imageUrl,
          caption: p.caption,
          alt: p.alt,
          createdAt: serverTimestamp(),
        });
        assetWrites++;
      }
    }

    for (const r of BASELINE_REQUESTS) {
      const ref = doc(db, 'serviceRequests', r.id);
      const snap = await getDoc(ref);
      if (!snap.exists()) {
        batchAssets.set(ref, {
          customerUid: r.customerUid,
          customerName: r.customerName,
          title: r.title,
          trade: r.trade,
          area: r.area,
          urgency: r.urgency,
          details: r.details,
          status: r.status,
          assignedWorkerId: r.assignedWorkerId,
          assignedWorkerName: r.assignedWorkerName,
          taggedWorkerIds: r.taggedWorkerIds || [],
          taggedWorkerNames: r.taggedWorkerNames || [],
          responseCount: r.responseCount,
          sample: true,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        assetWrites++;
      }
    }

    if (assetWrites > 0) {
      await batchAssets.commit();
    }

    await writeAdminAuditLog(
      actor,
      'catalog.seed',
      'workers',
      'baseline-batch',
      `Synced ${workerWrites} new Gurugram baseline worker profiles (${BASELINE_WORKERS.length} total catalog)`,
    );
    return workerWrites;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'workers/baseline-batch');
  }
}

export async function adminSeedTestCohort(actor: UserProfile): Promise<{
  usersCreated: number;
  workersCreated: number;
  requestsCreated: number;
}> {
  try {
    const batchPrimary = writeBatch(db);
    let usersCreated = 0;
    let workersCreated = 0;

    for (const u of TEST_COHORT_USERS) {
      const ref = doc(db, 'users', u.uid);
      const snap = await getDoc(ref);
      if (!snap.exists()) {
        batchPrimary.set(ref, {
          uid: u.uid,
          email: u.email,
          name: u.name,
          phone: u.phone,
          area: u.area,
          role: u.role,
          preferredLang: u.preferredLang,
          photoUrl: u.photoUrl || '',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        usersCreated++;
      }
    }

    for (const w of TEST_COHORT_WORKERS) {
      const ref = doc(db, 'workers', w.id);
      const snap = await getDoc(ref);
      if (!snap.exists()) {
        batchPrimary.set(ref, {
          ownerUid: w.ownerUid,
          name: w.name,
          trade: w.trade,
          area: w.area,
          yearsExperience: w.yearsExperience,
          bio: w.bio,
          experienceSummary: w.experienceSummary,
          skills: w.skills,
          emoji: w.emoji,
          isAvailableToday: w.isAvailableToday,
          verificationStatus: w.verificationStatus,
          baselineRating: w.baselineRating,
          baselineReviews: w.baselineReviews,
          sample: true,
          photoUrl: w.photoUrl || '',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        workersCreated++;
      }
    }

    if (usersCreated > 0 || workersCreated > 0) {
      await batchPrimary.commit();
    }

    const batchSecondary = writeBatch(db);
    let secondaryWrites = 0;
    let requestsCreated = 0;

    for (const p of TEST_COHORT_PHOTOS) {
      const ref = doc(db, 'workerPhotos', p.id);
      const snap = await getDoc(ref);
      if (!snap.exists()) {
        batchSecondary.set(ref, {
          workerId: p.workerId,
          ownerUid: p.ownerUid,
          imageUrl: p.imageUrl,
          caption: p.caption,
          alt: p.alt,
          createdAt: serverTimestamp(),
        });
        secondaryWrites++;
      }
    }

    for (const r of TEST_COHORT_REQUESTS) {
      const ref = doc(db, 'serviceRequests', r.id);
      const snap = await getDoc(ref);
      if (!snap.exists()) {
        batchSecondary.set(ref, {
          customerUid: r.customerUid,
          customerName: r.customerName,
          title: r.title,
          trade: r.trade,
          area: r.area,
          urgency: r.urgency,
          details: r.details,
          status: r.status,
          assignedWorkerId: r.assignedWorkerId,
          assignedWorkerName: r.assignedWorkerName,
          taggedWorkerIds: r.taggedWorkerIds || [],
          taggedWorkerNames: r.taggedWorkerNames || [],
          ...(r.photoUrls && r.photoUrls.length > 0 ? { photoUrls: r.photoUrls } : {}),
          responseCount: r.responseCount,
          sample: true,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        secondaryWrites++;
        requestsCreated++;
      }
    }

    if (secondaryWrites > 0) {
      await batchSecondary.commit();
    }

    await writeAdminAuditLog(
      actor,
      'testCohort.seed',
      'users',
      'test-cohort',
      `Created ${usersCreated} test accounts, ${workersCreated} verified Service Professionals, and ${requestsCreated} test requests`,
    );

    return { usersCreated, workersCreated, requestsCreated };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'users/test-cohort');
  }
}
