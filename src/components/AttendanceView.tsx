import React, { useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Plus,
  Trash2,
  X,
  AlertTriangle,
  CalendarDays,
  CheckCircle2,
} from 'lucide-react';
import {
  getAbsenceUnitLabel,
  type AbsenceLog,
  type Course,
} from '../types';
import { createAbsenceLog, removeAbsenceLog } from '../firebase';

interface AttendanceViewProps {
  uid: string;
  courses: Course[];
  absences: AbsenceLog[];
  onGoToCourses: () => void;
}

const MONTH_NAMES = [
  'Ocak',
  'Şubat',
  'Mart',
  'Nisan',
  'Mayıs',
  'Haziran',
  'Temmuz',
  'Ağustos',
  'Eylül',
  'Ekim',
  'Kasım',
  'Aralık',
];

const SHORT_MONTHS = [
  'Oca',
  'Şub',
  'Mar',
  'Nis',
  'May',
  'Haz',
  'Tem',
  'Ağu',
  'Eyl',
  'Eki',
  'Kas',
  'Ara',
];

const DAY_HEADERS = ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'];

function toIsoDate(year: number, monthIndex: number, day: number): string {
  const m = String(monthIndex + 1).padStart(2, '0');
  const d = String(day).padStart(2, '0');
  return `${year}-${m}-${d}`;
}

function formatReadableTurkishDate(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  if (!y || !m || !d) return iso;
  return `${d} ${MONTH_NAMES[m - 1]} ${y}`;
}

function formatCompactDate(iso: string): string {
  const [, m, d] = iso.split('-').map(Number);
  if (!m || !d) return iso;
  return `${d} ${SHORT_MONTHS[m - 1]}`;
}

