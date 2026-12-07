/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  auth,
  ensureInitialUserProfile,
  fetchUserProfile,
  subscribeUserAbsences,
  subscribeUserCourses,
  subscribeUserProfile,
  subscribeUserSchedule,
} from './firebase';
import type { AbsenceLog, AppModule, Course, ScheduleSlot, UserProfile } from './types';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AuthView } from './components/AuthView';
import { OnboardingView } from './components/OnboardingView';
import { DashboardShell } from './components/DashboardShell';
import { AttendanceView } from './components/AttendanceView';
import { ScheduleView } from './components/ScheduleView';
import { GradesView } from './components/GradesView';

function MainApp() {
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [isEmailVerified, setIsEmailVerified] = useState(false);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [profileLoading, setProfileLoading] = useState(false);

  const [courses, setCourses] = useState<Course[]>([]);
  const [absences, setAbsences] = useState<AbsenceLog[]>([]);
  const [scheduleSlots, setScheduleSlots] = useState<ScheduleSlot[]>([]);
  const [activeModule, setActiveModule] = useState<AppModule>('attendance');

  const loadVerifiedProfile = useCallback(async (user: User) => {
    setProfileLoading(true);
    try {
      const existing = await fetchUserProfile(user.uid);
      if (existing) {
        setProfile(existing);
      } else {
        const created = await ensureInitialUserProfile(
          user.uid,
          user.displayName || user.email?.split('@')[0] || 'Öğrenci',
          user.email || ''
        );
        setProfile(created);
      }
    } finally {
      setProfileLoading(false);
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      const verified = Boolean(user?.emailVerified);
      setIsEmailVerified(verified);
      if (user && verified) {
        await loadVerifiedProfile(user);
      } else {
        setProfile(null);
        setCourses([]);
        setAbsences([]);
        setScheduleSlots([]);
      }
      setAuthReady(true);
    });
    return unsubscribe;
  }, [loadVerifiedProfile]);

  const uid = firebaseUser?.uid;

  useEffect(() => {
    if (!authReady || !uid || !isEmailVerified) return;

    const unsubProfile = subscribeUserProfile(uid, (updated) => {
      if (updated) setProfile(updated);
    });
    const unsubCourses = subscribeUserCourses(uid, setCourses);
    const unsubAbsences = subscribeUserAbsences(uid, setAbsences);
    const unsubSchedule = subscribeUserSchedule(uid, setScheduleSlots);

    return () => {
      unsubProfile();
      unsubCourses();
      unsubAbsences();
      unsubSchedule();
    };
  }, [authReady, uid, isEmailVerified]);

  const handleRefreshVerification = async () => {
    if (!auth.currentUser) return;
    await auth.currentUser.reload();
    const verified = Boolean(auth.currentUser.emailVerified);
    setFirebaseUser(auth.currentUser);
    setIsEmailVerified(verified);
    if (verified) {
      await loadVerifiedProfile(auth.currentUser);
    }
  };

  if (!authReady || profileLoading) {
    return (
      <div className="min-h-screen bg-[#F7FAFA] flex flex-col items-center justify-center p-6 gap-3">
        <div className="w-10 h-10 rounded-full border-4 border-[#BCE3DF] border-t-[#4E9A96] animate-spin" />
        <p className="text-sm font-medium text-slate-600">KampüsPusula yükleniyor...</p>
      </div>
    );
  }

  if (!firebaseUser) {
    return (
      <AuthView
        unverifiedUser={null}
        onRefreshVerification={handleRefreshVerification}
      />
    );
  }

  if (!isEmailVerified) {
    return (
      <AuthView
        unverifiedUser={firebaseUser}
        onRefreshVerification={handleRefreshVerification}
      />
    );
  }

  if (!profile) {
    return (
      <div className="min-h-screen bg-[#F7FAFA] flex flex-col items-center justify-center p-6 gap-3">
        <div className="w-10 h-10 rounded-full border-4 border-[#BCE3DF] border-t-[#4E9A96] animate-spin" />
        <p className="text-sm font-medium text-slate-600">Profil hazırlanıyor...</p>
      </div>
    );
  }

  if (!profile.onboardingCompleted) {
    return (
      <OnboardingView
        profile={profile}
        existingCourses={courses}
        mode="onboarding"
        onCompleted={() => {
          setActiveModule('attendance');
        }}
      />
    );
  }

  return (
    <DashboardShell
      profile={profile}
      courses={courses}
      absences={absences}
      activeModule={activeModule}
      onSelectModule={setActiveModule}
    >
      {activeModule === 'attendance' && (
        <AttendanceView
          uid={profile.uid}
          courses={courses}
          absences={absences}
          onGoToCourses={() => setActiveModule('courses')}
        />
      )}

      {activeModule === 'schedule' && (
        <ScheduleView
          uid={profile.uid}
          showWeekend={profile.showWeekend}
          courses={courses}
          slots={scheduleSlots}
          onGoToCourses={() => setActiveModule('courses')}
        />
      )}

      {activeModule === 'grades' && (
        <GradesView
          uid={profile.uid}
          courses={courses}
          onGoToCourses={() => setActiveModule('courses')}
        />
      )}

      {activeModule === 'courses' && (
        <OnboardingView
          profile={profile}
          existingCourses={courses}
          mode="settings"
          onCompleted={() => {
            setActiveModule('attendance');
          }}
        />
      )}
    </DashboardShell>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <MainApp />
    </ErrorBoundary>
  );
}
