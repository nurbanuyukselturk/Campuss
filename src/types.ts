export type AbsenceUnit = 'saat' | 'gun' | 'hafta';

export type AppModule = 'attendance' | 'schedule' | 'grades' | 'courses';

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  university: string;
  department: string;
  showWeekend: boolean;
  onboardingCompleted: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AssessmentItem {
  id: string;
  name: string;
  weight: number;
  score: number | null;
  type: string;
}

export interface Course {
  id: string;
  ownerId: string;
  code: string;
  name: string;
  credits: number;
  isRetake: boolean;
  absenceLimit: number;
  absenceUnit: AbsenceUnit;
  note: string;
  color: string;
  assessments: AssessmentItem[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AbsenceLog {
  id: string;
  ownerId: string;
  courseId: string;
  date: string; // YYYY-MM-DD
  amount: number;
  note: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ScheduleSlot {
  id: string;
  ownerId: string;
  courseId: string;
  dayOfWeek: number; // 1 = Pazartesi .. 7 = Pazar
  startHour: string; // HH:MM
  durationHours: number;
  classroom: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface GradeAnalysisResult {
  minimumRequiredScore: number;
  safeRangeMin: number;
  safeRangeMax: number;
  isAchievable: boolean;
  riskLevel: 'low' | 'medium' | 'high';
  targetSummary: string;
  strategySummary: string;
  examBreakdown: Array<{
    examName: string;
    weight: number;
    suggestedScore: number;
    note: string;
  }>;
  meta?: {
    earnedWeighted: number;
    remainingWeight: number;
  };
}

export const COURSE_COLOR_PRESETS = [
  { name: 'Lagoon', hex: '#4E9A96' },
  { name: 'Soothing Sea', hex: '#BCE3DF' },
  { name: 'Rosy Future', hex: '#F2799B' },
  { name: 'Rose Shadow', hex: '#F4C2D1' },
  { name: 'Clear Tides', hex: '#7ED4EB' },
  { name: 'Pastel Adaçayı', hex: '#A8D8C9' },
  { name: 'Yumuşak Mercan', hex: '#F6B1A8' },
  { name: 'Buz Lavanta', hex: '#C7CEEA' },
  { name: 'Açık Kum', hex: '#F3D9B1' },
  { name: 'Deniz Köpüğü', hex: '#9AD4D6' },
];

export const TURKISH_UNIVERSITIES = [
  'İstanbul Teknik Üniversitesi (İTÜ)',
  'Orta Doğu Teknik Üniversitesi (ODTÜ)',
  'Boğaziçi Üniversitesi',
  'Bilkent Üniversitesi',
  'Hacettepe Üniversitesi',
  'İstanbul Üniversitesi',
  'Ankara Üniversitesi',
  'Yıldız Teknik Üniversitesi (YTÜ)',
  'Ege Üniversitesi',
  'Dokuz Eylül Üniversitesi',
  'Marmara Üniversitesi',
  'Gazi Üniversitesi',
  'Gebze Teknik Üniversitesi',
  'Koç Üniversitesi',
  'Sabancı Üniversitesi',
  'İzmir Yüksek Teknoloji Enstitüsü (İYTE)',
  'Karadeniz Teknik Üniversitesi',
  'Anadolu Üniversitesi',
  'Akdeniz Üniversitesi',
  'Çukurova Üniversitesi',
  'Uludağ Üniversitesi',
  'Selçuk Üniversitesi',
  'Erciyes Üniversitesi',
  'Sakarya Üniversitesi',
  'TOBB Ekonomi ve Teknoloji Üniversitesi',
  'Bahçeşehir Üniversitesi',
  'Özyeğin Üniversitesi',
];

export const TURKISH_DEPARTMENTS = [
  'Bilgisayar Mühendisliği',
  'Elektrik-Elektronik Mühendisliği',
  'Endüstri Mühendisliği',
  'Makine Mühendisliği',
  'İnşaat Mühendisliği',
  'Yazılım Mühendisliği',
  'Tıp',
  'Hukuk',
  'İşletme',
  'İktisat',
  'Mimarlık',
  'Psikoloji',
  'Moleküler Biyoloji ve Genetik',
  'Matematik',
  'Fizik',
  'Kimya Mühendisliği',
  'Uluslararası İlişkiler',
  'Yönetim Bilişim Sistemleri',
  'Diş Hekimliği',
  'Eczacılık',
  'Hemşirelik',
  'İngilizce Öğretmenliği',
];

export const SUGGESTED_COURSES = [
  { code: 'MAT101', name: 'Matematik I (Analiz)', credits: 4, absenceLimit: 12, absenceUnit: 'saat' as AbsenceUnit },
  { code: 'FIZ101', name: 'Genel Fizik I', credits: 4, absenceLimit: 12, absenceUnit: 'saat' as AbsenceUnit },
  { code: 'BIL105', name: 'Programlamaya Giriş', credits: 4, absenceLimit: 10, absenceUnit: 'saat' as AbsenceUnit },
  { code: 'BIL201', name: 'Veri Yapıları ve Algoritmalar', credits: 5, absenceLimit: 12, absenceUnit: 'saat' as AbsenceUnit },
  { code: 'IST202', name: 'Olasılık ve İstatistik', credits: 3, absenceLimit: 8, absenceUnit: 'saat' as AbsenceUnit },
  { code: 'TUR101', name: 'Türk Dili I', credits: 2, absenceLimit: 4, absenceUnit: 'hafta' as AbsenceUnit },
  { code: 'ENG101', name: 'Akademik İngilizce I', credits: 3, absenceLimit: 6, absenceUnit: 'saat' as AbsenceUnit },
  { code: 'HUK102', name: 'Anayasa Hukuku', credits: 4, absenceLimit: 4, absenceUnit: 'hafta' as AbsenceUnit },
  { code: 'ISL204', name: 'Finansal Muhasebe', credits: 4, absenceLimit: 8, absenceUnit: 'saat' as AbsenceUnit },
];

export const ASSESSMENT_PRESETS = [
  'Vize',
  'Final',
  'Quiz',
  'Ders İçi Katılım',
  'Ödev',
  'Proje',
  'Laboratuvar',
  'Sunum',
];

export const SCHEDULE_HOURS = [
  '08:30',
  '09:30',
  '10:30',
  '11:30',
  '12:30',
  '13:30',
  '14:30',
  '15:30',
  '16:30',
  '17:30',
  '18:30',
  '19:30',
  '20:30',
];

export const WEEKDAYS = [
  { id: 1, label: 'Pazartesi', short: 'Pzt' },
  { id: 2, label: 'Salı', short: 'Sal' },
  { id: 3, label: 'Çarşamba', short: 'Çar' },
  { id: 4, label: 'Perşembe', short: 'Per' },
  { id: 5, label: 'Cuma', short: 'Cum' },
  { id: 6, label: 'Cumartesi', short: 'Cmt' },
  { id: 7, label: 'Pazar', short: 'Paz' },
];

export function getContrastTextColor(hexColor: string): string {
  const clean = hexColor.replace('#', '');
  if (clean.length !== 6) return '#1E293B';
  const r = parseInt(clean.substring(0, 2), 16);
  const g = parseInt(clean.substring(2, 4), 16);
  const b = parseInt(clean.substring(4, 6), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.62 ? '#1E293B' : '#FFFFFF';
}

export function getAbsenceUnitLabel(unit: AbsenceUnit): string {
  if (unit === 'saat') return 'Saat';
  if (unit === 'gun') return 'Gün';
  return 'Hafta';
}
