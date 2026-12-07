import React, { useMemo, useState } from 'react';
import { Plus, Trash2, X, Palette, Clock, MapPin } from 'lucide-react';
import {
  COURSE_COLOR_PRESETS,
  SCHEDULE_HOURS,
  WEEKDAYS,
  getContrastTextColor,
  type Course,
  type ScheduleSlot,
} from '../types';
import {
  createSafeId,
  removeScheduleSlot,
  saveScheduleSlot,
  updateCourseColor,
  updateUserProfileFields,
} from '../firebase';

interface ScheduleViewProps {
  uid: string;
  showWeekend: boolean;
  courses: Course[];
  slots: ScheduleSlot[];
  onGoToCourses: () => void;
}

export function ScheduleView({
  uid,
  showWeekend,
  courses,
  slots,
  onGoToCourses,
}: ScheduleViewProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const [editingSlotId, setEditingSlotId] = useState<string | null>(null);
  const [formCourseId, setFormCourseId] = useState<string>('');
  const [formDay, setFormDay] = useState<number>(1);
  const [formHour, setFormHour] = useState<string>('09:30');
  const [formDuration, setFormDuration] = useState<number>(2);
  const [formClassroom, setFormClassroom] = useState<string>('');
  const [saving, setSaving] = useState(false);
  const [colorPickerCourseId, setColorPickerCourseId] = useState<string | null>(null);

  const visibleDays = useMemo(
    () => (showWeekend ? WEEKDAYS : WEEKDAYS.slice(0, 5)),
    [showWeekend]
  );

  const handleToggleWeekend = async () => {
    await updateUserProfileFields(uid, { showWeekend: !showWeekend });
  };

  const openNewSlotModal = (dayOfWeek: number, startHour: string) => {
    setEditingSlotId(null);
    setFormCourseId(courses[0]?.id || '');
    setFormDay(dayOfWeek);
    setFormHour(startHour);
    setFormDuration(1);
    setFormClassroom('');
    setModalOpen(true);
  };

  const openEditSlotModal = (slot: ScheduleSlot) => {
    setEditingSlotId(slot.id);
    setFormCourseId(slot.courseId);
    setFormDay(slot.dayOfWeek);
    setFormHour(slot.startHour);
    setFormDuration(slot.durationHours);
    setFormClassroom(slot.classroom);
    setModalOpen(true);
  };

  const handleSaveSlot = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formCourseId) return;
    setSaving(true);
    try {
      await saveScheduleSlot(
        uid,
        {
          id: editingSlotId || createSafeId('slot'),
          courseId: formCourseId,
          dayOfWeek: formDay,
          startHour: formHour,
          durationHours: formDuration,
          classroom: formClassroom.trim(),
        },
        !editingSlotId
      );
      setModalOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteSlot = async () => {
    if (!editingSlotId) return;
    setSaving(true);
    try {
      await removeScheduleSlot(uid, editingSlotId);
      setModalOpen(false);
    } finally {
      setSaving(false);
    }
  };

  // Hücrelerin hangi slota denk geldiğini haritala (çok saatli dersler dahil)
  const cellSlotMap = useMemo(() => {
    const map = new Map<string, { slot: ScheduleSlot; isStart: boolean }>();
    for (const slot of slots) {
      const startIdx = SCHEDULE_HOURS.indexOf(slot.startHour);
      if (startIdx === -1) continue;
      for (let offset = 0; offset < slot.durationHours; offset++) {
        const hour = SCHEDULE_HOURS[startIdx + offset];
        if (!hour) break;
        const key = `${slot.dayOfWeek}_${hour}`;
        if (!map.has(key)) {
          map.set(key, { slot, isStart: offset === 0 });
        }
      }
    }
    return map;
  }, [slots]);

  if (courses.length === 0) {
    return (
      <div className="bg-white border border-[#BCE3DF] rounded-2xl p-10 text-center space-y-4">
        <Clock className="w-10 h-10 text-[#4E9A96] mx-auto" />
        <h2 className="font-display text-xl font-bold text-[#1E293B]">Henüz Ders Eklenmemiş</h2>
        <p className="text-sm text-slate-600 max-w-md mx-auto">
          Haftalık ders programını oluşturmak için önce derslerini eklemelisin.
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
      {/* Üst Araç Çubuğu: Hafta Sonu Anahtarı ve Ders Ekle */}
      <div className="bg-white border border-[#BCE3DF] rounded-2xl p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            role="switch"
            aria-checked={showWeekend}
            onClick={handleToggleWeekend}
            className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${
              showWeekend ? 'bg-[#4E9A96]' : 'bg-slate-300'
            }`}
          >
            <span
              className={`pointer-events-none inline-block h-5 w-5 rounded-full bg-white shadow transform transition-transform ${
                showWeekend ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
          <span
            onClick={handleToggleWeekend}
            className="text-sm font-semibold text-[#1E293B] cursor-pointer select-none"
          >
            Hafta Sonunu Göster (Cumartesi - Pazar)
          </span>
        </div>

        <button
          type="button"
          onClick={() => openNewSlotModal(1, '09:30')}
          className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-[#4E9A96] hover:bg-[#3f827f] text-white text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          Programa Ders Yerleştir
        </button>
      </div>

      {/* Ders Renk Kodlaması Çubuğu */}
      <section className="bg-white border border-[#BCE3DF] rounded-2xl p-4 sm:p-5 space-y-3">
        <div className="flex items-center gap-2 text-xs font-semibold text-slate-600">
          <Palette className="w-4 h-4 text-[#4E9A96]" />
          <span>Ders Renk Kodlaması (Rengi değiştirmek için dersin üzerine tıkla):</span>
        </div>
        <div className="flex flex-wrap gap-2.5">
          {courses.map((course) => {
            const isOpen = colorPickerCourseId === course.id;
            return (
              <div key={course.id} className="relative">
                <button
                  type="button"
                  onClick={() =>
                    setColorPickerCourseId(isOpen ? null : course.id)
                  }
                  className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border border-slate-200 hover:border-[#4E9A96] bg-[#F7FAFA] text-xs font-semibold text-[#1E293B] transition-colors cursor-pointer"
                >
                  <span
                    className="w-3.5 h-3.5 rounded-sm border border-black/10 shrink-0"
                    style={{ backgroundColor: course.color }}
                  />
                  <span className="font-mono">{course.code}</span>
                  <span className="max-w-[140px] truncate font-normal text-slate-600">
                    {course.name}
                  </span>
                </button>

                {isOpen && (
                  <div className="absolute left-0 top-full mt-2 z-30 bg-white border border-[#BCE3DF] rounded-xl shadow-lg p-3 w-56 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-[#1E293B]">Renk Seç</span>
                      <button
                        type="button"
                        onClick={() => setColorPickerCourseId(null)}
                        className="text-slate-400 hover:text-[#1E293B] cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <div className="grid grid-cols-5 gap-2">
                      {COURSE_COLOR_PRESETS.map((preset) => (
                        <button
                          key={preset.hex}
                          type="button"
                          title={preset.name}
                          onClick={async () => {
                            await updateCourseColor(uid, course.id, preset.hex);
                            setColorPickerCourseId(null);
                          }}
                          className={`w-7 h-7 rounded-lg border cursor-pointer transition-transform ${
                            course.color.toUpperCase() === preset.hex.toUpperCase()
                              ? 'border-[#1E293B] scale-110'
                              : 'border-slate-200'
                          }`}
                          style={{ backgroundColor: preset.hex }}
                        />
                      ))}
                    </div>
                    <div className="flex items-center justify-between pt-1 border-t border-slate-100">
                      <span className="text-[11px] text-slate-500">Özel Renk</span>
                      <input
                        type="color"
                        value={course.color}
                        onChange={(e) => updateCourseColor(uid, course.id, e.target.value)}
                        className="w-8 h-6 rounded border border-slate-200 cursor-pointer"
                      />
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Haftalık Ders Programı Tablosu */}
      <section className="bg-white border border-[#BCE3DF] rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse min-w-[760px]">
            <thead>
              <tr>
                <th className="w-24 py-3 px-3 text-left text-xs font-bold text-[#1E293B] bg-[#BCE3DF]/55 border-b border-r border-slate-200">
                  Saat
                </th>
                {visibleDays.map((day) => (
                  <th
                    key={day.id}
                    className="py-3 px-3 text-center text-xs font-bold text-[#1E293B] bg-[#BCE3DF]/55 border-b border-r last:border-r-0 border-slate-200"
                  >
                    {day.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {SCHEDULE_HOURS.map((hour) => (
                <tr key={hour} className="group">
                  <td className="py-3 px-3 text-xs font-mono font-semibold text-slate-600 bg-[#F7FAFA] border-b border-r border-slate-200 tabular-nums align-top">
                    {hour}
                  </td>
                  {visibleDays.map((day) => {
                    const entry = cellSlotMap.get(`${day.id}_${hour}`);
                    if (!entry) {
                      return (
                        <td
                          key={`${day.id}_${hour}`}
                          onClick={() => openNewSlotModal(day.id, hour)}
                          className="h-14 p-1.5 border-b border-r last:border-r-0 border-slate-200 hover:bg-[#BCE3DF]/25 transition-colors cursor-pointer align-top"
                        >
                          <div className="w-full h-full flex items-center justify-center opacity-0 hover:opacity-100 transition-opacity">
                            <Plus className="w-4 h-4 text-[#4E9A96]" />
                          </div>
                        </td>
                      );
                    }

                    const course = courses.find((c) => c.id === entry.slot.courseId);
                    const bg = course?.color || '#4E9A96';
                    const textColor = getContrastTextColor(bg);

                    return (
                      <td
                        key={`${day.id}_${hour}`}
                        onClick={() => openEditSlotModal(entry.slot)}
                        className="h-14 p-1 border-b border-r last:border-r-0 border-slate-200 cursor-pointer align-top"
                      >
                        <div
                          className="w-full h-full min-h-[48px] rounded-lg px-2.5 py-1.5 flex flex-col justify-center transition-opacity hover:opacity-90"
                          style={{ backgroundColor: bg, color: textColor }}
                        >
                          {entry.isStart ? (
                            <>
                              <div className="text-xs font-bold truncate">
                                {course ? `${course.code} · ${course.name}` : 'Ders'}
                              </div>
                              <div className="text-[11px] opacity-90 flex items-center gap-2 truncate tabular-nums">
                                <span>{entry.slot.durationHours} sa</span>
                                {entry.slot.classroom && (
                                  <span className="inline-flex items-center gap-0.5 truncate">
                                    <MapPin className="w-3 h-3 shrink-0" />
                                    {entry.slot.classroom}
                                  </span>
                                )}
                              </div>
                            </>
                          ) : (
                            <div className="text-[11px] font-medium opacity-80 truncate">
                              {course?.code} (devam)
                            </div>
                          )}
                        </div>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Saat Ekleme / Düzenleme Modalı */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-[1px]">
          <div className="bg-white border border-[#BCE3DF] rounded-2xl w-full max-w-md p-6 shadow-xl space-y-5">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="font-display text-lg font-bold text-[#1E293B]">
                {editingSlotId ? 'Ders Saatini Düzenle' : 'Programa Ders Ekle'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-2 rounded-lg hover:bg-[#F7FAFA] text-slate-500 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveSlot} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Ders</label>
                <select
                  value={formCourseId}
                  onChange={(e) => setFormCourseId(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-[#F7FAFA] text-sm text-[#1E293B] focus:outline-none focus:border-[#4E9A96]"
                >
                  {courses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.code} · {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">Gün</label>
                  <select
                    value={formDay}
                    onChange={(e) => setFormDay(Number(e.target.value))}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-[#F7FAFA] text-sm text-[#1E293B] focus:outline-none focus:border-[#4E9A96]"
                  >
                    {WEEKDAYS.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Başlangıç Saati
                  </label>
                  <select
                    value={formHour}
                    onChange={(e) => setFormHour(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-[#F7FAFA] text-sm font-mono text-[#1E293B] focus:outline-none focus:border-[#4E9A96]"
                  >
                    {SCHEDULE_HOURS.map((h) => (
                      <option key={h} value={h}>
                        {h}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Süre (Saat)
                  </label>
                  <select
                    value={formDuration}
                    onChange={(e) => setFormDuration(Number(e.target.value))}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-[#F7FAFA] text-sm tabular-nums text-[#1E293B] focus:outline-none focus:border-[#4E9A96]"
                  >
                    {[1, 2, 3, 4, 5, 6].map((n) => (
                      <option key={n} value={n}>
                        {n} Saat
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Derslik / Amfi (Opsiyonel)
                  </label>
                  <input
                    type="text"
                    value={formClassroom}
                    onChange={(e) => setFormClassroom(e.target.value)}
                    placeholder="Örn. B-204"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-[#F7FAFA] text-sm text-[#1E293B] focus:outline-none focus:border-[#4E9A96]"
                  />
                </div>
              </div>

              <div className="flex items-center gap-3 pt-2">
                {editingSlotId && (
                  <button
                    type="button"
                    disabled={saving}
                    onClick={handleDeleteSlot}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#F4C2D1]/45 hover:bg-[#F2799B] text-[#1E293B] hover:text-white text-sm font-semibold transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                    Sil
                  </button>
                )}
                <button
                  type="submit"
                  disabled={saving}
                  className="flex-1 py-2.5 px-4 rounded-xl bg-[#4E9A96] hover:bg-[#3f827f] text-white font-semibold text-sm transition-colors cursor-pointer disabled:opacity-60"
                >
                  {saving ? 'Kaydediliyor...' : 'Kaydet'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
