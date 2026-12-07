import React, { useEffect, useMemo, useState } from 'react';
import {
  Plus,
  Trash2,
  Lock,
  CheckCircle2,
  AlertTriangle,
  Sparkles,
  Upload,
  X,
  Save,
} from 'lucide-react';
import {
  ASSESSMENT_PRESETS,
  type AssessmentItem,
  type Course,
  type GradeAnalysisResult,
} from '../types';
import { createSafeId, updateCourseAssessments } from '../firebase';

interface GradesViewProps {
  uid: string;
  courses: Course[];
  onGoToCourses: () => void;
}

export function GradesView({ uid, courses, onGoToCourses }: GradesViewProps) {
  const [selectedCourseId, setSelectedCourseId] = useState<string>(courses[0]?.id || '');

  const activeCourse = useMemo(
    () => courses.find((c) => c.id === selectedCourseId) || courses[0] || null,
    [courses, selectedCourseId]
  );

  const [draftAssessments, setDraftAssessments] = useState<AssessmentItem[]>([]);
  const [dirty, setDirty] = useState(false);
  const [savingWeights, setSavingWeights] = useState(false);
  const [savedFeedback, setSavedFeedback] = useState(false);

  // Yeni kriter ekleme alanı
  const [newCritType, setNewCritType] = useState<string>('Quiz');
  const [newCritCustomName, setNewCritCustomName] = useState<string>('');
  const [newCritWeight, setNewCritWeight] = useState<string>('20');

  // "Kaç Almam Gerek?" AI Modal State
  const [aiModalOpen, setAiModalOpen] = useState(false);
  const [targetMode, setTargetMode] = useState<'letter' | 'gpa' | 'pass'>('letter');
  const [targetLetter, setTargetLetter] = useState<string>('AA');
  const [targetGpa, setTargetGpa] = useState<string>('3.50');
  const [currentGpa, setCurrentGpa] = useState<string>('');
  const [totalCompletedCredits, setTotalCompletedCredits] = useState<string>('');
  const [gradingSystem, setGradingSystem] = useState<string>('Bağıl Değerlendirme (Çan Eğrisi)');
  const [classAverage, setClassAverage] = useState<string>('');
  const [standardDeviation, setStandardDeviation] = useState<string>('');
  const [gradingTableText, setGradingTableText] = useState<string>('');
  const [gradingTableImage, setGradingTableImage] = useState<{
    mimeType: string;
    data: string;
    fileName: string;
  } | null>(null);

  const [analyzing, setAnalyzing] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiResult, setAiResult] = useState<GradeAnalysisResult | null>(null);

  useEffect(() => {
    if (activeCourse) {
      setDraftAssessments(
        activeCourse.assessments?.length > 0
          ? activeCourse.assessments.map((a) => ({ ...a }))
          : [
              { id: createSafeId('crit'), name: 'Vize', weight: 40, score: null, type: 'Vize' },
              { id: createSafeId('crit'), name: 'Final', weight: 60, score: null, type: 'Final' },
            ]
      );
      setDirty(false);
      setSavedFeedback(false);
      setAiResult(null);
    }
  }, [activeCourse?.id]);

  const totalWeight = useMemo(
    () => draftAssessments.reduce((sum, item) => sum + (Number(item.weight) || 0), 0),
    [draftAssessments]
  );

  const isWeightValid = Math.abs(totalWeight - 100) < 0.01;

  const gradeStats = useMemo(() => {
    const completed = draftAssessments.filter(
      (a) => a.score !== null && a.score !== undefined && !Number.isNaN(Number(a.score))
    );
    const completedWeight = completed.reduce((s, a) => s + Number(a.weight || 0), 0);
    const earnedPoints = completed.reduce(
      (s, a) => s + (Number(a.score || 0) * Number(a.weight || 0)) / 100,
      0
    );
    const currentAverageOnCompleted =
      completedWeight > 0 ? (earnedPoints / completedWeight) * 100 : null;
    return {
      completedCount: completed.length,
      completedWeight,
      remainingWeight: Math.max(0, 100 - completedWeight),
      earnedPoints,
      currentAverageOnCompleted,
    };
  }, [draftAssessments]);

  const handleUpdateAssessment = (
    id: string,
    patch: Partial<AssessmentItem>
  ) => {
    setDraftAssessments((prev) =>
      prev.map((item) => (item.id === id ? { ...item, ...patch } : item))
    );
    setDirty(true);
    setSavedFeedback(false);
  };

  const handleAddCriterion = (e: React.FormEvent) => {
    e.preventDefault();
    if (draftAssessments.length >= 15) return;
    const label =
      newCritType === 'Özel'
        ? newCritCustomName.trim() || 'Özel Kriter'
        : newCritCustomName.trim() || newCritType;
    setDraftAssessments((prev) => [
      ...prev,
      {
        id: createSafeId('crit'),
        name: label.slice(0, 60),
        weight: Math.min(100, Math.max(0, Number(newCritWeight) || 0)),
        score: null,
        type: newCritType,
      },
    ]);
    setNewCritCustomName('');
    setDirty(true);
    setSavedFeedback(false);
  };

  const handleRemoveCriterion = (id: string) => {
    setDraftAssessments((prev) => prev.filter((item) => item.id !== id));
    setDirty(true);
    setSavedFeedback(false);
  };

  const handleSaveToFirestore = async () => {
    if (!activeCourse) return;
    setSavingWeights(true);
    try {
      await updateCourseAssessments(uid, activeCourse.id, draftAssessments);
      setDirty(false);
      setSavedFeedback(true);
    } finally {
      setSavingWeights(false);
    }
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result as string;
      const base64 = result.split(',')[1];
      if (base64) {
        setGradingTableImage({
          mimeType: file.type || 'image/png',
          data: base64,
          fileName: file.name,
        });
      }
    };
    reader.readAsDataURL(file);
  };

  const handleRunAiAnalysis = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCourse || !isWeightValid) return;

    if (dirty) {
      await handleSaveToFirestore();
    }

    setAiError(null);
    setAnalyzing(true);
    try {
      const targetValue =
        targetMode === 'letter'
          ? `${targetLetter} harf notu`
          : targetMode === 'gpa'
            ? `Dönem / Genel Ortalamamı ${targetGpa} yapmak`
            : 'Dersten kalmamak / geçer not almak';

      const resp = await fetch('/api/grade-analysis', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          courseName: activeCourse.name,
          courseCode: activeCourse.code,
          credits: activeCourse.credits,
          assessments: draftAssessments,
          targetMode,
          targetValue,
          currentGpa: currentGpa.trim() || undefined,
          totalCompletedCredits: totalCompletedCredits.trim() || undefined,
          gradingSystem,
          classAverage: classAverage.trim() || undefined,
          standardDeviation: standardDeviation.trim() || undefined,
          gradingTableText: gradingTableText.trim() || undefined,
          gradingTableImage: gradingTableImage
            ? { mimeType: gradingTableImage.mimeType, data: gradingTableImage.data }
            : null,
        }),
      });

      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data.error || 'Analiz alınamadı.');
      }
      setAiResult(data as GradeAnalysisResult);
    } catch (err) {
      setAiError((err as Error).message || 'Analiz sırasında bir hata oluştu.');
    } finally {
      setAnalyzing(false);
    }
  };

  if (courses.length === 0) {
    return (
      <div className="bg-white border border-[#BCE3DF] rounded-2xl p-10 text-center space-y-4">
        <Sparkles className="w-10 h-10 text-[#4E9A96] mx-auto" />
        <h2 className="font-display text-xl font-bold text-[#1E293B]">Henüz Ders Eklenmemiş</h2>
        <p className="text-sm text-slate-600 max-w-md mx-auto">
          Not ağırlıklarını tanımlamak ve "Kaç Almam Gerek?" analizini kullanmak için önce ders eklemelisin.
        </p>
        <button
          type="button"
          onClick={onGoToCourses}
          className="px-5 py-2.5 rounded-xl bg-[#4E9A96] hover:bg-[#3f827f] text-white text-sm font-semibold cursor-pointer"
        >
          Ders Ekle
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Ders Seçici */}
      <section className="bg-white border border-[#BCE3DF] rounded-2xl p-4 sm:p-5 space-y-3">
        <p className="text-xs font-semibold text-slate-500">Hesaplanacak Dersi Seç</p>
        <div className="flex flex-wrap gap-2">
          {courses.map((course) => {
            const selected = activeCourse?.id === course.id;
            return (
              <button
                key={course.id}
                type="button"
                onClick={() => setSelectedCourseId(course.id)}
                className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold border transition-colors cursor-pointer whitespace-nowrap ${
                  selected
                    ? 'bg-[#4E9A96] border-[#4E9A96] text-white'
                    : 'bg-[#F7FAFA] border-slate-200 text-[#1E293B] hover:border-[#4E9A96]'
                }`}
              >
                <span
                  className="w-2.5 h-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: selected ? '#FFFFFF' : course.color }}
                />
                <span className="font-mono">{course.code}</span>
                <span>·</span>
                <span className="max-w-[180px] truncate">{course.name}</span>
              </button>
            );
          })}
        </div>
      </section>

      {activeCourse && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Sol: Değerlendirme Kriterleri ve Ağırlık Tablosu */}
          <section className="lg:col-span-8 bg-white border border-[#BCE3DF] rounded-2xl p-5 sm:p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
              <div>
                <div className="flex items-center gap-2 text-xs text-slate-500">
                  <span className="font-mono font-semibold text-[#4E9A96]">{activeCourse.code}</span>
                  <span>·</span>
                  <span className="tabular-nums">{activeCourse.credits} Kredi</span>
                </div>
                <h2 className="font-display text-xl font-bold text-[#1E293B]">
                  {activeCourse.name}
                </h2>
              </div>

              <div className="flex items-center gap-2.5">
                <span
                  className={`px-3 py-1.5 rounded-lg text-xs font-mono font-bold tabular-nums border ${
                    isWeightValid
                      ? 'bg-[#BCE3DF]/50 border-[#4E9A96]/40 text-[#1E293B]'
                      : 'bg-[#F4C2D1]/45 border-[#F2799B] text-[#1E293B]'
                  }`}
                >
                  Toplam Ağırlık: %{totalWeight}
                </span>
                <button
                  type="button"
                  disabled={savingWeights}
                  onClick={handleSaveToFirestore}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#4E9A96] hover:bg-[#3f827f] text-white text-xs font-semibold transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap"
                >
                  <Save className="w-3.5 h-3.5" />
                  {savingWeights ? 'Kaydediliyor...' : savedFeedback ? 'Kaydedildi' : 'Notları Kaydet'}
                </button>
              </div>
            </div>

            {/* %100 Doğrulama Kontrolü */}
            {!isWeightValid && (
              <div className="flex items-start gap-3 p-4 rounded-xl bg-[#F4C2D1]/40 border border-[#F2799B] text-sm text-[#1E293B]">
                <AlertTriangle className="w-5 h-5 text-[#F2799B] shrink-0 mt-0.5" />
                <div>
                  <p className="font-bold">Ağırlık Oranları %100'e Eşit Değil</p>
                  <p className="text-xs text-slate-700 mt-0.5 tabular-nums">
                    Şu anki toplam <strong>%{totalWeight}</strong>.{' '}
                    {totalWeight < 100
                      ? `Hesaplamanın ve AI analizinin açılması için %${100 - totalWeight} daha ağırlık eklemelisin.`
                      : `Toplam %100'ü aştı; lütfen %${totalWeight - 100} azalt.`}
                  </p>
                </div>
              </div>
            )}

            {/* Kriter Satırları */}
            <div className="space-y-2.5">
              <div className="hidden sm:grid grid-cols-12 gap-3 px-3 text-xs font-semibold text-slate-500">
                <div className="col-span-5">Değerlendirme Kriteri</div>
                <div className="col-span-3">Ağırlık (%)</div>
                <div className="col-span-3">Alınan Puan (0-100)</div>
                <div className="col-span-1 text-right">Sil</div>
              </div>

              {draftAssessments.map((item) => (
                <div
                  key={item.id}
                  className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-center p-3 rounded-xl bg-[#F7FAFA] border border-slate-200"
                >
                  <div className="sm:col-span-5">
                    <input
                      type="text"
                      value={item.name}
                      onChange={(e) => handleUpdateAssessment(item.id, { name: e.target.value })}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-sm font-medium text-[#1E293B] focus:outline-none focus:border-[#4E9A96]"
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <div className="relative">
                      <input
                        type="number"
                        min={0}
                        max={100}
                        value={item.weight}
                        onChange={(e) =>
                          handleUpdateAssessment(item.id, {
                            weight: Math.max(0, Math.min(100, Number(e.target.value))),
                          })
                        }
                        className="w-full pl-3 pr-7 py-2 rounded-lg border border-slate-200 bg-white text-sm font-mono tabular-nums text-[#1E293B] focus:outline-none focus:border-[#4E9A96]"
                      />
                      <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-400">
                        %
                      </span>
                    </div>
                  </div>
                  <div className="sm:col-span-3">
                    <input
                      type="number"
                      min={0}
                      max={100}
                      placeholder="Girilmedi"
                      value={item.score === null ? '' : item.score}
                      onChange={(e) => {
                        const raw = e.target.value;
                        handleUpdateAssessment(item.id, {
                          score:
                            raw === '' ? null : Math.max(0, Math.min(100, Number(raw))),
                        });
                      }}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-sm font-mono tabular-nums text-[#1E293B] placeholder:font-sans placeholder:text-slate-400 focus:outline-none focus:border-[#4E9A96]"
                    />
                  </div>
                  <div className="sm:col-span-1 flex justify-end">
                    <button
                      type="button"
                      onClick={() => handleRemoveCriterion(item.id)}
                      title="Kriteri sil"
                      className="p-2 rounded-lg text-slate-400 hover:text-[#F2799B] hover:bg-[#F4C2D1]/25 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {/* Yeni Kriter Ekleme */}
            <form
              onSubmit={handleAddCriterion}
              className="p-4 rounded-xl border border-dashed border-[#BCE3DF] bg-white grid grid-cols-1 sm:grid-cols-12 gap-3 items-end"
            >
              <div className="sm:col-span-4">
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Kriter Türü
                </label>
                <select
                  value={newCritType}
                  onChange={(e) => setNewCritType(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-[#F7FAFA] text-sm text-[#1E293B] focus:outline-none focus:border-[#4E9A96]"
                >
                  {ASSESSMENT_PRESETS.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                  <option value="Özel">Özel Kriter</option>
                </select>
              </div>
              <div className="sm:col-span-4">
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Özel İsim (Opsiyonel)
                </label>
                <input
                  type="text"
                  value={newCritCustomName}
                  onChange={(e) => setNewCritCustomName(e.target.value)}
                  placeholder={`Örn. ${newCritType} 1`}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-[#F7FAFA] text-sm text-[#1E293B] focus:outline-none focus:border-[#4E9A96]"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-600 mb-1">Ağırlık %</label>
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={newCritWeight}
                  onChange={(e) => setNewCritWeight(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-[#F7FAFA] text-sm font-mono tabular-nums focus:outline-none focus:border-[#4E9A96]"
                />
              </div>
              <div className="sm:col-span-2">
                <button
                  type="submit"
                  disabled={draftAssessments.length >= 15}
                  className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg bg-[#BCE3DF]/60 hover:bg-[#BCE3DF] text-[#1E293B] text-xs font-bold transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Plus className="w-4 h-4" />
                  Ekle
                </button>
              </div>
            </form>
          </section>

          {/* Sağ: Özet Kartı ve "Kaç Almam Gerek?" Butonu */}
          <aside className="lg:col-span-4 space-y-4">
            <div className="bg-white border border-[#BCE3DF] rounded-2xl p-6 space-y-5">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-base font-bold text-[#1E293B]">
                  Mevcut Not Özeti
                </h3>
                {isWeightValid ? (
                  <CheckCircle2 className="w-5 h-5 text-[#4E9A96]" />
                ) : (
                  <Lock className="w-5 h-5 text-[#F2799B]" />
                )}
              </div>

              {!isWeightValid ? (
                <div className="p-4 rounded-xl bg-[#F7FAFA] border border-slate-200 text-xs text-slate-600 leading-relaxed">
                  Ağırlık oranlarının toplamı <strong>%100</strong> olana kadar hesaplama ve hedef analizi kilitlidir.
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="p-4 rounded-xl bg-[#F7FAFA] border border-[#BCE3DF] space-y-1">
                    <span className="text-xs text-slate-500">Şu Ana Kadar Toplanan Puan</span>
                    <div className="font-mono text-3xl font-bold text-[#1E293B] tabular-nums">
                      {gradeStats.earnedPoints.toFixed(1)}
                      <span className="text-sm font-normal text-slate-400"> / 100</span>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3 text-xs tabular-nums">
                    <div className="p-3 rounded-xl bg-[#F7FAFA] border border-slate-200">
                      <span className="text-slate-500 block">Tamamlanan</span>
                      <strong className="text-sm font-mono text-[#1E293B]">
                        %{gradeStats.completedWeight}
                      </strong>
                    </div>
                    <div className="p-3 rounded-xl bg-[#F7FAFA] border border-slate-200">
                      <span className="text-slate-500 block">Kalan Ağırlık</span>
                      <strong className="text-sm font-mono text-[#4E9A96]">
                        %{gradeStats.remainingWeight}
                      </strong>
                    </div>
                  </div>

                  {gradeStats.currentAverageOnCompleted !== null && (
                    <p className="text-xs text-slate-600 tabular-nums">
                      Girilen sınavlardaki performans ortalaman:{' '}
                      <strong className="text-[#1E293B]">
                        {gradeStats.currentAverageOnCompleted.toFixed(1)} / 100
                      </strong>
                    </p>
                  )}
                </div>
              )}

              {/* Belirgin #F2799B "Kaç Almam Gerek?" Butonu */}
              <button
                type="button"
                disabled={!isWeightValid}
                onClick={() => {
                  setAiError(null);
                  setAiModalOpen(true);
                }}
                className="w-full flex items-center justify-center gap-2 py-3.5 px-5 rounded-xl bg-[#F2799B] hover:bg-[#e56589] text-white font-display font-bold text-sm transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed shadow-xs"
              >
                {isWeightValid ? (
                  <Sparkles className="w-4 h-4" />
                ) : (
                  <Lock className="w-4 h-4" />
                )}
                Kaç Almam Gerek?
              </button>
            </div>

            {/* Eğer daha önce sonuç üretildiyse önizleme kartı */}
            {aiResult && (
              <div className="bg-[#7ED4EB]/15 border border-[#7ED4EB] rounded-2xl p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[#1E293B]">Son AI Analizi</span>
                  <button
                    type="button"
                    onClick={() => setAiModalOpen(true)}
                    className="text-xs font-semibold text-[#4E9A96] hover:underline cursor-pointer"
                  >
                    Detayı Aç
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-2.5 tabular-nums">
                  <div className="bg-white rounded-xl p-3 border border-[#7ED4EB]/60">
                    <span className="text-[11px] text-slate-500 block">Min. Gereken</span>
                    <strong className="font-mono text-xl text-[#1E293B]">
                      {aiResult.minimumRequiredScore}
                    </strong>
                  </div>
                  <div className="bg-white rounded-xl p-3 border border-[#7ED4EB]/60">
                    <span className="text-[11px] text-slate-500 block">Güvenli Aralık</span>
                    <strong className="font-mono text-xl text-[#4E9A96]">
                      {aiResult.safeRangeMin} - {aiResult.safeRangeMax}
                    </strong>
                  </div>
                </div>
                <p className="text-xs text-slate-700 leading-relaxed">{aiResult.targetSummary}</p>
              </div>
            )}
          </aside>
        </div>
      )}

      {/* "Kaç Almam Gerek?" AI Analiz Modalı */}
      {aiModalOpen && activeCourse && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/45 backdrop-blur-[1px]">
          <div className="bg-white border border-[#BCE3DF] rounded-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto p-6 sm:p-7 shadow-2xl space-y-5">
            <div className="flex items-start justify-between gap-4 pb-3 border-b border-slate-100">
              <div>
                <p className="text-xs font-semibold text-[#F2799B]">
                  Yapay Zeka Destekli Hedef & Çan Analizi
                </p>
                <h3 className="font-display text-xl font-bold text-[#1E293B]">
                  {activeCourse.code} · {activeCourse.name} İçin Kaç Almam Gerek?
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setAiModalOpen(false)}
                className="p-2 rounded-lg hover:bg-[#F7FAFA] text-slate-500 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleRunAiAnalysis} className="space-y-4">
              {/* Hedef Türü */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-2">
                  Hedefin Nedir?
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => setTargetMode('letter')}
                    className={`py-2.5 px-3 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                      targetMode === 'letter'
                        ? 'bg-[#4E9A96] border-[#4E9A96] text-white'
                        : 'bg-[#F7FAFA] border-slate-200 text-[#1E293B]'
                    }`}
                  >
                    Harf Notu Hedefi
                  </button>
                  <button
                    type="button"
                    onClick={() => setTargetMode('gpa')}
                    className={`py-2.5 px-3 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                      targetMode === 'gpa'
                        ? 'bg-[#4E9A96] border-[#4E9A96] text-white'
                        : 'bg-[#F7FAFA] border-slate-200 text-[#1E293B]'
                    }`}
                  >
                    Dönem / Genel GPA Hedefi
                  </button>
                  <button
                    type="button"
                    onClick={() => setTargetMode('pass')}
                    className={`py-2.5 px-3 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                      targetMode === 'pass'
                        ? 'bg-[#4E9A96] border-[#4E9A96] text-white'
                        : 'bg-[#F7FAFA] border-slate-200 text-[#1E293B]'
                    }`}
                  >
                    Dersten Kalmamak
                  </button>
                </div>
              </div>

              {targetMode === 'letter' && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Hedeflenen Harf Notu
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {['AA', 'BA', 'BB', 'CB', 'CC', 'DC', 'DD'].map((letter) => (
                      <button
                        key={letter}
                        type="button"
                        onClick={() => setTargetLetter(letter)}
                        className={`px-3.5 py-1.5 rounded-lg text-xs font-mono font-bold border cursor-pointer ${
                          targetLetter === letter
                            ? 'bg-[#F2799B] border-[#F2799B] text-white'
                            : 'bg-[#F7FAFA] border-slate-200 text-[#1E293B]'
                        }`}
                      >
                        {letter}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {targetMode === 'gpa' && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Hedef GPA (4.00 üzerinden)
                    </label>
                    <input
                      type="text"
                      value={targetGpa}
                      onChange={(e) => setTargetGpa(e.target.value)}
                      placeholder="3.50"
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-[#F7FAFA] text-sm tabular-nums focus:outline-none focus:border-[#4E9A96]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Mevcut GPA (Opsiyonel)
                    </label>
                    <input
                      type="text"
                      value={currentGpa}
                      onChange={(e) => setCurrentGpa(e.target.value)}
                      placeholder="3.15"
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-[#F7FAFA] text-sm tabular-nums focus:outline-none focus:border-[#4E9A96]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Tamamlanan Kredi (Opsiyonel)
                    </label>
                    <input
                      type="text"
                      value={totalCompletedCredits}
                      onChange={(e) => setTotalCompletedCredits(e.target.value)}
                      placeholder="60"
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-[#F7FAFA] text-sm tabular-nums focus:outline-none focus:border-[#4E9A96]"
                    />
                  </div>
                </div>
              )}

              {/* Çan ve Katalog Verileri (Opsiyonel) */}
              <div className="p-4 rounded-xl bg-[#F7FAFA] border border-[#BCE3DF] space-y-3">
                <p className="text-xs font-bold text-[#1E293B]">
                  Çan Eğrisi / Katalog Bilgileri (Opsiyonel)
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">
                      Değerlendirme Sistemi
                    </label>
                    <select
                      value={gradingSystem}
                      onChange={(e) => setGradingSystem(e.target.value)}
                      className="w-full px-2.5 py-2 rounded-lg border border-slate-200 bg-white text-xs text-[#1E293B] focus:outline-none focus:border-[#4E9A96]"
                    >
                      <option value="Bağıl Değerlendirme (Çan Eğrisi)">Bağıl (Çan Eğrisi)</option>
                      <option value="Mutlak Katalog Sistemi">Mutlak Katalog Sistemi</option>
                      <option value="Alt Limitli Bağıl (Büt/Final Barajlı)">Alt Limitli Bağıl</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">
                      Sınıf Ortalaması
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      step="0.1"
                      value={classAverage}
                      onChange={(e) => setClassAverage(e.target.value)}
                      placeholder="Örn. 58"
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs tabular-nums focus:outline-none focus:border-[#4E9A96]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">
                      Standart Sapma
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={50}
                      step="0.1"
                      value={standardDeviation}
                      onChange={(e) => setStandardDeviation(e.target.value)}
                      placeholder="Örn. 14"
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs tabular-nums focus:outline-none focus:border-[#4E9A96]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Üniversitenin Harf Notu / Katalog Aralık Tablosu (Metin veya Görsel)
                  </label>
                  <textarea
                    rows={2}
                    value={gradingTableText}
                    onChange={(e) => setGradingTableText(e.target.value)}
                    placeholder="Örn. AA: 90-100, BA: 85-89, BB: 75-84... veya T-skoru aralıklarını yapıştırın"
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs focus:outline-none focus:border-[#4E9A96]"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <label className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-[#BCE3DF] bg-white hover:bg-[#BCE3DF]/30 text-xs font-semibold text-[#1E293B] cursor-pointer">
                    <Upload className="w-3.5 h-3.5 text-[#4E9A96]" />
                    Harf Tablosu Görseli Yükle
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleImageUpload}
                      className="hidden"
                    />
                  </label>
                  {gradingTableImage && (
                    <span className="inline-flex items-center gap-1.5 text-xs text-[#4E9A96] font-medium">
                      {gradingTableImage.fileName}
                      <button
                        type="button"
                        onClick={() => setGradingTableImage(null)}
                        className="text-slate-400 hover:text-[#F2799B] cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </span>
                  )}
                </div>
              </div>

              {aiError && (
                <div className="p-3.5 rounded-xl bg-[#F4C2D1]/40 border border-[#F2799B] text-xs text-[#1E293B]">
                  {aiError}
                </div>
              )}

              <button
                type="submit"
                disabled={analyzing}
                className="w-full flex items-center justify-center gap-2 py-3 px-5 rounded-xl bg-[#F2799B] hover:bg-[#e56589] text-white font-semibold text-sm transition-colors cursor-pointer disabled:opacity-60"
              >
                <Sparkles className="w-4 h-4" />
                {analyzing ? 'Gemini ile Analiz Ediliyor...' : 'Hedef Puan Aralığını Hesapla'}
              </button>
            </form>

            {/* AI Analiz Çıktısı (#7ED4EB Clear Tides vurgulu) */}
            {aiResult && (
              <div className="rounded-2xl bg-[#7ED4EB]/18 border border-[#7ED4EB] p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="font-display text-base font-bold text-[#1E293B]">
                    Güvenli Hedef Puan Analizi
                  </h4>
                  <span
                    className={`px-2.5 py-1 rounded-lg text-xs font-bold ${
                      aiResult.isAchievable
                        ? 'bg-[#4E9A96] text-white'
                        : 'bg-[#F2799B] text-white'
                    }`}
                  >
                    {aiResult.isAchievable ? 'Hedef Ulaşılabilir' : 'Kritik / Zorlu Hedef'}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 tabular-nums">
                  <div className="bg-white rounded-xl p-4 border border-[#7ED4EB]/60">
                    <span className="text-xs text-slate-500 block">Minimum Gereken Puan</span>
                    <div className="font-mono text-3xl font-bold text-[#1E293B] mt-1">
                      {aiResult.minimumRequiredScore}
                    </div>
                  </div>
                  <div className="bg-white rounded-xl p-4 border border-[#4E9A96]/40">
                    <span className="text-xs text-slate-500 block">
                      Güvenli Hedef Puan Aralığı (Çan Tamponlu)
                    </span>
                    <div className="font-mono text-3xl font-bold text-[#4E9A96] mt-1">
                      {aiResult.safeRangeMin} - {aiResult.safeRangeMax}{' '}
                      <span className="text-sm font-sans font-semibold">arası</span>
                    </div>
                  </div>
                </div>

                <div className="bg-white/90 rounded-xl p-4 border border-[#7ED4EB]/40 space-y-2">
                  <p className="text-sm font-semibold text-[#1E293B]">{aiResult.targetSummary}</p>
                  <p className="text-xs text-slate-700 leading-relaxed">{aiResult.strategySummary}</p>
                </div>

                {aiResult.examBreakdown && aiResult.examBreakdown.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-xs font-bold text-[#1E293B]">
                      Kalan Sınavlara Göre Önerilen Dağılım
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {aiResult.examBreakdown.map((item, idx) => (
                        <div
                          key={`${item.examName}-${idx}`}
                          className="bg-white rounded-xl p-3 border border-slate-200 flex items-center justify-between gap-3"
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-[#1E293B] truncate">
                              {item.examName} (%{item.weight})
                            </p>
                            <p className="text-[11px] text-slate-500 truncate">{item.note}</p>
                          </div>
                          <span className="font-mono text-base font-bold text-[#4E9A96] tabular-nums shrink-0">
                            {item.suggestedScore}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