export function AttendanceView({
  uid,
  courses,
  absences,
  onGoToCourses,
}: AttendanceViewProps) {
  const today = new Date();
  const todayIso = toIsoDate(today.getFullYear(), today.getMonth(), today.getDate());

  const [viewYear, setViewYear] = useState(today.getFullYear());
  const [viewMonth, setViewMonth] = useState(today.getMonth());
  const [selectedDate, setSelectedDate] = useState<string | null>(null);

  // Modal form state
  const [formCourseId, setFormCourseId] = useState<string>('');
  const [formAmount, setFormAmount] = useState<string>('2');
  const [formNote, setFormNote] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);

  const courseStats = useMemo(() => {
    return courses.map((course) => {
      const logs = absences
        .filter((a) => a.courseId === course.id)
        .sort((a, b) => b.date.localeCompare(a.date));
      const used = logs.reduce((sum, l) => sum + Number(l.amount || 0), 0);
      const remaining = Math.max(0, course.absenceLimit - used);
      const exceeded = used > course.absenceLimit;
      const ratioUsed = course.absenceLimit > 0 ? Math.min(1, used / course.absenceLimit) : 0;
      const isCritical =
        course.absenceLimit > 0 &&
        (exceeded || remaining <= 2 || remaining / course.absenceLimit <= 0.2);

      return {
        course,
        logs,
        used,
        remaining,
        exceeded,
        ratioUsed,
        isCritical,
      };
    });
  }, [courses, absences]);

  const criticalCourses = courseStats.filter((s) => s.isCritical);

  const absencesByDate = useMemo(() => {
    const map = new Map<string, AbsenceLog[]>();
    for (const log of absences) {
      const arr = map.get(log.date) || [];
      arr.push(log);
      map.set(log.date, arr);
    }
    return map;
  }, [absences]);

  const calendarCells = useMemo(() => {
    const firstOfMonth = new Date(viewYear, viewMonth, 1);
    const totalDays = new Date(viewYear, viewMonth + 1, 0).getDate();
    // Pazartesi = 0 .. Pazar = 6
    const jsDay = firstOfMonth.getDay();
    const startOffset = jsDay === 0 ? 6 : jsDay - 1;

    const cells: Array<{ day: number | null; iso: string | null }> = [];
    for (let i = 0; i < startOffset; i++) {
      cells.push({ day: null, iso: null });
    }
    for (let d = 1; d <= totalDays; d++) {
      cells.push({ day: d, iso: toIsoDate(viewYear, viewMonth, d) });
    }
    while (cells.length % 7 !== 0) {
      cells.push({ day: null, iso: null });
    }
    return cells;
  }, [viewYear, viewMonth]);

  const openDateModal = (iso: string) => {
    setSelectedDate(iso);
    if (!formCourseId && courses.length > 0) {
      setFormCourseId(courses[0].id);
    }
    setFormAmount('2');
    setFormNote('');
  };

  const handlePrevMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const handleSaveAbsence = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedDate || !formCourseId) return;
    setSubmitting(true);
    try {
      await createAbsenceLog(uid, {
        courseId: formCourseId,
        date: selectedDate,
        amount: Number(formAmount) || 1,
        note: formNote.trim(),
      });
      setFormNote('');
    } finally {
      setSubmitting(false);
    }
  };

  const selectedDateLogs = selectedDate ? absencesByDate.get(selectedDate) || [] : [];

  if (courses.length === 0) {
    return (
      <div className="bg-white border border-[#BCE3DF] rounded-2xl p-10 text-center space-y-4">
        <CalendarDays className="w-10 h-10 text-[#4E9A96] mx-auto" />
        <h2 className="font-display text-xl font-bold text-[#1E293B]">Henüz Ders Eklenmemiş</h2>
        <p className="text-sm text-slate-600 max-w-md mx-auto">
          Devamsızlık takibini kullanabilmek için önce derslerini ve devamsızlık haklarını tanımlaman gerekiyor.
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
      {/* Kritik Devamsızlık Uyarı Sistemi */}
      {criticalCourses.length > 0 && (
        <div className="rounded-2xl bg-[#F4C2D1]/35 border border-[#F2799B] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#F2799B] text-white flex items-center justify-center shrink-0">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display text-base font-bold text-[#1E293B]">
                Kritik Devamsızlık Uyarısı
              </h2>
              <p className="text-sm text-slate-700 mt-0.5">
                {criticalCourses.map((c) => `${c.course.code} (${c.exceeded ? 'Limit Aşıldı' : `Kalan: ${c.remaining} ${getAbsenceUnitLabel(c.course.absenceUnit)}`})`).join(' · ')}
              </p>
            </div>
          </div>
          <span className="text-xs font-bold text-[#1E293B] bg-white/80 border border-[#F2799B]/60 px-3 py-1.5 rounded-lg shrink-0 whitespace-nowrap">
            {criticalCourses.length} Ders Kritik Seviyede
          </span>
        </div>
      )}

      {/* Merkez: Büyük Etkileşimli Aylık Takvim */}
      <section className="bg-white border border-[#BCE3DF] rounded-2xl p-5 sm:p-7">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
          <div>
            <h2 className="font-display text-xl font-bold text-[#1E293B]">
              {MONTH_NAMES[viewMonth]} {viewYear}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Devamsızlık eklemek veya kayıtları görüntülemek için takvimdeki bir güne tıkla.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setViewYear(today.getFullYear());
                setViewMonth(today.getMonth());
              }}
              className="px-3 py-1.5 rounded-lg border border-[#BCE3DF] bg-[#F7FAFA] hover:bg-[#BCE3DF]/40 text-xs font-semibold text-[#1E293B] transition-colors cursor-pointer whitespace-nowrap"
            >
              Bugüne Dön
            </button>
            <button
              type="button"
              onClick={handlePrevMonth}
              aria-label="Önceki ay"
              className="p-2 rounded-lg border border-slate-200 hover:bg-[#F7FAFA] text-[#1E293B] cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={handleNextMonth}
              aria-label="Sonraki ay"
              className="p-2 rounded-lg border border-slate-200 hover:bg-[#F7FAFA] text-[#1E293B] cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Renk Açıklaması */}
        <div className="flex flex-wrap items-center gap-5 mb-4 text-xs text-slate-600">
          <div className="flex items-center gap-2">
            <span className="w-3.5 h-3.5 rounded bg-[#BCE3DF] border border-[#4E9A96]" />
            <span>Seçili / Bugün</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="w-3.5 h-3.5 rounded bg-[#4E9A96]" />
            <span>Devamsızlık İşlenen Gün</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="w-3.5 h-3.5 rounded bg-[#F2799B]" />
            <span>Kritik Eşikteki Ders Kaydı</span>
          </div>
        </div>

        {/* Takvim Izgarası */}
        <div className="grid grid-cols-7 border-t border-l border-slate-200 rounded-xl overflow-hidden">
          {DAY_HEADERS.map((d) => (
            <div
              key={d}
              className="py-2.5 px-2 text-center text-xs font-bold text-[#1E293B] bg-[#BCE3DF]/45 border-r border-b border-slate-200"
            >
              {d}
            </div>
          ))}

          {calendarCells.map((cell, idx) => {
            if (!cell.day || !cell.iso) {
              return (
                <div
                  key={`empty-${idx}`}
                  className="min-h-[76px] sm:min-h-[94px] bg-[#F7FAFA]/60 border-r border-b border-slate-200"
                />
              );
            }

            const dayLogs = absencesByDate.get(cell.iso) || [];
            const isSelected = selectedDate === cell.iso;
            const isToday = cell.iso === todayIso;
            const hasCriticalLog = dayLogs.some((log) =>
              criticalCourses.some((c) => c.course.id === log.courseId)
            );

            return (
              <button
                key={cell.iso}
                type="button"
                onClick={() => openDateModal(cell.iso!)}
                className={`min-h-[76px] sm:min-h-[94px] p-2 text-left border-r border-b border-slate-200 flex flex-col justify-between transition-colors cursor-pointer ${
                  isSelected
                    ? 'bg-[#BCE3DF]/70 ring-2 ring-inset ring-[#4E9A96]'
                    : isToday
                      ? 'bg-[#BCE3DF]/35 hover:bg-[#BCE3DF]/55'
                      : dayLogs.length > 0
                        ? hasCriticalLog
                          ? 'bg-[#F4C2D1]/25 hover:bg-[#F4C2D1]/40'
                          : 'bg-[#7ED4EB]/10 hover:bg-[#BCE3DF]/30'
                        : 'bg-white hover:bg-[#F7FAFA]'
                }`}
              >
                <div className="flex items-center justify-between w-full">
                  <span
                    className={`text-xs sm:text-sm font-mono font-semibold tabular-nums ${
                      isToday
                        ? 'text-[#4E9A96] underline decoration-2 underline-offset-4'
                        : 'text-[#1E293B]'
                    }`}
                  >
                    {cell.day}
                  </span>
                  {dayLogs.length > 0 && (
                    <span
                      className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                        hasCriticalLog ? 'bg-[#F2799B]' : 'bg-[#4E9A96]'
                      }`}
                    />
                  )}
                </div>

                {dayLogs.length > 0 && (
                  <div className="space-y-1 mt-1 w-full">
                    {dayLogs.slice(0, 2).map((log) => {
                      const course = courses.find((c) => c.id === log.courseId);
                      return (
                        <div
                          key={log.id}
                          className="text-[11px] leading-tight px-1.5 py-0.5 rounded bg-white/90 border border-slate-200/80 text-[#1E293B] truncate tabular-nums"
                        >
                          {course?.code || 'Ders'} · {log.amount}
                        </div>
                      );
                    })}
                    {dayLogs.length > 2 && (
                      <div className="text-[10px] font-semibold text-[#4E9A96] pl-1">
                        +{dayLogs.length - 2} kayıt daha
                      </div>
                    )}
                  </div>
                )}
              </button>
            );
          })}
        </div>
      </section>

      {/* Takvim Altı Bağımsız Özet Alanı */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-display text-lg font-bold text-[#1E293B]">
              Ders Bazlı Devamsızlık Özeti
            </h2>
            <p className="text-xs text-slate-500">
              Her ders için devamsızlık yapılan spesifik tarihler, kullanılan ve kalan hak miktarı.
            </p>
          </div>
          <button
            type="button"
            onClick={() => openDateModal(todayIso)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#4E9A96] hover:bg-[#3f827f] text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Bugüne Devamsızlık Ekle
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {courseStats.map(({ course, logs, used, remaining, exceeded, ratioUsed, isCritical }) => {
            const unitLabel = getAbsenceUnitLabel(course.absenceUnit);
            return (
              <div
                key={course.id}
                className={`rounded-2xl p-5 bg-white border transition-colors flex flex-col justify-between gap-4 ${
                  isCritical ? 'border-[#F2799B]' : 'border-[#BCE3DF]'
                }`}
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 text-xs text-slate-500">
                        <span
                          className="w-3 h-3 rounded-sm shrink-0"
                          style={{ backgroundColor: course.color }}
                        />
                        <span className="font-mono font-semibold text-[#1E293B]">{course.code}</span>
                        {course.isRetake && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-[#F2799B] font-semibold">Alttan Ders</span>
                          </>
                        )}
                      </div>
                      <h3 className="font-display text-base font-bold text-[#1E293B] mt-1 truncate">
                        {course.name}
                      </h3>
                    </div>

                    {isCritical ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#F2799B] text-white text-xs font-bold shrink-0 whitespace-nowrap">
                        <AlertTriangle className="w-3.5 h-3.5" />
                        {exceeded ? 'Sınır Aşıldı' : 'Kritik Hak'}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#BCE3DF]/55 text-[#1E293B] text-xs font-semibold shrink-0 whitespace-nowrap">
                        <CheckCircle2 className="w-3.5 h-3.5 text-[#4E9A96]" />
                        Güvenli
                      </span>
                    )}
                  </div>

                  {course.note && (
                    <p className="text-xs text-slate-600 bg-[#F7FAFA] px-3 py-2 rounded-lg border border-slate-100">
                      Not: {course.note}
                    </p>
                  )}

                  {/* Kullanılan ve Kalan Hak */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs tabular-nums">
                      <span className="text-slate-600">
                        Kullanılan: <strong className="text-[#1E293B]">{used} {unitLabel}</strong>
                      </span>
                      <span className={isCritical ? 'font-bold text-[#F2799B]' : 'font-semibold text-[#4E9A96]'}>
                        Kalan Hak: {exceeded ? 0 : remaining} / {course.absenceLimit} {unitLabel}
                      </span>
                    </div>
                    <div className="w-full h-2.5 rounded-full bg-[#F7FAFA] border border-slate-200 overflow-hidden">
                      <div
                        className="h-full transition-all duration-200"
                        style={{
                          width: `${Math.min(100, ratioUsed * 100)}%`,
                          backgroundColor: isCritical ? '#F2799B' : '#4E9A96',
                        }}
                      />
                    </div>
                  </div>
                </div>

                {/* Devamsızlık Yapılan Spesifik Tarihler */}
                <div className="pt-3 border-t border-slate-100">
                  <p className="text-xs font-semibold text-slate-500 mb-2">
                    Devamsızlık Yapılan Tarihler ({logs.length})
                  </p>
                  {logs.length === 0 ? (
                    <p className="text-xs text-slate-400">Bu dersten henüz devamsızlık işlenmedi.</p>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      {logs.map((log) => (
                        <div
                          key={log.id}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#F7FAFA] border border-slate-200 text-xs text-[#1E293B] tabular-nums"
                        >
                          <button
                            type="button"
                            onClick={() => openDateModal(log.date)}
                            className="hover:underline cursor-pointer"
                          >
                            {formatCompactDate(log.date)} ({log.amount} {unitLabel.toLowerCase()})
                          </button>
                          <button
                            type="button"
                            onClick={() => removeAbsenceLog(uid, log.id)}
                            title="Kaydı sil"
                            className="text-slate-400 hover:text-[#F2799B] cursor-pointer"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Günlük Devamsızlık Girişi Modalı */}
      {selectedDate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-[1px]">
          <div className="bg-white border border-[#BCE3DF] rounded-2xl w-full max-w-lg p-6 shadow-xl space-y-5">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div>
                <p className="text-xs font-semibold text-[#4E9A96]">Devamsızlık Girişi</p>
                <h3 className="font-display text-lg font-bold text-[#1E293B]">
                  {formatReadableTurkishDate(selectedDate)}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedDate(null)}
                className="p-2 rounded-lg hover:bg-[#F7FAFA] text-slate-500 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveAbsence} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Ders Seçin
                </label>
                <select
                  value={formCourseId}
                  onChange={(e) => setFormCourseId(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-[#F7FAFA] text-sm text-[#1E293B] focus:outline-none focus:border-[#4E9A96]"
                >
                  {courses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.code} · {c.name} ({getAbsenceUnitLabel(c.absenceUnit)})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Miktar (
                    {getAbsenceUnitLabel(
                      courses.find((c) => c.id === formCourseId)?.absenceUnit || 'saat'
                    )}
                    )
                  </label>
                  <input
                    type="number"
                    min={0.5}
                    max={24}
                    step="0.5"
                    required
                    value={formAmount}
                    onChange={(e) => setFormAmount(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-[#F7FAFA] text-sm tabular-nums focus:outline-none focus:border-[#4E9A96]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Kısa Açıklama (Opsiyonel)
                  </label>
                  <input
                    type="text"
                    value={formNote}
                    onChange={(e) => setFormNote(e.target.value)}
                    placeholder="Örn. Sabah dersi"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-[#F7FAFA] text-sm focus:outline-none focus:border-[#4E9A96]"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-2.5 px-4 rounded-xl bg-[#4E9A96] hover:bg-[#3f827f] text-white font-semibold text-sm transition-colors cursor-pointer disabled:opacity-60"
              >
                {submitting ? 'Kaydediliyor...' : 'Devamsızlığı Kaydet'}
              </button>
            </form>

            {/* Bu tarihteki mevcut kayıtlar */}
            <div className="pt-3 border-t border-slate-100 space-y-2">
              <p className="text-xs font-semibold text-slate-500">
                Bu Tarihteki Kayıtlar ({selectedDateLogs.length})
              </p>
              {selectedDateLogs.length === 0 ? (
                <p className="text-xs text-slate-400">Bu güne işlenmiş devamsızlık bulunmuyor.</p>
              ) : (
                <div className="space-y-2 max-h-44 overflow-y-auto">
                  {selectedDateLogs.map((log) => {
                    const course = courses.find((c) => c.id === log.courseId);
                    const unit = course ? getAbsenceUnitLabel(course.absenceUnit) : 'Saat';
                    return (
                      <div
                        key={log.id}
                        className="flex items-center justify-between gap-3 p-3 rounded-xl bg-[#F7FAFA] border border-slate-200"
                      >
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-[#1E293B] truncate">
                            {course ? `${course.code} · ${course.name}` : 'Ders'}
                          </div>
                          <div className="text-xs text-slate-500 tabular-nums">
                            {log.amount} {unit} {log.note ? `· ${log.note}` : ''}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => removeAbsenceLog(uid, log.id)}
                          title="Kaydı Sil"
                          className="p-1.5 rounded-lg text-slate-400 hover:text-[#F2799B] hover:bg-[#F4C2D1]/30 cursor-pointer shrink-0"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
