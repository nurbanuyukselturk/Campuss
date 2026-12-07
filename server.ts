import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

interface AssessmentInput {
  name: string;
  weight: number;
  score: number | null;
  type: string;
}

interface GradeAnalysisBody {
  courseName: string;
  courseCode?: string;
  credits?: number;
  assessments: AssessmentInput[];
  targetMode: 'letter' | 'gpa' | 'pass';
  targetValue: string;
  currentGpa?: string;
  totalCompletedCredits?: string;
  gradingSystem?: string;
  classAverage?: string;
  standardDeviation?: string;
  gradingTableText?: string;
  gradingTableImage?: {
    mimeType: string;
    data: string;
  } | null;
}

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY tanımlı değil.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '10mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.post('/api/grade-analysis', async (req, res) => {
    try {
      const body = req.body as GradeAnalysisBody;
      if (!body || !body.courseName || !Array.isArray(body.assessments)) {
        res.status(400).json({ error: 'Geçersiz ders veya değerlendirme verisi.' });
        return;
      }

      const totalWeight = body.assessments.reduce((sum, item) => sum + Number(item.weight || 0), 0);
      if (Math.abs(totalWeight - 100) > 0.01) {
        res.status(400).json({
          error: `Ağırlık oranlarının toplamı %100 olmalıdır (Mevcut toplam: %${totalWeight}).`,
        });
        return;
      }

      const completed = body.assessments.filter((a) => a.score !== null && a.score !== undefined && !Number.isNaN(Number(a.score)));
      const remaining = body.assessments.filter((a) => a.score === null || a.score === undefined || Number.isNaN(Number(a.score)));

      const earnedWeighted = completed.reduce(
        (sum, item) => sum + (Number(item.score) * Number(item.weight)) / 100,
        0
      );
      const remainingWeight = remaining.reduce((sum, item) => sum + Number(item.weight), 0);

      const ai = getGeminiClient();

      const promptText = `
Sen Türk üniversitelerindeki bağıl değerlendirme (çan eğrisi), katalog not sistemi ve GPA hesaplamalarında uzman bir akademik danışmansın.
Öğrencinin ders verilerini analiz ederek **tamamen Türkçe**, gerçekçi ve öğrenciyi mağdur etmeyecek **güvenli hedef puan aralığı** üret.

DERS BİLGİLERİ:
- Ders: ${body.courseCode ? `${body.courseCode} - ` : ''}${body.courseName} (Kredi/AKTS: ${body.credits ?? 'Belirtilmedi'})
- Girilmiş Notlar: ${completed.length > 0 ? completed.map((a) => `${a.name} (%${a.weight}): ${a.score}/100`).join(', ') : 'Henüz not girilmedi'}
- Bekleyen / Girilmemiş Değerlendirmeler: ${remaining.length > 0 ? remaining.map((a) => `${a.name} (%${a.weight})`).join(', ') : 'Tüm değerlendirmeler girilmiş'}
- Şu Ana Kadar Kazanılan Ağırlıklı Puan: ${earnedWeighted.toFixed(2)} / 100 (Kalan ağırlık: %${remainingWeight})

HEDEF:
- Hedef Türü: ${body.targetMode === 'letter' ? 'Harf Notu Hedefi' : body.targetMode === 'gpa' ? 'Dönem/Genel Ortalama (GPA) Hedefi' : 'Dersten Kalmamak / Geçmek'}
- Hedef Değer: ${body.targetValue}
${body.currentGpa ? `- Mevcut Ortalama (GPA): ${body.currentGpa}` : ''}
${body.totalCompletedCredits ? `- Mevcut Kredi Toplamı: ${body.totalCompletedCredits}` : ''}

ÜNİVERSİTE & SINIF BAĞLAMI (OPSİYONEL VERİLER):
- Değerlendirme Sistemi: ${body.gradingSystem || 'Belirtilmedi (Standart Türk üniversitesi çan/katalog varsayımı kullan)'}
- Sınıf Ortalaması: ${body.classAverage ? body.classAverage : 'Girilmedi'}
- Standart Sapma: ${body.standardDeviation ? body.standardDeviation : 'Girilmedi'}
- Harf Notu / Katalog Aralık Tablosu (Metin): ${body.gradingTableText ? body.gradingTableText : 'Girilmedi'}
${body.gradingTableImage ? '- Kullanıcı ek olarak üniversitesinin harf notu/katalog tablosunun görselini yükledi. Görseldeki harf aralıklarını veya T-skoru/bağıl eşikleri mutlaka dikkate al!' : ''}

ANALİZ KURALLARI:
1. Eğer kalan sınav yoksa (kalan ağırlık 0), mevcut final puanını baz alarak durumu özetle ve minimumRequiredScore ile safeRangeMin/Max değerlerini mevcut ortalamaya veya hedef farkına göre net ifade et.
2. Kalan değerlendirmeler varsa, hedeflenen harf notu veya geçme eşiği için gereken ham ağırlıklı ortalamayı hesapla.
3. Bağıl değerlendirme (çan eğrisi) veya standart sapma riskini dikkate alarak tek bir sınır puan yerine mutlaka:
   - minimumRequiredScore: Matematiksel olarak minimum alınması gereken puan (0-100 arası, ulaşılamıyorsa 100 üstü teorik değeri değil, gerçekçi durumu belirtip isAchievable: false yap ve minimumRequiredScore olarak teorik gereken puanı yaz).
   - safeRangeMin & safeRangeMax: Çan oynaması, sınıf ortalaması belirsizliği veya küsurat sapmalarına karşı güvenli tampon içeren puan aralığı (örn: 74 - 79 arası; 0-100 sınırında tut).
4. examBreakdown dizisinde yalnızca henüz notu girilmemiş (bekleyen) değerlendirmeler için önerilen puanları ve kısa notları listele.
5. Tüm metinler akıcı, destekleyici ve net Türkçe olsun.
`.trim();

      const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [];
      if (body.gradingTableImage?.data && body.gradingTableImage?.mimeType) {
        parts.push({
          inlineData: {
            mimeType: body.gradingTableImage.mimeType,
            data: body.gradingTableImage.data,
          },
        });
      }
      parts.push({ text: promptText });

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: { parts },
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.MEDIUM },
          systemInstruction:
            'Sen üniversite öğrencilerine not ve çan eğrisi analizi yapan uzman bir akademik asistansın. Yalnızca istenen JSON şemasına uygun ve Türkçe yanıt ver.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              minimumRequiredScore: {
                type: Type.NUMBER,
                description: 'Kalan sınavlardan alınması gereken matematiksel minimum puan (0-100 ölçeğinde).',
              },
              safeRangeMin: {
                type: Type.NUMBER,
                description: 'Çan ve standart sapma riskine karşı güvenli hedef aralığının alt sınırı.',
              },
              safeRangeMax: {
                type: Type.NUMBER,
                description: 'Çan ve standart sapma riskine karşı güvenli hedef aralığının üst sınırı.',
              },
              isAchievable: {
                type: Type.BOOLEAN,
                description: 'Hedefin kalan sınavlarla 100 üzerinden ulaşılabilir olup olmadığı.',
              },
              riskLevel: {
                type: Type.STRING,
                enum: ['low', 'medium', 'high'],
                description: 'Hedefe ulaşma zorluk/risk seviyesi.',
              },
              targetSummary: {
                type: Type.STRING,
                description: 'Kısa ve net Türkçe hedef durumu özeti (1-2 cümle).',
              },
              strategySummary: {
                type: Type.STRING,
                description: 'Çan eğrisi, sınıf ortalaması, katalog aralıkları ve çalışma stratejisi hakkında 2-4 cümlelik Türkçe değerlendirme.',
              },
              examBreakdown: {
                type: Type.ARRAY,
                description: 'Henüz girilmemiş her bir sınav/değerlendirme için önerilen puan dağılımı.',
                items: {
                  type: Type.OBJECT,
                  properties: {
                    examName: { type: Type.STRING },
                    weight: { type: Type.NUMBER },
                    suggestedScore: { type: Type.NUMBER },
                    note: { type: Type.STRING },
                  },
                },
              },
            },
            required: [
              'minimumRequiredScore',
              'safeRangeMin',
              'safeRangeMax',
              'isAchievable',
              'riskLevel',
              'targetSummary',
              'strategySummary',
              'examBreakdown',
            ],
          },
        },
      });

      const rawText = (response.text ?? '{}').trim();
      const parsed = JSON.parse(rawText);
      res.json({
        ...parsed,
        meta: {
          earnedWeighted: Number(earnedWeighted.toFixed(2)),
          remainingWeight: Number(remainingWeight.toFixed(2)),
        },
      });
    } catch (error) {
      console.error('Gemini grade-analysis error:', error);
      const message =
        error instanceof Error
          ? error.message
          : 'Yapay zeka analizi sırasında beklenmeyen bir hata oluştu.';
      res.status(500).json({ error: message });
    }
  });

  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build bulunamadı.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`KampüsPusula server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Server failed to start:', err);
  process.exit(1);
});
