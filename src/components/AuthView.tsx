import React, { useState } from 'react';
import { Mail, Lock, User as UserIcon, ArrowRight, AlertCircle, CheckCircle2, RefreshCw, LogOut } from 'lucide-react';
import {
  auth,
  googleProvider,
  appleProvider,
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendEmailVerification,
  updateProfile,
  signOut,
} from '../firebase';
import type { User } from 'firebase/auth';

interface AuthViewProps {
  unverifiedUser: User | null;
  onRefreshVerification: () => Promise<void>;
}

export function AuthView({ unverifiedUser, onRefreshVerification }: AuthViewProps) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const [imageFailed, setImageFailed] = useState(false);

  const mapAuthError = (err: unknown): string => {
    const code = (err as { code?: string })?.code || '';
    switch (code) {
      case 'auth/invalid-credential':
      case 'auth/wrong-password':
      case 'auth/user-not-found':
        return 'E-posta adresi veya şifre hatalı. Lütfen bilgilerinizi kontrol edin.';
      case 'auth/email-already-in-use':
        return 'Bu e-posta adresi ile daha önce hesap oluşturulmuş. Giriş yapmayı deneyin.';
      case 'auth/weak-password':
        return 'Şifreniz en az 6 karakter uzunluğunda olmalıdır.';
      case 'auth/invalid-email':
        return 'Lütfen geçerli bir e-posta adresi girin.';
      case 'auth/popup-closed-by-user':
        return 'Giriş penceresi kapatıldı. İşlemi tamamlamak için tekrar deneyin.';
      case 'auth/operation-not-allowed':
      case 'auth/configuration-not-found':
        return 'Bu giriş yöntemi henüz Firebase Console üzerinden etkinleştirilmemiş. Lütfen Firebase Console > Authentication > Sign-in method bölümünden ilgili sağlayıcıyı etkinleştirin veya Google ile Giriş Yap seçeneğini kullanın.';
      case 'auth/too-many-requests':
        return 'Çok fazla deneme yapıldı. Lütfen biraz bekleyip tekrar deneyin.';
      default:
        return (err as Error)?.message || 'Giriş sırasında bir hata oluştu.';
    }
  };

  const handleEmailAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);
    setLoading(true);
    try {
      if (mode === 'register') {
        if (!displayName.trim()) {
          setErrorMsg('Lütfen adınızı ve soyadınızı girin.');
          setLoading(false);
          return;
        }
        const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
        await updateProfile(cred.user, { displayName: displayName.trim() });
        await sendEmailVerification(cred.user);
        setInfoMsg('Hesabınız oluşturuldu! E-posta adresinize doğrulama bağlantısı gönderildi.');
      } else {
        await signInWithEmailAndPassword(auth, email.trim(), password);
      }
    } catch (err) {
      setErrorMsg(mapAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleLogin = async () => {
    setErrorMsg(null);
    setInfoMsg(null);
    setLoading(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setErrorMsg(mapAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleAppleLogin = async () => {
    setErrorMsg(null);
    setInfoMsg(null);
    setLoading(true);
    try {
      await signInWithPopup(auth, appleProvider);
    } catch (err) {
      setErrorMsg(mapAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleResendVerification = async () => {
    if (!unverifiedUser) return;
    setErrorMsg(null);
    setInfoMsg(null);
    setLoading(true);
    try {
      await sendEmailVerification(unverifiedUser);
      setInfoMsg('Doğrulama e-postası tekrar gönderildi. Gelen kutunuzu ve gereksiz klasörünü kontrol edin.');
    } catch (err) {
      setErrorMsg(mapAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F7FAFA] flex flex-col lg:flex-row">
      {/* Sol Bölüm: Görsel ve Akademik Tanıtım */}
      <div className="lg:w-[52%] p-6 sm:p-10 lg:p-14 flex flex-col justify-between bg-white border-b lg:border-b-0 lg:border-r border-[#BCE3DF]">
        <div className="flex items-center justify-between">
          <span className="font-display text-2xl font-bold tracking-tight text-[#1E293B]">
            Kampüs<span className="text-[#4E9A96]">Pusula</span>
          </span>
          <span className="text-xs font-medium text-slate-500">Üniversite Öğrenci Asistanı</span>
        </div>

        <div className="my-8 lg:my-10 space-y-6">
          <div className="max-w-xl space-y-3">
            <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#1E293B] leading-tight [text-wrap:balance]">
              Ders programını, devamsızlık hakkını ve hedef puanını tek yerde yönet.
            </h1>
            <p className="text-base text-slate-600 leading-relaxed">
              Alttan derslerin dahil tüm derslerini tanımla, devamsızlık sınırına yaklaşmadan uyarı al ve yapay zeka destekli çan analiziyle sınavlardan kaç alman gerektiğini gör.
            </p>
          </div>

          <div className="relative overflow-hidden rounded-2xl border border-[#BCE3DF] bg-[#F7FAFA] aspect-[4/3] max-h-[420px] w-full">
            {!imageFailed ? (
              <img
                src="/src/assets/images/auth_campus_study_1796644422455.jpg"
                alt="Üniversite çalışma ortamı"
                referrerPolicy="no-referrer"
                onError={() => setImageFailed(true)}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center p-8 bg-gradient-to-br from-[#BCE3DF]/40 via-[#F7FAFA] to-[#F4C2D1]/40 text-center">
                <span className="font-display text-xl font-bold text-[#4E9A96]">KampüsPusula</span>
                <p className="text-sm text-slate-600 mt-1">Akademik Takvim, Program ve Not Planlayıcı</p>
              </div>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-4 border-t border-slate-100 text-sm">
          <div>
            <p className="font-semibold text-[#1E293B]">Etkileşimli Takvim</p>
            <p className="text-xs text-slate-500 mt-0.5">Kritik devamsızlık eşiklerinde anlık uyarılar</p>
          </div>
          <div>
            <p className="font-semibold text-[#1E293B]">Esnek Ders Programı</p>
            <p className="text-xs text-slate-500 mt-0.5">Hafta sonu seçeneği ve renk kodlaması</p>
          </div>
          <div>
            <p className="font-semibold text-[#1E293B]">AI Hedef Analizi</p>
            <p className="text-xs text-slate-500 mt-0.5">Çan ve katalog sistemine göre güvenli puan aralığı</p>
          </div>
        </div>
      </div>

      {/* Sağ Bölüm: Kimlik Doğrulama Kartı */}
      <div className="lg:w-[48%] flex items-center justify-center p-6 sm:p-10 lg:p-14">
        <div className="w-full max-w-md bg-white border border-[#BCE3DF] rounded-2xl p-7 sm:p-8 shadow-sm">
          {unverifiedUser ? (
            <div className="space-y-5">
              <div className="w-12 h-12 rounded-xl bg-[#7ED4EB]/25 text-[#4E9A96] flex items-center justify-center">
                <Mail className="w-6 h-6" />
              </div>
              <div>
                <h2 className="font-display text-2xl font-bold text-[#1E293B]">
                  E-postanı Doğrula
                </h2>
                <p className="text-sm text-slate-600 mt-2 leading-relaxed">
                  Güvenli veri erişimi için <strong className="text-[#1E293B]">{unverifiedUser.email}</strong> adresine gönderilen doğrulama bağlantısına tıklaman gerekiyor.
                </p>
              </div>

              {errorMsg && (
                <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-[#F4C2D1]/35 border border-[#F2799B]/40 text-sm text-[#1E293B]">
                  <AlertCircle className="w-4 h-4 text-[#F2799B] shrink-0 mt-0.5" />
                  <span>{errorMsg}</span>
                </div>
              )}
              {infoMsg && (
                <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-[#BCE3DF]/40 border border-[#4E9A96]/30 text-sm text-[#1E293B]">
                  <CheckCircle2 className="w-4 h-4 text-[#4E9A96] shrink-0 mt-0.5" />
                  <span>{infoMsg}</span>
                </div>
              )}

              <div className="space-y-2.5">
                <button
                  type="button"
                  disabled={loading}
                  onClick={async () => {
                    setLoading(true);
                    await onRefreshVerification();
                    setLoading(false);
                  }}
                  className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-[#4E9A96] hover:bg-[#3f827f] text-white font-semibold text-sm transition-colors cursor-pointer disabled:opacity-60"
                >
                  <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
                  Doğrulamayı Kontrol Et
                </button>
                <button
                  type="button"
                  disabled={loading}
                  onClick={handleResendVerification}
                  className="w-full py-2.5 px-4 rounded-xl bg-[#F7FAFA] hover:bg-[#BCE3DF]/40 border border-[#BCE3DF] text-[#1E293B] font-medium text-sm transition-colors cursor-pointer"
                >
                  Doğrulama E-postasını Tekrar Gönder
                </button>
                <button
                  type="button"
                  onClick={() => signOut(auth)}
                  className="w-full flex items-center justify-center gap-2 py-2 px-4 text-xs font-medium text-slate-500 hover:text-[#1E293B] transition-colors cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Farklı Bir Hesapla Giriş Yap
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-6">
              <div>
                <h2 className="font-display text-2xl font-bold text-[#1E293B]">
                  {mode === 'login' ? 'Hesabına Giriş Yap' : 'Yeni Hesap Oluştur'}
                </h2>
                <p className="text-sm text-slate-500 mt-1">
                  {mode === 'login'
                    ? 'Akademik paneline erişmek için giriş yöntemini seç.'
                    : 'Derslerini ve devamsızlık haklarını takip etmeye başla.'}
                </p>
              </div>

              {/* Sekme Anahtarı */}
              <div className="grid grid-cols-2 p-1 bg-[#F7FAFA] border border-[#BCE3DF] rounded-xl">
                <button
                  type="button"
                  onClick={() => {
                    setMode('login');
                    setErrorMsg(null);
                    setInfoMsg(null);
                  }}
                  className={`py-2 text-sm font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                    mode === 'login'
                      ? 'bg-[#4E9A96] text-white shadow-xs'
                      : 'text-slate-600 hover:text-[#1E293B]'
                  }`}
                >
                  Giriş Yap
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode('register');
                    setErrorMsg(null);
                    setInfoMsg(null);
                  }}
                  className={`py-2 text-sm font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                    mode === 'register'
                      ? 'bg-[#4E9A96] text-white shadow-xs'
                      : 'text-slate-600 hover:text-[#1E293B]'
                  }`}
                >
                  Kayıt Ol
                </button>
              </div>

              {errorMsg && (
                <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-[#F4C2D1]/35 border border-[#F2799B]/50 text-sm text-[#1E293B]">
                  <AlertCircle className="w-4 h-4 text-[#F2799B] shrink-0 mt-0.5" />
                  <span>{errorMsg}</span>
                </div>
              )}

              {infoMsg && (
                <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-[#BCE3DF]/40 border border-[#4E9A96]/40 text-sm text-[#1E293B]">
                  <CheckCircle2 className="w-4 h-4 text-[#4E9A96] shrink-0 mt-0.5" />
                  <span>{infoMsg}</span>
                </div>
              )}

              {/* Hızlı Giriş: Google ve Apple */}
              <div className="space-y-2.5">
                <button
                  type="button"
                  disabled={loading}
                  onClick={handleGoogleLogin}
                  className="w-full flex items-center justify-center gap-3 py-2.5 px-4 rounded-xl bg-white hover:bg-[#F7FAFA] border border-slate-300 text-[#1E293B] font-semibold text-sm transition-colors cursor-pointer disabled:opacity-60"
                >
                  <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      fill="#4285F4"
                      d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                    />
                  </svg>
                  Google ile Giriş Yap
                </button>

                <button
                  type="button"
                  disabled={loading}
                  onClick={handleAppleLogin}
                  className="w-full flex items-center justify-center gap-3 py-2.5 px-4 rounded-xl bg-[#1E293B] hover:bg-slate-800 text-white font-semibold text-sm transition-colors cursor-pointer disabled:opacity-60"
                >
                  <svg className="w-4 h-4 shrink-0 fill-current" viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M16.365 1.43c0 1.14-.493 2.27-1.177 3.08-.744.9-1.99 1.57-2.987 1.57-.12 0-.23-.02-.3-.03-.01-.06-.04-.22-.04-.39 0-1.15.572-2.27 1.206-2.98.804-.94 2.142-1.64 3.248-1.68.03.13.05.28.05.43Zm4.565 15.71c-.03.07-.463 1.58-1.518 3.12-.945 1.34-1.94 2.71-3.43 2.71-1.517 0-1.9-.88-3.63-.88-1.698 0-2.302.91-3.67.91-1.377 0-2.332-1.26-3.428-2.8-1.287-1.82-2.323-4.63-2.323-7.28 0-4.28 2.797-6.55 5.552-6.55 1.448 0 2.675.95 3.6.95.865 0 2.222-1.01 3.902-1.01.613 0 2.886.06 4.374 2.19-.13.09-2.383 1.37-2.383 4.19 0 3.26 2.854 4.42 2.955 4.45Z" />
                  </svg>
                  Apple ile Giriş Yap
                </button>
              </div>

              <div className="relative flex items-center py-1">
                <div className="flex-grow border-t border-slate-200" />
                <span className="shrink-0 mx-3 text-xs text-slate-400">veya e-posta ile</span>
                <div className="flex-grow border-t border-slate-200" />
              </div>

              <form onSubmit={handleEmailAuth} className="space-y-4">
                {mode === 'register' && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Ad Soyad
                    </label>
                    <div className="relative">
                      <UserIcon className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        required
                        value={displayName}
                        onChange={(e) => setDisplayName(e.target.value)}
                        placeholder="Örn. Zeynep Yılmaz"
                        className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 bg-[#F7FAFA] text-sm text-[#1E293B] focus:outline-none focus:border-[#4E9A96] focus:bg-white transition-colors"
                      />
                    </div>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    E-posta Adresi
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="ornek@universite.edu.tr"
                      className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 bg-[#F7FAFA] text-sm text-[#1E293B] focus:outline-none focus:border-[#4E9A96] focus:bg-white transition-colors"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Şifre
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="En az 6 karakter"
                      className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 bg-[#F7FAFA] text-sm text-[#1E293B] focus:outline-none focus:border-[#4E9A96] focus:bg-white transition-colors"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-[#4E9A96] hover:bg-[#3f827f] text-white font-semibold text-sm transition-colors cursor-pointer disabled:opacity-60"
                >
                  {loading
                    ? 'İşlem yapılıyor...'
                    : mode === 'login'
                      ? 'E-posta ile Giriş Yap'
                      : 'Hesap Oluştur'}
                  <ArrowRight className="w-4 h-4" />
                </button>
              </form>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
