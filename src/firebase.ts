import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  OAuthProvider,
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendEmailVerification,
  updateProfile,
  signOut,
} from 'firebase/auth';
import {
  getFirestore,
  doc,
  getDoc,
  getDocFromServer,
  setDoc,
  updateDoc,
  deleteDoc,
  collection,
  query,
  where,
  limit,
  onSnapshot,
  serverTimestamp,
  writeBatch,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';
import type { AbsenceLog, AssessmentItem, Course, ScheduleSlot, UserProfile } from './types';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);

export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export const appleProvider = new OAuthProvider('apple.com');
appleProvider.addScope('email');
appleProvider.addScope('name');

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
testConnection();

export function sanitizeId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
  return cleaned || `id_${Date.now()}`;
}

export function clampStr(val: string, maxLen: number): string {
  return (val ?? '').trim().slice(0, maxLen);
}

export function createSafeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return sanitizeId(`${prefix}_${Date.now()}_${rand}`);
}

function sanitizeAssessments(items: AssessmentItem[]): AssessmentItem[] {
  return items.slice(0, 15).map((item, idx) => ({
    id: sanitizeId(item.id || `crit_${idx}_${Date.now()}`).slice(0, 64),
    name: clampStr(item.name || 'Kriter', 60) || 'Kriter',
    weight: Math.min(100, Math.max(0, Number(item.weight) || 0)),
    score:
      item.score === null || item.score === undefined || Number.isNaN(Number(item.score))
        ? null
        : Math.min(100, Math.max(0, Number(item.score))),
    type: clampStr(item.type || 'Özel', 40) || 'Özel',
  }));
}

export async function fetchUserProfile(uid: string): Promise<UserProfile | null> {
  const safeUid = sanitizeId(uid);
  const docPath = `users/${safeUid}`;
  try {
    const snap = await getDoc(doc(db, 'users', safeUid));
    if (!snap.exists()) return null;
    return snap.data() as UserProfile;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, docPath);
  }
}

export async function ensureInitialUserProfile(
  uid: string,
  displayName: string,
  email: string
): Promise<UserProfile> {
  const safeUid = sanitizeId(uid);
  const docPath = `users/${safeUid}`;
  try {
    const ref = doc(db, 'users', safeUid);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      return snap.data() as UserProfile;
    }
    const payload = {
      uid: safeUid,
      displayName: clampStr(displayName || 'Öğrenci', 100),
      email: clampStr(email || '', 160),
      university: '',
      department: '',
      showWeekend: false,
      onboardingCompleted: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(ref, payload);
    return {
      ...payload,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, docPath);
  }
}

export async function updateUserProfileFields(
  uid: string,
  updates: Partial<Pick<UserProfile, 'displayName' | 'university' | 'department' | 'showWeekend' | 'onboardingCompleted'>>
): Promise<void> {
  const safeUid = sanitizeId(uid);
  const docPath = `users/${safeUid}`;
  try {
    const cleanUpdates: Record<string, unknown> = {
      updatedAt: serverTimestamp(),
    };
    if (updates.displayName !== undefined) {
      cleanUpdates.displayName = clampStr(updates.displayName, 100);
    }
    if (updates.university !== undefined) {
      cleanUpdates.university = clampStr(updates.university, 150);
    }
    if (updates.department !== undefined) {
      cleanUpdates.department = clampStr(updates.department, 150);
    }
    if (updates.showWeekend !== undefined) {
      cleanUpdates.showWeekend = Boolean(updates.showWeekend);
    }
    if (updates.onboardingCompleted !== undefined) {
      cleanUpdates.onboardingCompleted = Boolean(updates.onboardingCompleted);
    }
    await updateDoc(doc(db, 'users', safeUid), cleanUpdates);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, docPath);
  }
}

