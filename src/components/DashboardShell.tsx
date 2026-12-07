import React, { useState } from 'react';
import {
  CalendarCheck,
  LayoutGrid,
  Calculator,
  Settings2,
  LogOut,
  Menu,
  X,
  AlertTriangle,
} from 'lucide-react';
import type { AbsenceLog, AppModule, Course, UserProfile } from '../types';
import { auth, signOut } from '../firebase';

interface DashboardShellProps {
  profile: UserProfile;
  courses: Course[];
  absences: AbsenceLog[];
  activeModule: AppModule;
  onSelectModule: (mod: AppModule) => void;
  children: React.ReactNode;
}

const MODULE_META: Record<AppModule, { title: string; subtitle: string }> = {
  attendance: {
    title: 'Devamsızlık Takibi',
    subtitle: 'Takvimden devamsızlık işaretle, kalan haklarını anlık izle.',
  },
  schedule: {
    title: 'Ders Programı',
    subtitle: 'Haftalık saatlerini düzenle ve ders renklerini özelleştir.',
  },
  grades: {
    title: 'Not Hesaplayıcı & Hedef Analizi',
    subtitle: 'Ağırlıkları tanımla ve yapay zeka destekli güvenli hedef puanını öğren.',
  },
  courses: {
    title: 'Dersler ve Akademik Ayarlar',
    subtitle: 'Üniversite, bölüm ve dönem derslerini güncelle.',
  },
};

