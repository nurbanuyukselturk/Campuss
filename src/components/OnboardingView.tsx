import React, { useMemo, useState } from 'react';
import {
  Search,
  Plus,
  Trash2,
  Check,
  ArrowRight,
  GraduationCap,
  BookOpen,
  RotateCcw,
  AlertCircle,
} from 'lucide-react';
import {
  COURSE_COLOR_PRESETS,
  SUGGESTED_COURSES,
  TURKISH_DEPARTMENTS,
  TURKISH_UNIVERSITIES,
  type AbsenceUnit,
  type Course,
  type UserProfile,
} from '../types';
import {
  createSafeId,
  removeCourse,
  saveCourse,
  saveOnboardingBatch,
  updateUserProfileFields,
} from '../firebase';

interface DraftCourse {
  id: string;
  code: string;
  name: string;
  credits: number;
  isRetake: boolean;
  absenceLimit: number;
  absenceUnit: AbsenceUnit;
  note: string;
  color: string;
  isExisting?: boolean;
}

interface OnboardingViewProps {
  profile: UserProfile;
  existingCourses: Course[];
  mode: 'onboarding' | 'settings';
  onCompleted: () => void;
}

export function OnboardingView({
  profile,
  existingCourses,
  mode,
  onCompleted,
}: OnboardingViewProps) {
  const [displayName, setDisplayName] = useState(profile.displayName || '');
  const [university, setUniversity] = useState(profile.university || '');
  const [uniDropdownOpen, setUniDropdownOpen] = useState(false);
  const [department, setDepartment] = useState(profile.department || '');
  const [deptDropdownOpen, setDeptDropdownOpen] = useState(false);

  const [courses, setCourses] = useState<DraftCourse[]>(() => {
    if (existingCourses.length > 0) {
      return existingCourses.map((c) => ({
        id: c.id,
        code: c.code,
        name: c.name,
        credits: c.credits,
        isRetake: c.isRetake,
        absenceLimit: c.absenceLimit,
        absenceUnit: c.absenceUnit,
        note: c.note,
        color: c.color,
        isExisting: true,
      }));
    }
    return [];
  });

  // Manuel yeni ders ekleme formu
  const [newCode, setNewCode] = useState('');
  const [newName, setNewName] = useState('');
  const [newCredits, setNewCredits] = useState('4');
  const [newLimit, setNewLimit] = useState('12');
  const [newUnit, setNewUnit] = useState<AbsenceUnit>('saat');
  const [newNote, setNewNote] = useState('');
  const [newIsRetake, setNewIsRetake] = useState(false);
  const [newColor, setNewColor] = useState(COURSE_COLOR_PRESETS[0].hex);

  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [bannerImgFailed, setBannerImgFailed] = useState(false);

  const filteredUniversities = useMemo(() => {
    const q = university.trim().toLowerCase();
    if (!q) return TURKISH_UNIVERSITIES.slice(0, 8);
    return TURKISH_UNIVERSITIES.filter((u) => u.toLowerCase().includes(q)).slice(0, 8);
  }, [university]);

  const filteredDepartments = useMemo(() => {
    const q = department.trim().toLowerCase();
    if (!q) return TURKISH_DEPARTMENTS.slice(0, 8);
    return TURKISH_DEPARTMENTS.filter((d) => d.toLowerCase().includes(q)).slice(0, 8);
  }, [department]);

  const handleAddManualCourse = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!newName.trim()) {
      setErrorMsg('Lütfen ders adını yazın.');
      return;
    }
    const nextCourse: DraftCourse = {
      id: createSafeId('course'),
      code: (newCode.trim() || 'DERS').toUpperCase().slice(0, 24),
      name: newName.trim().slice(0, 120),
      credits: Math.min(30, Math.max(0, Number(newCredits) || 3)),
      isRetake: newIsRetake,
      absenceLimit: Math.min(200, Math.max(0, Number(newLimit) || 0)),
      absenceUnit: newUnit,
      note: newNote.trim().slice(0, 500),
      color: newColor,
      isExisting: false,
    };
    setCourses((prev) => [...prev, nextCourse]);
    setNewCode('');
    setNewName('');
    setNewNote('');
    setNewIsRetake(false);
    const nextColorIdx = (courses.length + 1) % COURSE_COLOR_PRESETS.length;
    setNewColor(COURSE_COLOR_PRESETS[nextColorIdx].hex);
  };

  const handleQuickAddSuggestion = (s: (typeof SUGGESTED_COURSES)[number]) => {
    const already = courses.some((c) => c.code.toLowerCase() === s.code.toLowerCase());
    if (already) return;
    const colorIdx = courses.length % COURSE_COLOR_PRESETS.length;
    setCourses((prev) => [
      ...prev,
      {
        id: createSafeId('course'),
        code: s.code,
        name: s.name,
        credits: s.credits,
        isRetake: false,
        absenceLimit: s.absenceLimit,
        absenceUnit: s.absenceUnit,
        note: '',
        color: COURSE_COLOR_PRESETS[colorIdx].hex,
        isExisting: false,
      },
    ]);
  };

  const handleUpdateCourseField = <K extends keyof DraftCourse>(
    id: string,
    field: K,
    value: DraftCourse[K]
  ) => {
    setCourses((prev) => prev.map((c) => (c.id === id ? { ...c, [field]: value } : c)));
  };

  const handleRemoveCourse = async (course: DraftCourse) => {
    setCourses((prev) => prev.filter((c) => c.id !== course.id));
    if (mode === 'settings' && course.isExisting) {
      try {
        await removeCourse(profile.uid, course.id);
      } catch (err) {
        setErrorMsg((err as Error).message || 'Ders silinemedi.');
      }
    }
  };

  const handleSaveAll = async () => {
    setErrorMsg(null);
    if (!university.trim()) {
      setErrorMsg('Lütfen üniversite bilgisini seçin veya yazın.');
      return;
    }
    if (!department.trim()) {
      setErrorMsg('Lütfen bölüm bilgisini seçin veya yazın.');
      return;
    }
    if (courses.length === 0) {
      setErrorMsg('Devam etmek için en az bir ders eklemelisiniz.');
      return;
    }

    setSaving(true);
    try {
      if (mode === 'onboarding') {
        const prepared = courses.map((c) => ({
          id: c.id,
          code: c.code,
          name: c.name,
          credits: Number(c.credits) || 3,
          isRetake: Boolean(c.isRetake),
          absenceLimit: Number(c.absenceLimit) || 0,
          absenceUnit: c.absenceUnit,
          note: c.note,
          color: c.color,
          assessments: [
            { id: createSafeId('crit'), name: 'Vize', weight: 40, score: null, type: 'Vize' },
            { id: createSafeId('crit'), name: 'Final', weight: 60, score: null, type: 'Final' },
          ],
        }));
        await saveOnboardingBatch(
          profile.uid,
          {
            displayName: displayName.trim() || profile.displayName || 'Öğrenci',
            university: university.trim(),
            department: department.trim(),
          },
          prepared
        );
      } else {
        await updateUserProfileFields(profile.uid, {
          displayName: displayName.trim() || profile.displayName || 'Öğrenci',
          university: university.trim(),
          department: department.trim(),
          onboardingCompleted: true,
        });
        for (const c of courses) {
          const existingMatch = existingCourses.find((ex) => ex.id === c.id);
          await saveCourse(
            profile.uid,
            {
              id: c.id,
              code: c.code,
              name: c.name,
              credits: Number(c.credits) || 3,
              isRetake: Boolean(c.isRetake),
              absenceLimit: Number(c.absenceLimit) || 0,
              absenceUnit: c.absenceUnit,
              note: c.note,
              color: c.color,
              assessments: existingMatch?.assessments || [
                { id: createSafeId('crit'), name: 'Vize', weight: 40, score: null, type: 'Vize' },
                { id: createSafeId('crit'), name: 'Final', weight: 60, score: null, type: 'Final' },
              ],
            },
            !c.isExisting
          );
        }
      }
      onCompleted();
    } catch (err) {
      setErrorMsg((err as Error).message || 'Bilgiler kaydedilirken bir hata oluştu.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className={mode === 'onboarding' ? 'min-h-screen bg-[#F7FAFA] py-8 px-4 sm:px-8' : 'space-y-6'}>
      <div className={mode === 'onboarding' ? 'max-w-5xl mx-auto space-y-6' : 'space-y-6'}>
        {mode === 'onboarding' && (
          <div className="bg-white border border-[#BCE3DF] rounded-2xl overflow-hidden grid grid-cols-1 md:grid-cols-12 items-stretch">
            <div className="md:col-span-7 p-6 sm:p-8 flex flex-col justify-center space-y-2">
              <span className="text-xs font-semibold text-[#4E9A96]">
                İlk Kurulum · Akademik Profil ve Dersler
              </span>
              <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#1E293B] [text-wrap:balance]">
                Hoş geldin, {profile.displayName || 'Öğrenci'}. Dönemini kuralım.
              </h1>
              <p className="text-sm text-slate-600 leading-relaxed">
                Üniversiteni, bölümünü ve bu dönem aldığın (alttan veya üstten dahil) tüm dersleri devamsızlık haklarıyla birlikte tanımla.
              </p>
            </div>
            <div className="md:col-span-5 min-h-[160px] bg-[#F7FAFA] border-t md:border-t-0 md:border-l border-[#BCE3DF]">
              {!bannerImgFailed ? (
                <img
                  src="/src/assets/images/onboarding_academic_studio_1796644423663.jpg"
                  alt="Akademik planlama defteri"
                  referrerPolicy="no-referrer"
                  onError={() => setBannerImgFailed(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center p-6 bg-gradient-to-br from-[#BCE3DF]/40 to-[#F4C2D1]/30">
                  <GraduationCap className="w-10 h-10 text-[#4E9A96]" />
                </div>
              )}
            </div>
          </div>
        )}

        {errorMsg && (
          <div className="flex items-start gap-2.5 p-4 rounded-xl bg-[#F4C2D1]/40 border border-[#F2799B] text-sm text-[#1E293B]">
            <AlertCircle className="w-4 h-4 text-[#F2799B] shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* 1. Üniversite ve Bölüm Seçimi */}
        <section className="bg-white border border-[#BCE3DF] rounded-2xl p-6 space-y-5">
          <div className="flex items-center gap-2.5 pb-3 border-b border-slate-100">
            <GraduationCap className="w-5 h-5 text-[#4E9A96]" />
            <div>
              <h2 className="font-display text-lg font-bold text-[#1E293B]">
                01. Üniversite ve Bölüm Bilgileri
              </h2>
              <p className="text-xs text-slate-500">
                Listeden arayarak seçebilir veya kendi üniversite ve bölüm adını doğrudan yazabilirsin.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Ad Soyad
              </label>
              <input
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Örn. Zeynep Yılmaz"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-[#F7FAFA] text-sm text-[#1E293B] focus:outline-none focus:border-[#4E9A96] focus:bg-white"
              />
            </div>

            {/* Üniversite Combobox */}
            <div className="relative">
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Üniversite
              </label>
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={university}
                  onFocus={() => setUniDropdownOpen(true)}
                  onBlur={() => setTimeout(() => setUniDropdownOpen(false), 160)}
                  onChange={(e) => {
                    setUniversity(e.target.value);
                    setUniDropdownOpen(true);
                  }}
                  placeholder="Üniversite ara veya yaz..."
                  className="w-full pl-9 pr-3.5 py-2.5 rounded-xl border border-slate-200 bg-[#F7FAFA] text-sm text-[#1E293B] focus:outline-none focus:border-[#4E9A96] focus:bg-white"
                />
              </div>
              {uniDropdownOpen && filteredUniversities.length > 0 && (
                <div className="absolute z-30 mt-1 w-full bg-white border border-[#BCE3DF] rounded-xl shadow-lg max-h-52 overflow-y-auto py-1">
                  {filteredUniversities.map((u) => (
                    <button
                      key={u}
                      type="button"
                      onMouseDown={(e) => {
                        e.preventDefault();
                        setUniversity(u);
                        setUniDropdownOpen(false);
                      }}
                      className="w-full text-left px-3.5 py-2 text-sm text-[#1E293B] hover:bg-[#BCE3DF]/40 flex items-center justify-between cursor-pointer"
                    >
                      <span className="truncate">{u}</span>
                      {university === u && <Check className="w-4 h-4 text-[#4E9A96] shrink-0" />}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Bölüm Combobox */}
            <div className="relative">
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Bölüm
              </label>
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={department}
                  onFocus={() => setDeptDropdownOpen(true)}
                  onBlur={() => setTimeout(() => setDeptDropdownOpen(false), 160)}
                  onChange={(e) => {
                    setDepartment(e.target.value);
                    setDeptDropdownOpen(true);
                  }}
                  placeholder="Bölüm ara veya yaz..."
                  className="w-full pl-9 pr-3.5 py-2.5 rounded-xl border border-slate-200 bg-[#F7FAFA] text-sm text-[#1E293B] focus:outline-none focus:border-[#4E9A96] focus:bg-white"
                />
              </div>
              {deptDropdownOpen && filteredDepartments.length > 0 && (
                <div className="absolute z-30 mt-1 w-full bg-white border border-[#BCE3DF] rounded-xl shadow-lg max-h-52 overflow-y-auto py-1">
                  {filteredDepartments.map((d) => (
                    <button
                      key={d}
                      type="button"
                      onMouseDown={(e) => {
                        e.preventDefault();
                        setDepartment(d);
                        setDeptDropdownOpen(false);
                      }}
                      className="w-full text-left px-3.5 py-2 text-sm text-[#1E293B] hover:bg-[#BCE3DF]/40 flex items-center justify-between cursor-pointer"
                    >
                      <span className="truncate">{d}</span>
                      {department === d && <Check className="w-4 h-4 text-[#4E9A96] shrink-0" />}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </section>

        {/* 2. Esnek Ders Ekleme & Devamsızlık Hakları */}
        <section className="bg-white border border-[#BCE3DF] rounded-2xl p-6 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100">
            <div className="flex items-center gap-2.5">
              <BookOpen className="w-5 h-5 text-[#4E9A96]" />
              <div>
                <h2 className="font-display text-lg font-bold text-[#1E293B]">
                  02. Dersler, Devamsızlık Hakları ve Kısa Notlar
                </h2>
                <p className="text-xs text-slate-500">
                  Sabit bir dönem listesine bağlı kalmadan alttan aldığın dersleri de özgürce ekle ve devamsızlık hakkını belirle.
                </p>
              </div>
            </div>
            <span className="text-xs font-semibold text-[#4E9A96] tabular-nums">
              {courses.length} Ders Tanımlı
            </span>
          </div>

          {/* Hızlı Örnek Ders Ekleme */}
          <div>
            <p className="text-xs font-semibold text-slate-600 mb-2">
              Hızlı Çoklu Seçim (Tıklayarak ekle, aşağıda özelleştir):
            </p>
            <div className="flex flex-wrap gap-2">
              {SUGGESTED_COURSES.map((s) => {
                const added = courses.some((c) => c.code.toLowerCase() === s.code.toLowerCase());
                return (
                  <button
                    key={s.code}
                    type="button"
                    disabled={added}
                    onClick={() => handleQuickAddSuggestion(s)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                      added
                        ? 'bg-[#BCE3DF]/50 border-[#4E9A96]/40 text-[#1E293B] cursor-default'
                        : 'bg-[#F7FAFA] hover:bg-[#BCE3DF]/40 border-slate-200 text-slate-700'
                    }`}
                  >
                    {added ? <Check className="w-3.5 h-3.5 text-[#4E9A96]" /> : <Plus className="w-3.5 h-3.5 text-[#4E9A96]" />}
                    <span>{s.code} · {s.name}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Manuel Ders Ekleme Formu */}
          <form
            onSubmit={handleAddManualCourse}
            className="p-4 sm:p-5 rounded-xl bg-[#F7FAFA] border border-[#BCE3DF] space-y-4"
          >
            <p className="text-sm font-semibold text-[#1E293B]">Manuel Ders Ekle</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
              <div className="lg:col-span-1">
                <label className="block text-xs font-medium text-slate-600 mb-1">Ders Kodu</label>
                <input
                  type="text"
                  value={newCode}
                  onChange={(e) => setNewCode(e.target.value)}
                  placeholder="BIL302"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-sm focus:outline-none focus:border-[#4E9A96]"
                />
              </div>
              <div className="lg:col-span-2">
                <label className="block text-xs font-medium text-slate-600 mb-1">Ders Adı</label>
                <input
                  type="text"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Örn. İşletim Sistemleri"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-sm focus:outline-none focus:border-[#4E9A96]"
                />
              </div>
              <div className="lg:col-span-1">
                <label className="block text-xs font-medium text-slate-600 mb-1">Kredi / AKTS</label>
                <input
                  type="number"
                  min={0}
                  max={30}
                  step="0.5"
                  value={newCredits}
                  onChange={(e) => setNewCredits(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-sm tabular-nums focus:outline-none focus:border-[#4E9A96]"
                />
              </div>
              <div className="lg:col-span-1">
                <label className="block text-xs font-medium text-slate-600 mb-1">Devamsızlık Hakkı</label>
                <input
                  type="number"
                  min={0}
                  max={200}
                  value={newLimit}
                  onChange={(e) => setNewLimit(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-sm tabular-nums focus:outline-none focus:border-[#4E9A96]"
                />
              </div>
              <div className="lg:col-span-1">
                <label className="block text-xs font-medium text-slate-600 mb-1">Birim</label>
                <select
                  value={newUnit}
                  onChange={(e) => setNewUnit(e.target.value as AbsenceUnit)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-sm focus:outline-none focus:border-[#4E9A96]"
                >
                  <option value="saat">Saat</option>
                  <option value="gun">Gün</option>
                  <option value="hafta">Hafta</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-end">
              <div className="lg:col-span-5">
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Dersle İlgili Kısa Not (Opsiyonel)
                </label>
                <input
                  type="text"
                  value={newNote}
                  onChange={(e) => setNewNote(e.target.value)}
                  placeholder="Örn. Alttan ders, lab yoklaması ayrı tutuluyor"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-sm focus:outline-none focus:border-[#4E9A96]"
                />
              </div>

              <div className="lg:col-span-4">
                <label className="block text-xs font-medium text-slate-600 mb-1.5">Ders Rengi</label>
                <div className="flex items-center gap-1.5 flex-wrap">
                  {COURSE_COLOR_PRESETS.slice(0, 6).map((preset) => (
                    <button
                      key={preset.hex}
                      type="button"
                      title={preset.name}
                      onClick={() => setNewColor(preset.hex)}
                      className={`w-6 h-6 rounded-md border transition-transform cursor-pointer ${
                        newColor === preset.hex ? 'border-[#1E293B] scale-110' : 'border-slate-300'
                      }`}
                      style={{ backgroundColor: preset.hex }}
                    />
                  ))}
                </div>
              </div>

              <div className="lg:col-span-3 flex items-center justify-between gap-3">
                <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={newIsRetake}
                    onChange={(e) => setNewIsRetake(e.target.checked)}
                    className="rounded border-slate-300 text-[#4E9A96] focus:ring-[#4E9A96]"
                  />
                  Alttan Ders
                </label>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#4E9A96] hover:bg-[#3f827f] text-white text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Plus className="w-4 h-4" />
                  Dersi Ekle
                </button>
              </div>
            </div>
          </form>

          {/* Eklenen Derslerin Listesi ve Düzenleme */}
          {courses.length === 0 ? (
            <div className="text-center py-8 border border-dashed border-[#BCE3DF] rounded-xl text-sm text-slate-500">
              Henüz ders eklenmedi. Yukarıdaki hızlı seçimden veya manuel formdan derslerini ekleyebilirsin.
            </div>
          ) : (
            <div className="space-y-3">
              {courses.map((course) => (
                <div
                  key={course.id}
                  className="p-4 rounded-xl border border-slate-200 bg-white grid grid-cols-1 lg:grid-cols-12 gap-3 items-center"
                >
                  <div className="lg:col-span-4 flex items-center gap-3">
                    <input
                      type="color"
                      value={course.color}
                      onChange={(e) => handleUpdateCourseField(course.id, 'color', e.target.value)}
                      title="Ders rengini değiştir"
                      className="w-8 h-8 rounded-lg border border-slate-200 cursor-pointer shrink-0 p-0.5 bg-white"
                    />
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={course.code}
                          onChange={(e) => handleUpdateCourseField(course.id, 'code', e.target.value)}
                          className="w-24 px-2 py-1 text-xs font-mono font-semibold bg-[#F7FAFA] border border-slate-200 rounded-md focus:outline-none focus:border-[#4E9A96]"
                        />
                        {course.isRetake && (
                          <span className="text-xs font-semibold text-[#F2799B] inline-flex items-center gap-1">
                            <RotateCcw className="w-3 h-3" /> Alttan
                          </span>
                        )}
                      </div>
                      <input
                        type="text"
                        value={course.name}
                        onChange={(e) => handleUpdateCourseField(course.id, 'name', e.target.value)}
                        className="w-full px-2 py-1 text-sm font-semibold text-[#1E293B] bg-transparent border border-transparent hover:border-slate-200 focus:border-[#4E9A96] rounded-md focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="lg:col-span-3 grid grid-cols-3 gap-2">
                    <div>
                      <label className="block text-[11px] text-slate-500 mb-0.5">Kredi</label>
                      <input
                        type="number"
                        min={0}
                        max={30}
                        step="0.5"
                        value={course.credits}
                        onChange={(e) =>
                          handleUpdateCourseField(course.id, 'credits', Number(e.target.value))
                        }
                        className="w-full px-2 py-1.5 text-xs tabular-nums rounded-lg border border-slate-200 bg-[#F7FAFA] focus:outline-none focus:border-[#4E9A96]"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-500 mb-0.5">Hak</label>
                      <input
                        type="number"
                        min={0}
                        max={200}
                        value={course.absenceLimit}
                        onChange={(e) =>
                          handleUpdateCourseField(course.id, 'absenceLimit', Number(e.target.value))
                        }
                        className="w-full px-2 py-1.5 text-xs tabular-nums rounded-lg border border-slate-200 bg-[#F7FAFA] focus:outline-none focus:border-[#4E9A96]"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-500 mb-0.5">Birim</label>
                      <select
                        value={course.absenceUnit}
                        onChange={(e) =>
                          handleUpdateCourseField(
                            course.id,
                            'absenceUnit',
                            e.target.value as AbsenceUnit
                          )
                        }
                        className="w-full px-1.5 py-1.5 text-xs rounded-lg border border-slate-200 bg-[#F7FAFA] focus:outline-none focus:border-[#4E9A96]"
                      >
                        <option value="saat">Saat</option>
                        <option value="gun">Gün</option>
                        <option value="hafta">Hafta</option>
                      </select>
                    </div>
                  </div>

                  <div className="lg:col-span-4">
                    <label className="block text-[11px] text-slate-500 mb-0.5">Kısa Not</label>
                    <input
                      type="text"
                      value={course.note}
                      onChange={(e) => handleUpdateCourseField(course.id, 'note', e.target.value)}
                      placeholder="Dersle ilgili kısa not..."
                      className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 bg-[#F7FAFA] focus:outline-none focus:border-[#4E9A96]"
                    />
                  </div>

                  <div className="lg:col-span-1 flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => handleUpdateCourseField(course.id, 'isRetake', !course.isRetake)}
                      title="Alttan ders olarak işaretle"
                      className={`px-2 py-1 rounded-lg text-xs border cursor-pointer ${
                        course.isRetake
                          ? 'bg-[#F4C2D1]/40 border-[#F2799B] text-[#1E293B]'
                          : 'bg-[#F7FAFA] border-slate-200 text-slate-500'
                      }`}
                    >
                      Alttan
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRemoveCourse(course)}
                      title="Dersi sil"
                      className="p-2 rounded-lg text-slate-400 hover:text-[#F2799B] hover:bg-[#F4C2D1]/25 transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <div className="flex items-center justify-end gap-3">
          <button
            type="button"
            disabled={saving}
            onClick={handleSaveAll}
            className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#4E9A96] hover:bg-[#3f827f] text-white font-semibold text-sm transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap"
          >
            {saving
              ? 'Kaydediliyor...'
              : mode === 'onboarding'
                ? 'Kurulumu Tamamla ve Panele Geç'
                : 'Değişiklikleri Kaydet'}
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