export async function saveCourse(
  uid: string,
  course: Omit<Course, 'ownerId' | 'createdAt' | 'updatedAt'>,
  isNew: boolean
): Promise<void> {
  const safeUid = sanitizeId(uid);
  const safeCourseId = sanitizeId(course.id);
  const docPath = `users/${safeUid}/courses/${safeCourseId}`;
  try {
    const ref = doc(db, 'users', safeUid, 'courses', safeCourseId);
    const validColor = /^#[0-9A-Fa-f]{6}$/.test(course.color) ? course.color : '#4E9A96';
    if (isNew) {
      await setDoc(ref, {
        ownerId: safeUid,
        code: clampStr(course.code || 'DERS', 24) || 'DERS',
        name: clampStr(course.name || 'Yeni Ders', 120) || 'Yeni Ders',
        credits: Math.min(30, Math.max(0, Number(course.credits) || 0)),
        isRetake: Boolean(course.isRetake),
        absenceLimit: Math.min(200, Math.max(0, Number(course.absenceLimit) || 0)),
        absenceUnit: course.absenceUnit,
        note: clampStr(course.note || '', 500),
        color: validColor,
        assessments: sanitizeAssessments(course.assessments || []),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        code: clampStr(course.code || 'DERS', 24) || 'DERS',
        name: clampStr(course.name || 'Yeni Ders', 120) || 'Yeni Ders',
        credits: Math.min(30, Math.max(0, Number(course.credits) || 0)),
        isRetake: Boolean(course.isRetake),
        absenceLimit: Math.min(200, Math.max(0, Number(course.absenceLimit) || 0)),
        absenceUnit: course.absenceUnit,
        note: clampStr(course.note || '', 500),
        color: validColor,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, docPath);
  }
}

export async function saveOnboardingBatch(
  uid: string,
  profileUpdates: {
    displayName: string;
    university: string;
    department: string;
  },
  courses: Array<Omit<Course, 'ownerId' | 'createdAt' | 'updatedAt'>>
): Promise<void> {
  const safeUid = sanitizeId(uid);
  const userPath = `users/${safeUid}`;
  try {
    await updateDoc(doc(db, 'users', safeUid), {
      displayName: clampStr(profileUpdates.displayName || 'Öğrenci', 100),
      university: clampStr(profileUpdates.university, 150),
      department: clampStr(profileUpdates.department, 150),
      onboardingCompleted: true,
      updatedAt: serverTimestamp(),
    });

    if (courses.length > 0) {
      const batch = writeBatch(db);
      for (const course of courses) {
        const safeCourseId = sanitizeId(course.id);
        const validColor = /^#[0-9A-Fa-f]{6}$/.test(course.color) ? course.color : '#4E9A96';
        const ref = doc(db, 'users', safeUid, 'courses', safeCourseId);
        batch.set(ref, {
          ownerId: safeUid,
          code: clampStr(course.code || 'DERS', 24) || 'DERS',
          name: clampStr(course.name || 'Yeni Ders', 120) || 'Yeni Ders',
          credits: Math.min(30, Math.max(0, Number(course.credits) || 0)),
          isRetake: Boolean(course.isRetake),
          absenceLimit: Math.min(200, Math.max(0, Number(course.absenceLimit) || 0)),
          absenceUnit: course.absenceUnit,
          note: clampStr(course.note || '', 500),
          color: validColor,
          assessments: sanitizeAssessments(course.assessments || []),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, userPath);
  }
}

export async function updateCourseColor(uid: string, courseId: string, color: string): Promise<void> {
  const safeUid = sanitizeId(uid);
  const safeCourseId = sanitizeId(courseId);
  const docPath = `users/${safeUid}/courses/${safeCourseId}`;
  try {
    const validColor = /^#[0-9A-Fa-f]{6}$/.test(color) ? color : '#4E9A96';
    await updateDoc(doc(db, 'users', safeUid, 'courses', safeCourseId), {
      color: validColor,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, docPath);
  }
}

export async function updateCourseAssessments(
  uid: string,
  courseId: string,
  assessments: AssessmentItem[]
): Promise<void> {
  const safeUid = sanitizeId(uid);
  const safeCourseId = sanitizeId(courseId);
  const docPath = `users/${safeUid}/courses/${safeCourseId}`;
  try {
    await updateDoc(doc(db, 'users', safeUid, 'courses', safeCourseId), {
      assessments: sanitizeAssessments(assessments),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, docPath);
  }
}

export async function removeCourse(uid: string, courseId: string): Promise<void> {
  const safeUid = sanitizeId(uid);
  const safeCourseId = sanitizeId(courseId);
  const docPath = `users/${safeUid}/courses/${safeCourseId}`;
  try {
    await deleteDoc(doc(db, 'users', safeUid, 'courses', safeCourseId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, docPath);
  }
}

export async function createAbsenceLog(
  uid: string,
  entry: Omit<AbsenceLog, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>
): Promise<void> {
  const safeUid = sanitizeId(uid);
  const absId = createSafeId('abs');
  const docPath = `users/${safeUid}/absences/${absId}`;
  try {
    await setDoc(doc(db, 'users', safeUid, 'absences', absId), {
      ownerId: safeUid,
      courseId: sanitizeId(entry.courseId),
      date: clampStr(entry.date, 10),
      amount: Math.min(24, Math.max(0.5, Number(entry.amount) || 1)),
      note: clampStr(entry.note || '', 240),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, docPath);
  }
}

export async function removeAbsenceLog(uid: string, absenceId: string): Promise<void> {
  const safeUid = sanitizeId(uid);
  const safeAbsId = sanitizeId(absenceId);
  const docPath = `users/${safeUid}/absences/${safeAbsId}`;
  try {
    await deleteDoc(doc(db, 'users', safeUid, 'absences', safeAbsId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, docPath);
  }
}

export async function saveScheduleSlot(
  uid: string,
  slot: Omit<ScheduleSlot, 'ownerId' | 'createdAt' | 'updatedAt'>,
  isNew: boolean
): Promise<void> {
  const safeUid = sanitizeId(uid);
  const safeSlotId = sanitizeId(slot.id);
  const docPath = `users/${safeUid}/schedule/${safeSlotId}`;
  try {
    const ref = doc(db, 'users', safeUid, 'schedule', safeSlotId);
    const payload = {
      courseId: sanitizeId(slot.courseId),
      dayOfWeek: Math.min(7, Math.max(1, Math.round(Number(slot.dayOfWeek) || 1))),
      startHour: clampStr(slot.startHour, 5),
      durationHours: Math.min(6, Math.max(1, Math.round(Number(slot.durationHours) || 1))),
      classroom: clampStr(slot.classroom || '', 60),
    };
    if (isNew) {
      await setDoc(ref, {
        ownerId: safeUid,
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        ...payload,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, docPath);
  }
}

export async function removeScheduleSlot(uid: string, slotId: string): Promise<void> {
  const safeUid = sanitizeId(uid);
  const safeSlotId = sanitizeId(slotId);
  const docPath = `users/${safeUid}/schedule/${safeSlotId}`;
  try {
    await deleteDoc(doc(db, 'users', safeUid, 'schedule', safeSlotId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, docPath);
  }
}

export function subscribeUserProfile(
  uid: string,
  onData: (profile: UserProfile | null) => void
): () => void {
  const safeUid = sanitizeId(uid);
  const docPath = `users/${safeUid}`;
  return onSnapshot(
    doc(db, 'users', safeUid),
    (snapshot) => {
      onData(snapshot.exists() ? (snapshot.data() as UserProfile) : null);
    },
    (error) => {
      handleFirestoreError(error, OperationType.GET, docPath);
    }
  );
}

export function subscribeUserCourses(
  uid: string,
  onData: (courses: Course[]) => void
): () => void {
  const safeUid = sanitizeId(uid);
  const colPath = `users/${safeUid}/courses`;
  const q = query(
    collection(db, colPath),
    where('ownerId', '==', safeUid),
    limit(60)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<Course, 'id'>),
      }));
      onData(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, colPath);
    }
  );
}

export function subscribeUserAbsences(
  uid: string,
  onData: (absences: AbsenceLog[]) => void
): () => void {
  const safeUid = sanitizeId(uid);
  const colPath = `users/${safeUid}/absences`;
  const q = query(
    collection(db, colPath),
    where('ownerId', '==', safeUid),
    limit(200)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<AbsenceLog, 'id'>),
      }));
      onData(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, colPath);
    }
  );
}

export function subscribeUserSchedule(
  uid: string,
  onData: (slots: ScheduleSlot[]) => void
): () => void {
  const safeUid = sanitizeId(uid);
  const colPath = `users/${safeUid}/schedule`;
  const q = query(
    collection(db, colPath),
    where('ownerId', '==', safeUid),
    limit(120)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<ScheduleSlot, 'id'>),
      }));
      onData(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, colPath);
    }
  );
}

export {
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendEmailVerification,
  updateProfile,
  signOut,
};