export function DashboardShell({
  profile,
  courses,
  absences,
  activeModule,
  onSelectModule,
  children,
}: DashboardShellProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const criticalCount = courses.filter((course) => {
    const used = absences
      .filter((a) => a.courseId === course.id)
      .reduce((sum, a) => sum + Number(a.amount || 0), 0);
    const remaining = course.absenceLimit - used;
    if (course.absenceLimit <= 0) return false;
    return remaining <= 2 || remaining / course.absenceLimit <= 0.2;
  }).length;

  const navItems: Array<{
    id: AppModule;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    alertCount?: number;
  }> = [
    {
      id: 'attendance',
      label: 'Devamsızlık Takibi',
      icon: CalendarCheck,
      alertCount: criticalCount,
    },
    {
      id: 'schedule',
      label: 'Ders Programı',
      icon: LayoutGrid,
    },
    {
      id: 'grades',
      label: 'Not Hesaplayıcı & Hedef Analizi',
      icon: Calculator,
    },
  ];

  const handleSelect = (mod: AppModule) => {
    onSelectModule(mod);
    setMobileOpen(false);
  };

  const sidebarContent = (
    <div className="flex flex-col h-full bg-white border-r border-[#BCE3DF]">
      <div className="p-6 border-b border-slate-100">
        <div className="font-display text-xl font-bold tracking-tight text-[#1E293B]">
          Kampüs<span className="text-[#4E9A96]">Pusula</span>
        </div>
        <div className="mt-2 text-xs text-slate-500 leading-relaxed">
          <div className="font-semibold text-[#1E293B] truncate">{profile.university || 'Üniversite'}</div>
          <div className="truncate">{profile.department || 'Bölüm'}</div>
        </div>
      </div>

      <nav className="flex-1 p-4 space-y-6 overflow-y-auto">
        <div>
          <p className="px-3 mb-2 text-xs font-semibold text-slate-400">Kategoriler</p>
          <div className="space-y-1.5">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeModule === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelect(item.id)}
                  className={`w-full flex items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-xl text-left text-sm font-medium transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-[#4E9A96] text-white'
                      : 'text-[#1E293B] hover:bg-[#BCE3DF]/40'
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-white' : 'text-[#4E9A96]'}`} />
                    <span className="truncate">{item.label}</span>
                  </span>
                  {item.alertCount !== undefined && item.alertCount > 0 && (
                    <span
                      className={`text-xs font-mono font-semibold tabular-nums shrink-0 px-1.5 py-0.5 rounded-md ${
                        isActive
                          ? 'bg-white/20 text-white'
                          : 'bg-[#F4C2D1]/50 text-[#1E293B]'
                      }`}
                    >
                      {item.alertCount}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <p className="px-3 mb-2 text-xs font-semibold text-slate-400">Yönetim</p>
          <button
            type="button"
            onClick={() => handleSelect('courses')}
            className={`w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-left text-sm font-medium transition-colors cursor-pointer ${
              activeModule === 'courses'
                ? 'bg-[#4E9A96] text-white'
                : 'text-[#1E293B] hover:bg-[#BCE3DF]/40'
            }`}
          >
            <Settings2
              className={`w-4 h-4 shrink-0 ${activeModule === 'courses' ? 'text-white' : 'text-[#4E9A96]'}`}
            />
            <span className="truncate">Dersler & Ayarlar</span>
          </button>
        </div>

        {criticalCount > 0 && (
          <div className="p-3.5 rounded-xl bg-[#F4C2D1]/35 border border-[#F2799B]/50 space-y-1">
            <div className="flex items-center gap-2 text-xs font-bold text-[#1E293B]">
              <AlertTriangle className="w-4 h-4 text-[#F2799B] shrink-0" />
              <span>Kritik Devamsızlık</span>
            </div>
            <p className="text-xs text-slate-700 leading-relaxed">
              {criticalCount} dersinde kalan devamsızlık hakkı kritik sınıra düştü.
            </p>
          </div>
        )}
      </nav>

      <div className="p-4 border-t border-slate-100 space-y-3">
        <div className="px-2">
          <p className="text-sm font-semibold text-[#1E293B] truncate">{profile.displayName || 'Öğrenci'}</p>
          <p className="text-xs text-slate-500 truncate">{profile.email}</p>
        </div>
        <button
          type="button"
          onClick={() => signOut(auth)}
          className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl border border-slate-200 hover:bg-[#F7FAFA] text-xs font-semibold text-slate-600 hover:text-[#1E293B] transition-colors cursor-pointer whitespace-nowrap"
        >
          <LogOut className="w-3.5 h-3.5" />
          Çıkış Yap
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F7FAFA] flex">
      {/* Masaüstü Sol Menü */}
      <aside className="hidden lg:block w-[270px] shrink-0 sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobil Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileOpen(false)}
          />
          <div className="relative w-72 max-w-[85vw] h-full z-10">
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              aria-label="Menüyü kapat"
              className="absolute top-4 right-4 p-2 rounded-lg bg-[#F7FAFA] text-slate-600 hover:text-[#1E293B] cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
            {sidebarContent}
          </div>
        </div>
      )}

      {/* Ana İçerik Alanı */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* 3-Bölgeli Üst Bar */}
        <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-[#BCE3DF] px-4 sm:px-8 py-3.5 flex items-center justify-between gap-8">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Menüyü aç"
              className="lg:hidden p-2 rounded-lg border border-slate-200 text-[#1E293B] hover:bg-[#F7FAFA] cursor-pointer shrink-0"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <span>Kategoriler</span>
                <span aria-hidden="true">/</span>
                <span className="text-[#4E9A96] font-semibold truncate">
                  {MODULE_META[activeModule].title}
                </span>
              </div>
              <h1 className="font-display text-lg sm:text-xl font-bold text-[#1E293B] truncate">
                {MODULE_META[activeModule].title}
              </h1>
            </div>
          </div>

          <div className="hidden md:flex items-center gap-6 text-xs font-medium text-slate-600 shrink-0">
            <span className="tabular-nums whitespace-nowrap">{courses.length} Aktif Ders</span>
            <span aria-hidden="true" className="text-slate-300">·</span>
            <span className="tabular-nums whitespace-nowrap">{absences.length} Devamsızlık Kaydı</span>
          </div>

          <div className="shrink-0">
            <button
              type="button"
              onClick={() =>
                onSelectModule(activeModule === 'courses' ? 'attendance' : 'courses')
              }
              className="px-4 py-2 rounded-xl bg-[#4E9A96] hover:bg-[#3f827f] text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              {activeModule === 'courses' ? 'Takvime Dön' : 'Ders Ekle / Düzenle'}
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-8 max-w-[1280px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
