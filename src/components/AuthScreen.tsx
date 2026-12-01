import React, { useState, useEffect, useRef } from 'react';
import {
  WalletCards,
  Lock,
  User as UserIcon,
  Mail,
  AtSign,
  ArrowRight,
  AlertCircle,
  CheckCircle2,
  KeyRound,
  Sun,
  Moon,
  Info,
  ShieldCheck,
  Loader2,
  RefreshCw,
  FileText,
  BarChart3,
  Sparkles,
} from 'lucide-react';
import { auth } from '../lib/firebase';
import { User } from '../types';
import {
  AuthActionResult,
  checkAdminAuthConfigured,
  completeCloudProfileSetup,
  loginWithEmailOrHintCloud,
  loginWithGoogleCloud,
  logoutCloud,
  registerAdminWithEmailCloud,
  registerWithEmailCloud,
  reloadAndCheckVerification,
  resendVerificationEmailCloud,
  sendPasswordResetCloud,
} from '../utils/auth';
import { InteractiveBackgroundCanvas } from './InteractiveBackgroundCanvas';

interface AuthScreenProps {
  onLoginSuccess: (user: User) => void;
  initialStep?: 'login' | 'setup-username' | 'verify-email';
  pendingEmail?: string;
  suggestedUsername?: string;
  suggestedName?: string;
  theme?: 'dark' | 'light';
  onToggleTheme?: () => void;
}

export const AuthScreen: React.FC<AuthScreenProps> = ({
  onLoginSuccess,
  initialStep = 'login',
  pendingEmail = '',
  suggestedUsername = '',
  suggestedName = '',
  theme = 'dark',
  onToggleTheme,
}) => {
  const isDark = theme === 'dark';
  const [view, setView] = useState<
    'login' | 'register' | 'forgot' | 'setup-username' | 'verify-email' | 'admin-login' | 'admin-activate'
  >(initialStep);

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState(suggestedName);
  const [username, setUsername] = useState(suggestedUsername);
  const [email, setEmail] = useState(pendingEmail);
  const [verifyEmailAddr, setVerifyEmailAddr] = useState(pendingEmail);

  const [isBusy, setIsBusy] = useState(false);
  const [adminConfigured, setAdminConfigured] = useState<boolean | null>(null);
  const didAutoPromptAdminSetup = useRef(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    if (initialStep === 'setup-username') {
      setView('setup-username');
      if (suggestedUsername && !username) setUsername(suggestedUsername);
      if (suggestedName && !name) setName(suggestedName);
    } else if (initialStep === 'verify-email') {
      setView('verify-email');
      if (pendingEmail) setVerifyEmailAddr(pendingEmail);
    }
  }, [initialStep, pendingEmail, suggestedUsername, suggestedName]);

  useEffect(() => {
    if (view === 'admin-login' || view === 'admin-activate') {
      let active = true;
      checkAdminAuthConfigured().then((configured) => {
        if (!active) return;
        setAdminConfigured(configured);
        if (!configured && view === 'admin-login' && !didAutoPromptAdminSetup.current) {
          didAutoPromptAdminSetup.current = true;
          setName((prev) => prev || 'Administrator');
          setIdentifier((prev) => prev || 'admin');
          setView('admin-activate');
        }
      });
      return () => {
        active = false;
      };
    }
    didAutoPromptAdminSetup.current = false;
  }, [view]);

  const resetMessages = () => {
    setErrorMsg(null);
    setSuccessMsg(null);
  };

  const handleAuthResult = (res: AuthActionResult) => {
    if (res.success && res.user) {
      onLoginSuccess(res.user);
      return;
    }
    if (res.needsEmailVerification) {
      setVerifyEmailAddr(res.email || email || identifier);
      setView('verify-email');
      if (res.error) setErrorMsg(res.error);
      return;
    }
    if (res.needsUsernameSetup) {
      setUsername(res.suggestedUsername || '');
      setName(res.suggestedName || '');
      setEmail(res.email || '');
      setView('setup-username');
      return;
    }
    setErrorMsg(res.error || 'Autentikasi gagal. Silakan coba lagi.');
  };

  const handleLogin = async (e: React.FormEvent, asAdmin = false) => {
    e.preventDefault();
    resetMessages();

    if (!identifier.trim() || !password) {
      setErrorMsg('Email dan kata sandi wajib diisi.');
      return;
    }

    setIsBusy(true);
    try {
      const res = await loginWithEmailOrHintCloud(identifier.trim(), password, asAdmin);
      handleAuthResult(res);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Gagal melakukan proses login.');
    } finally {
      setIsBusy(false);
    }
  };

  const handleGoogleLogin = async (asAdmin = false) => {
    resetMessages();
    setIsBusy(true);
    try {
      const res = await loginWithGoogleCloud(asAdmin);
      handleAuthResult(res);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Gagal masuk dengan akun Google.');
    } finally {
      setIsBusy(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    resetMessages();

    if (!name.trim() || !email.trim() || !password) {
      setErrorMsg('Nama lengkap, alamat email, dan kata sandi wajib diisi.');
      return;
    }

    setIsBusy(true);
    try {
      const res = await registerWithEmailCloud(name, email, password);
      if (res.needsEmailVerification) {
        setVerifyEmailAddr(res.email || email.trim().toLowerCase());
        setView('verify-email');
        setSuccessMsg(
          'Akun dibuat! Link verifikasi telah dikirim ke email Anda. Cek kotak masuk atau folder spam.'
        );
        return;
      }
      handleAuthResult(res);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Gagal mendaftarkan akun.');
    } finally {
      setIsBusy(false);
    }
  };

  const handleActivateAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    resetMessages();

    const adminId = (identifier || 'admin').trim();
    if (!adminId || !password) {
      setErrorMsg('Username atau email Administrator dan kata sandi wajib diisi.');
      return;
    }

    setIsBusy(true);
    try {
      const res = await registerAdminWithEmailCloud(name || 'Administrator', adminId, password);
      if (res.needsEmailVerification) {
        setVerifyEmailAddr(res.email || adminId.toLowerCase());
        setView('verify-email');
        setSuccessMsg(
          'Akun Administrator dibuat! Link verifikasi telah dikirim ke email Administrator. Klik link verifikasi di kotak masuk atau spam.'
        );
        return;
      }
      handleAuthResult(res);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Gagal mengaktifkan akun Administrator.');
    } finally {
      setIsBusy(false);
    }
  };

  const handleCompleteUsernameSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    resetMessages();

    const fbUser = auth.currentUser;
    if (!fbUser) {
      setErrorMsg('Sesi login berakhir. Silakan masuk kembali.');
      setView('login');
      return;
    }

    setIsBusy(true);
    try {
      const res = await completeCloudProfileSetup(fbUser, username, name);
      if (res.success && res.user) {
        onLoginSuccess(res.user);
      } else {
        setErrorMsg(res.error || 'Gagal menyimpan username.');
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Gagal menyimpan username.');
    } finally {
      setIsBusy(false);
    }
  };

  const handleCheckVerification = async () => {
    resetMessages();
    setIsBusy(true);
    try {
      const res = await reloadAndCheckVerification();
      handleAuthResult(res);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Gagal memeriksa status verifikasi.');
    } finally {
      setIsBusy(false);
    }
  };

  const handleResendVerification = async () => {
    resetMessages();
    setIsBusy(true);
    try {
      const res = await resendVerificationEmailCloud();
      if (res.success) {
        setSuccessMsg('Email verifikasi baru telah dikirim. Silakan cek kotak masuk/spam Anda.');
      } else {
        setErrorMsg(res.error || 'Gagal mengirim ulang email verifikasi.');
      }
    } finally {
      setIsBusy(false);
    }
  };

  const handleForgotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    resetMessages();
    setIsBusy(true);
    try {
      const res = await sendPasswordResetCloud(identifier);
      if (res.success) {
        setSuccessMsg(
          'Link reset kata sandi telah dikirim ke email Anda. Periksa kotak masuk atau folder spam, lalu login kembali dengan kata sandi baru.'
        );
      } else {
        setErrorMsg(res.error || 'Gagal mengirim email reset kata sandi.');
      }
    } finally {
      setIsBusy(false);
    }
  };

  const handleCancelPendingAuth = async () => {
    resetMessages();
    await logoutCloud();
    setView('login');
  };

  const inputClass = isDark
    ? 'w-full border rounded-lg pl-9 pr-3.5 py-2.5 text-xs sm:text-sm focus:outline-none transition-colors bg-[#091712] border-[#234034] text-[#ECFDF5] placeholder:text-[#94B8A8]/55 focus:border-[#10B981] focus:ring-2 focus:ring-[#10B981]/20'
    : 'w-full border rounded-lg pl-9 pr-3.5 py-2.5 text-xs sm:text-sm focus:outline-none transition-colors bg-[#FAF8FD] border-[#DFD7EB] text-[#1E1926] placeholder:text-[#635A73]/65 focus:bg-white focus:border-[#7C3AED] focus:ring-2 focus:ring-[#7C3AED]/15';

  const primaryBtnClass = isDark
    ? 'w-full py-2.5 px-4 rounded-lg bg-[#10B981] hover:bg-[#059669] disabled:opacity-60 text-[#041F15] font-bold text-xs sm:text-sm transition-colors duration-200 flex items-center justify-center gap-2 group cursor-pointer active:scale-[0.99]'
    : 'w-full py-2.5 px-4 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] disabled:opacity-60 text-white font-bold text-xs sm:text-sm transition-colors duration-200 flex items-center justify-center gap-2 group cursor-pointer active:scale-[0.99]';

  const secondaryBtnClass = isDark
    ? 'w-full py-2.5 px-4 rounded-lg bg-[#182E25] hover:bg-[#234034] disabled:opacity-60 border border-[#234034] text-[#ECFDF5] font-bold text-xs sm:text-sm transition-colors duration-200 flex items-center justify-center gap-2 cursor-pointer active:scale-[0.99]'
    : 'w-full py-2.5 px-4 rounded-lg bg-white hover:bg-[#FAF8FD] disabled:opacity-60 border border-[#DFD7EB] text-[#1E1926] font-bold text-xs sm:text-sm transition-colors duration-200 flex items-center justify-center gap-2 cursor-pointer active:scale-[0.99]';

  const labelClass = `text-xs font-semibold ${isDark ? 'text-[#ECFDF5]' : 'text-[#1E1926]'}`;
  const iconClass = `w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 ${
    isDark ? 'text-[#34D399]' : 'text-[#7C3AED]'
  }`;

  return (
    <div
      className={`min-h-screen relative flex flex-col justify-center items-center px-4 py-8 sm:py-12 transition-colors duration-300 ${
        isDark ? 'bg-[#091712] text-[#ECFDF5]' : 'bg-[#F5F2FA] text-[#1E1926]'
      }`}
    >
      <InteractiveBackgroundCanvas theme={theme} intensity="subtle" />

      {onToggleTheme && (
        <div className="absolute top-4 right-4 z-20">
          <button
            type="button"
            onClick={onToggleTheme}
            className={`min-h-[38px] inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold border transition-colors duration-200 cursor-pointer ${
              isDark
                ? 'bg-[#12241D] border-[#234034] hover:bg-[#182E25] text-[#ECFDF5]'
                : 'bg-white border-[#DFD7EB] hover:bg-[#FAF8FD] text-[#1E1926]'
            }`}
            title={isDark ? 'Ganti ke Mode Terang' : 'Ganti ke Mode Gelap'}
          >
            {isDark ? (
              <>
                <Sun className="w-4 h-4 text-amber-400" />
                <span className="font-bold">Mode Terang</span>
              </>
            ) : (
              <>
                <Moon className="w-4 h-4 text-[#7C3AED]" />
                <span className="font-bold">Mode Gelap</span>
              </>
            )}
          </button>
        </div>
      )}

      {/* Asymmetric Desktop Bento Auth Shell */}
      <div className="w-full max-w-4xl relative z-10 my-auto grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Left Asymmetric Overview Bento Block (Desktop) */}
        <div
          className={`hidden lg:flex lg:col-span-5 flex-col justify-between rounded-xl border p-6 transition-colors duration-300 ${
            isDark
              ? 'bg-[#12241D] border-[#234034] text-[#ECFDF5] fintech-card-dark'
              : 'bg-white border-[#DFD7EB] text-[#1E1926] fintech-card-light'
          }`}
        >
          <div className="space-y-6">
            <div className="flex items-center gap-3">
              <div
                className={`w-11 h-11 rounded-lg flex items-center justify-center shrink-0 ${
                  isDark ? 'bg-[#10B981] text-[#041F15]' : 'bg-[#7C3AED] text-white'
                }`}
              >
                <WalletCards className="w-6 h-6" />
              </div>
              <div>
                <h1 className={`text-xl font-extrabold tracking-tight leading-tight ${isDark ? 'text-[#ECFDF5]' : 'text-[#1E1926]'}`}>
                  Catat<span className={isDark ? 'text-[#34D399]' : 'text-[#7C3AED]'}>Pengeluaran</span>
                </h1>
                <p className={`text-xs font-medium ${isDark ? 'text-[#94B8A8]' : 'text-[#635A73]'}`}>
                  Pencatat Pengeluaran Santai
                </p>
              </div>
            </div>

            <div className="space-y-2">
              <h2 className={`text-base font-bold leading-snug ${isDark ? 'text-[#ECFDF5]' : 'text-[#1E1926]'}`}>
                Catatan harian rapi dalam hitungan detik.
              </h2>
              <p className={`text-xs leading-relaxed ${isDark ? 'text-[#94B8A8]' : 'text-[#635A73]'}`}>
                Tulis pengeluaran dengan bahasa sehari-hari dan pantau ringkasan kategori, tren harian, serta batas anggaran Anda.
              </p>
            </div>

            {/* Tiered Feature Highlights */}
            <div className="space-y-2.5">
              <div
                className={`p-3.5 rounded-lg border flex items-start gap-3 ${
                  isDark ? 'bg-[#182E25] border-[#234034]' : 'bg-[#FAF8FD] border-[#DFD7EB]'
                }`}
              >
                <Sparkles className={`w-4 h-4 shrink-0 mt-0.5 ${isDark ? 'text-[#34D399]' : 'text-[#7C3AED]'}`} />
                <div>
                  <div className={`text-xs font-bold ${isDark ? 'text-[#ECFDF5]' : 'text-[#1E1926]'}`}>
                    Ekstrak Kalimat Santai
                  </div>
                  <div className={`text-[11px] leading-snug mt-0.5 ${isDark ? 'text-[#94B8A8]' : 'text-[#635A73]'}`}>
                    Langsung terurai menjadi tanggal, kategori, dan nominal IDR terstruktur.
                  </div>
                </div>
              </div>

              <div
                className={`p-3.5 rounded-lg border flex items-start gap-3 ${
                  isDark ? 'bg-[#182E25] border-[#234034]' : 'bg-[#FAF8FD] border-[#DFD7EB]'
                }`}
              >
                <BarChart3 className={`w-4 h-4 shrink-0 mt-0.5 ${isDark ? 'text-[#34D399]' : 'text-[#7C3AED]'}`} />
                <div>
                  <div className={`text-xs font-bold ${isDark ? 'text-[#ECFDF5]' : 'text-[#1E1926]'}`}>
                    Ringkasan &amp; Plafon Anggaran
                  </div>
                  <div className={`text-[11px] leading-snug mt-0.5 ${isDark ? 'text-[#94B8A8]' : 'text-[#635A73]'}`}>
                    Lihat grafik pengeluaran harian dan persentase pemakaian anggaran bulanan.
                  </div>
                </div>
              </div>

              <div
                className={`p-3.5 rounded-lg border flex items-start gap-3 ${
                  isDark ? 'bg-[#182E25] border-[#234034]' : 'bg-[#FAF8FD] border-[#DFD7EB]'
                }`}
              >
                <FileText className={`w-4 h-4 shrink-0 mt-0.5 ${isDark ? 'text-[#34D399]' : 'text-[#7C3AED]'}`} />
                <div>
                  <div className={`text-xs font-bold ${isDark ? 'text-[#ECFDF5]' : 'text-[#1E1926]'}`}>
                    Ekspor PDF &amp; Backup JSON
                  </div>
                  <div className={`text-[11px] leading-snug mt-0.5 ${isDark ? 'text-[#94B8A8]' : 'text-[#635A73]'}`}>
                    Setiap akun terisolasi dan dapat mencadangkan data kapan saja.
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className={`pt-4 mt-4 border-t text-[11px] font-mono ${isDark ? 'border-[#234034] text-[#94B8A8]' : 'border-[#DFD7EB] text-[#635A73]'}`}>
            Tanggal · Kategori · Keterangan · IDR
          </div>
        </div>

        {/* Right Form Panel (7 cols on desktop, full width on mobile) */}
        <div className="lg:col-span-7 flex flex-col justify-center space-y-5">
          {/* Mobile Brand Header */}
          <div className="text-center space-y-2 lg:hidden">
            <div
              className={`inline-flex items-center justify-center w-14 h-14 rounded-xl mb-1 ${
                isDark
                  ? 'bg-[#10B981] text-[#041F15]'
                  : 'bg-[#7C3AED] text-white'
              }`}
            >
              <WalletCards className="w-7 h-7" />
            </div>
            <h1
              className={`text-2xl font-extrabold tracking-tight ${
                isDark ? 'text-[#ECFDF5]' : 'text-[#1E1926]'
              }`}
            >
              Catat<span className={isDark ? 'text-[#34D399]' : 'text-[#7C3AED]'}>Pengeluaran</span>
            </h1>
            <p className={`text-xs font-medium ${isDark ? 'text-[#94B8A8]' : 'text-[#635A73]'}`}>
              Sistem Catatan Pengeluaran &amp; Keuangan Cerdas
            </p>
          </div>

          <div
            className={`border rounded-xl p-6 sm:p-7 relative transition-colors duration-300 ${
              isDark
                ? 'bg-[#12241D] border-[#234034] text-[#ECFDF5] fintech-card-dark'
                : 'bg-white border-[#DFD7EB] text-[#1E1926] fintech-card-light'
            }`}
          >
            {(view === 'login' || view === 'register') && (
              <div
                className={`flex rounded-lg p-1 border mb-5 transition-colors duration-300 ${
                  isDark ? 'bg-[#091712] border-[#234034]' : 'bg-[#FAF8FD] border-[#DFD7EB]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    setView('login');
                    resetMessages();
                  }}
                  className={`flex-1 py-2 text-xs font-bold rounded-md transition-colors duration-200 cursor-pointer ${
                    view === 'login'
                      ? isDark
                        ? 'bg-[#10B981] hover:bg-[#059669] text-[#041F15]'
                        : 'bg-[#7C3AED] hover:bg-[#6D28D9] text-white'
                      : isDark
                      ? 'text-[#94B8A8] hover:text-[#ECFDF5]'
                      : 'text-[#635A73] hover:text-[#1E1926]'
                  }`}
                >
                  Form Login
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setView('register');
                    resetMessages();
                  }}
                  className={`flex-1 py-2 text-xs font-bold rounded-md transition-colors duration-200 cursor-pointer ${
                    view === 'register'
                      ? isDark
                        ? 'bg-[#10B981] hover:bg-[#059669] text-[#041F15]'
                        : 'bg-[#7C3AED] hover:bg-[#6D28D9] text-white'
                      : isDark
                      ? 'text-[#94B8A8] hover:text-[#ECFDF5]'
                      : 'text-[#635A73] hover:text-[#1E1926]'
                  }`}
                >
                  Daftar Sendiri
                </button>
              </div>
            )}

            {errorMsg && (
              <div className="mb-4 p-3.5 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-500 text-xs flex items-start gap-2 font-medium leading-relaxed">
                <AlertCircle className="w-4 h-4 shrink-0 text-rose-500 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
            )}

            {successMsg && (
              <div className="mb-4 p-3.5 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-500 text-xs flex items-start gap-2 font-medium leading-relaxed">
                <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-500 mt-0.5" />
                <span>{successMsg}</span>
              </div>
            )}

            {/* 1. Login Form */}
            {view === 'login' && (
              <div className="space-y-4">
                <form onSubmit={(e) => handleLogin(e, false)} className="space-y-4">
                  <div className="space-y-1.5">
                    <label className={labelClass}>Email atau Username</label>
                    <div className="relative">
                      <UserIcon className={iconClass} />
                      <input
                        type="text"
                        placeholder="Masukkan email atau username"
                        value={identifier}
                        onChange={(e) => setIdentifier(e.target.value)}
                        required
                        autoComplete="username"
                        className={inputClass}
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <label className={labelClass}>Kata Sandi</label>
                      <button
                        type="button"
                        onClick={() => {
                          setView('forgot');
                          resetMessages();
                        }}
                        className={`text-[11px] font-bold transition-colors cursor-pointer ${
                          isDark ? 'text-[#34D399] hover:text-[#10B981]' : 'text-[#7C3AED] hover:text-[#6D28D9]'
                        }`}
                      >
                        Lupa Password?
                      </button>
                    </div>
                    <div className="relative">
                      <Lock className={iconClass} />
                      <input
                        type="password"
                        placeholder="••••••••"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        required
                        autoComplete="current-password"
                        className={inputClass}
                      />
                    </div>
                  </div>

                  <button type="submit" disabled={isBusy} className={`${primaryBtnClass} mt-1`}>
                    {isBusy ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <>
                        <span>Masuk Sekarang</span>
                        <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
                      </>
                    )}
                  </button>
                </form>

                <div className="relative flex items-center py-0.5">
                  <div className={`flex-grow border-t ${isDark ? 'border-[#234034]' : 'border-[#DFD7EB]'}`} />
                  <span className={`px-3 text-[11px] font-medium ${isDark ? 'text-[#94B8A8]' : 'text-[#635A73]'}`}>
                    atau
                  </span>
                  <div className={`flex-grow border-t ${isDark ? 'border-[#234034]' : 'border-[#DFD7EB]'}`} />
                </div>

                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => handleGoogleLogin(false)}
                  className={secondaryBtnClass}
                >
                  <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                    <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z" />
                    <path fill="#34A853" d="M12 24c3.3 0 6.08-1.09 8.1-2.96l-3.88-3.05c-1.1.74-2.51 1.18-4.22 1.18-3.24 0-5.99-2.19-6.97-5.13H1.03v3.14C3.05 21.19 7.21 24 12 24Z" />
                    <path fill="#FBBC05" d="M5.03 14.04A7.19 7.19 0 0 1 4.65 12c0-.71.13-1.4.38-2.04V6.82H1.03A11.99 11.99 0 0 0 0 12c0 1.94.46 3.77 1.03 5.18l4-3.14Z" />
                    <path fill="#EA4335" d="M12 4.75c1.8 0 3.41.62 4.68 1.84l3.51-3.51C18.07 1.19 15.3 0 12 0 7.21 0 3.05 2.81 1.03 6.82l4 3.14C6.01 6.94 8.76 4.75 12 4.75Z" />
                  </svg>
                  <span>Masuk dengan Google</span>
                </button>

                <div
                  className={`pt-3 border-t flex items-center justify-between text-xs ${
                    isDark ? 'border-[#234034] text-[#94B8A8]' : 'border-[#DFD7EB] text-[#635A73]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setView('register');
                      resetMessages();
                    }}
                    className={`font-bold hover:underline cursor-pointer ${
                      isDark ? 'text-[#34D399] hover:text-[#10B981]' : 'text-[#7C3AED] hover:text-[#6D28D9]'
                    }`}
                  >
                    Daftar Akun Baru
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setIdentifier('admin');
                      setPassword('');
                      setView('admin-login');
                      resetMessages();
                    }}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold hover:underline cursor-pointer opacity-85 hover:opacity-100"
                  >
                    <ShieldCheck className="w-3.5 h-3.5 text-amber-500" />
                    <span>Login Administrator</span>
                  </button>
                </div>
              </div>
            )}

            {/* 2. Self Registration Form */}
            {view === 'register' && (
              <form onSubmit={handleRegister} className="space-y-3.5">
                <div
                  className={`p-3 rounded-lg border text-[11px] flex items-start gap-2 ${
                    isDark
                      ? 'bg-[#182E25] border-[#234034] text-[#94B8A8]'
                      : 'bg-[#FAF8FD] border-[#DFD7EB] text-[#635A73]'
                  }`}
                >
                  <Info
                    className={`w-4 h-4 shrink-0 mt-0.5 ${isDark ? 'text-[#34D399]' : 'text-[#7C3AED]'}`}
                  />
                  <span>
                    Isi nama lengkap, alamat email aktif, dan kata sandi untuk mendaftar sebagai{' '}
                    <strong className={isDark ? 'text-[#ECFDF5]' : 'text-[#1E1926]'}>Pengguna</strong>. Tautan verifikasi akan dikirim ke email Anda.
                  </span>
                </div>

                <div className="space-y-1">
                  <label className={labelClass}>Nama Lengkap</label>
                  <div className="relative">
                    <UserIcon className={iconClass} />
                    <input
                      type="text"
                      placeholder="Masukkan nama lengkap"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      required
                      maxLength={80}
                      className={inputClass}
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label className={labelClass}>Alamat Email</label>
                  <div className="relative">
                    <Mail className={iconClass} />
                    <input
                      type="email"
                      placeholder="Masukkan alamat email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      required
                      maxLength={120}
                      className={inputClass}
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label className={labelClass}>Kata Sandi</label>
                  <div className="relative">
                    <Lock className={iconClass} />
                    <input
                      type="password"
                      placeholder="Minimal 6 karakter"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      required
                      minLength={6}
                      className={inputClass}
                    />
                  </div>
                </div>

                <button type="submit" disabled={isBusy} className={`${primaryBtnClass} mt-2`}>
                  {isBusy ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <>
                      <span>Daftar Akun Pengguna</span>
                      <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </button>

                <div className="relative flex items-center py-0.5">
                  <div className={`flex-grow border-t ${isDark ? 'border-[#234034]' : 'border-[#DFD7EB]'}`} />
                  <span className={`px-3 text-[11px] font-medium ${isDark ? 'text-[#94B8A8]' : 'text-[#635A73]'}`}>
                    atau
                  </span>
                  <div className={`flex-grow border-t ${isDark ? 'border-[#234034]' : 'border-[#DFD7EB]'}`} />
                </div>

                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => handleGoogleLogin(false)}
                  className={secondaryBtnClass}
                >
                  <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                    <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z" />
                    <path fill="#34A853" d="M12 24c3.3 0 6.08-1.09 8.1-2.96l-3.88-3.05c-1.1.74-2.51 1.18-4.22 1.18-3.24 0-5.99-2.19-6.97-5.13H1.03v3.14C3.05 21.19 7.21 24 12 24Z" />
                    <path fill="#FBBC05" d="M5.03 14.04A7.19 7.19 0 0 1 4.65 12c0-.71.13-1.4.38-2.04V6.82H1.03A11.99 11.99 0 0 0 0 12c0 1.94.46 3.77 1.03 5.18l4-3.14Z" />
                    <path fill="#EA4335" d="M12 4.75c1.8 0 3.41.62 4.68 1.84l3.51-3.51C18.07 1.19 15.3 0 12 0 7.21 0 3.05 2.81 1.03 6.82l4 3.14C6.01 6.94 8.76 4.75 12 4.75Z" />
                  </svg>
                  <span>Daftar / Masuk dengan Google</span>
                </button>

                <div className={`pt-2 text-center text-xs ${isDark ? 'text-[#94B8A8]' : 'text-[#635A73]'}`}>
                  Sudah punya akun?{' '}
                  <button
                    type="button"
                    onClick={() => {
                      setView('login');
                      resetMessages();
                    }}
                    className={`font-bold hover:underline cursor-pointer ${
                      isDark ? 'text-[#34D399] hover:text-[#10B981]' : 'text-[#7C3AED] hover:text-[#6D28D9]'
                    }`}
                  >
                    Masuk di sini
                  </button>
                </div>
              </form>
            )}

            {/* 3. Username Setup */}
            {view === 'setup-username' && (
              <form onSubmit={handleCompleteUsernameSetup} className="space-y-4">
                <div className="text-center space-y-1 mb-2">
                  <div
                    className={`w-10 h-10 rounded-lg mx-auto flex items-center justify-center border ${
                      isDark
                        ? 'bg-[#182E25] border-[#234034] text-[#34D399]'
                        : 'bg-[#FAF8FD] border-[#DFD7EB] text-[#7C3AED]'
                    }`}
                  >
                    <AtSign className="w-5 h-5" />
                  </div>
                  <h3 className={`text-sm font-bold ${isDark ? 'text-[#ECFDF5]' : 'text-[#1E1926]'}`}>
                    Lengkapi Username Anda
                  </h3>
                  <p className={`text-xs ${isDark ? 'text-[#94B8A8]' : 'text-[#635A73]'}`}>
                    Pilih username unik untuk akun <strong>{email || auth.currentUser?.email}</strong>.
                  </p>
                </div>

                <div className="space-y-1.5">
                  <label className={labelClass}>Nama Tampilan</label>
                  <div className="relative">
                    <UserIcon className={iconClass} />
                    <input
                      type="text"
                      placeholder="Nama lengkap Anda"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      required
                      maxLength={80}
                      className={inputClass}
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className={labelClass}>Username Unik</label>
                  <div className="relative">
                    <AtSign className={iconClass} />
                    <input
                      type="text"
                      placeholder="Masukkan username"
                      value={username}
                      onChange={(e) => setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9_-]/g, ''))}
                      required
                      minLength={3}
                      maxLength={30}
                      className={inputClass}
                    />
                  </div>
                  <p className={`text-[11px] ${isDark ? 'text-[#94B8A8]' : 'text-[#635A73]'}`}>
                    3–30 karakter (huruf kecil, angka, underscore `_`, atau tanda hubung `-`).
                  </p>
                </div>

                <button type="submit" disabled={isBusy} className={primaryBtnClass}>
                  {isBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <span>Simpan &amp; Masuk ke Aplikasi</span>}
                </button>

                <button
                  type="button"
                  onClick={handleCancelPendingAuth}
                  className={`w-full text-center text-xs transition-colors pt-1 cursor-pointer ${
                    isDark ? 'text-[#94B8A8] hover:text-[#ECFDF5]' : 'text-[#635A73] hover:text-[#1E1926]'
                  }`}
                >
                  Gunakan Akun Lain
                </button>
              </form>
            )}

            {/* 4. Email Verification Required Screen */}
            {view === 'verify-email' && (
              <div className="space-y-4 text-center">
                <div
                  className={`w-12 h-12 rounded-lg mx-auto flex items-center justify-center border ${
                    isDark
                      ? 'bg-[#182E25] border-[#234034] text-[#34D399]'
                      : 'bg-[#FAF8FD] border-[#DFD7EB] text-[#7C3AED]'
                  }`}
                >
                  <Mail className="w-6 h-6" />
                </div>
                <div className="space-y-1">
                  <h3 className={`text-sm font-bold ${isDark ? 'text-[#ECFDF5]' : 'text-[#1E1926]'}`}>
                    Verifikasi Email Diperlukan
                  </h3>
                  <p className={`text-xs leading-relaxed ${isDark ? 'text-[#94B8A8]' : 'text-[#635A73]'}`}>
                    Kami telah mengirim tautan verifikasi ke{' '}
                    <strong className={isDark ? 'text-[#ECFDF5]' : 'text-[#1E1926]'}>{verifyEmailAddr}</strong>. Silakan buka email Anda dan klik tautannya agar akun aktif di semua perangkat.
                  </p>
                </div>

                <button
                  type="button"
                  disabled={isBusy}
                  onClick={handleCheckVerification}
                  className={primaryBtnClass}
                >
                  {isBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                  <span>Saya Sudah Verifikasi — Lanjutkan</span>
                </button>

                <button
                  type="button"
                  disabled={isBusy}
                  onClick={handleResendVerification}
                  className={secondaryBtnClass}
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Kirim Ulang Link Verifikasi</span>
                </button>

                <button
                  type="button"
                  onClick={handleCancelPendingAuth}
                  className={`w-full text-center text-xs transition-colors pt-1 cursor-pointer ${
                    isDark ? 'text-[#94B8A8] hover:text-[#ECFDF5]' : 'text-[#635A73] hover:text-[#1E1926]'
                  }`}
                >
                  Kembali ke Form Login
                </button>
              </div>
            )}

            {/* 5. Forgot Password */}
            {view === 'forgot' && (
              <form onSubmit={handleForgotSubmit} className="space-y-4">
                <div className="text-center space-y-1 mb-2">
                  <div
                    className={`w-10 h-10 rounded-lg mx-auto flex items-center justify-center border ${
                      isDark
                        ? 'bg-[#182E25] border-[#234034] text-[#34D399]'
                        : 'bg-[#FAF8FD] border-[#DFD7EB] text-[#7C3AED]'
                    }`}
                  >
                    <KeyRound className="w-5 h-5" />
                  </div>
                  <h3 className={`text-sm font-bold ${isDark ? 'text-[#ECFDF5]' : 'text-[#1E1926]'}`}>
                    Reset Kata Sandi via Email
                  </h3>
                  <p className={`text-xs ${isDark ? 'text-[#94B8A8]' : 'text-[#635A73]'}`}>
                    Masukkan email akun terdaftar untuk menerima link reset kata sandi.
                  </p>
                </div>

                <div className="space-y-1.5">
                  <label className={labelClass}>Email Akun</label>
                  <div className="relative">
                    <Mail className={iconClass} />
                    <input
                      type="email"
                      placeholder="Masukkan alamat email"
                      value={identifier}
                      onChange={(e) => setIdentifier(e.target.value)}
                      required
                      className={inputClass}
                    />
                  </div>
                </div>

                <button type="submit" disabled={isBusy} className={primaryBtnClass}>
                  {isBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <span>Kirim Link Reset Password</span>}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setView('login');
                    resetMessages();
                  }}
                  className={`w-full text-center text-xs transition-colors pt-1 cursor-pointer ${
                    isDark ? 'text-[#94B8A8] hover:text-[#ECFDF5]' : 'text-[#635A73] hover:text-[#1E1926]'
                  }`}
                >
                  Kembali ke Form Login
                </button>
              </form>
            )}

            {/* 6. Private Administrator Login */}
            {view === 'admin-login' && (
              <form onSubmit={(e) => handleLogin(e, true)} className="space-y-4">
                <div className="text-center space-y-1 mb-1">
                  <div
                    className={`w-10 h-10 rounded-lg mx-auto flex items-center justify-center border ${
                      isDark
                        ? 'bg-amber-500/15 border-amber-500/30 text-amber-400'
                        : 'bg-amber-50 border-amber-200 text-amber-600'
                    }`}
                  >
                    <ShieldCheck className="w-5 h-5" />
                  </div>
                  <h3 className={`text-sm font-bold ${isDark ? 'text-[#ECFDF5]' : 'text-[#1E1926]'}`}>
                    Login Administrator (Privat)
                  </h3>
                  <p className={`text-xs ${isDark ? 'text-[#94B8A8]' : 'text-[#635A73]'}`}>
                    Akses khusus pengelola sistem. Masuk menggunakan email Administrator terdaftar dan kata sandi Anda.
                  </p>
                </div>

                <div className="space-y-1.5">
                  <label className={labelClass}>Username atau Email Administrator</label>
                  <div className="relative">
                    <Mail className={iconClass} />
                    <input
                      type="text"
                      placeholder="Masukkan username atau email administrator"
                      value={identifier}
                      onChange={(e) => setIdentifier(e.target.value)}
                      required
                      className={inputClass}
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className={labelClass}>Kata Sandi Administrator</label>
                    <button
                      type="button"
                      onClick={() => {
                        if (!identifier.includes('@')) setIdentifier('');
                        setView('forgot');
                        resetMessages();
                      }}
                      className={`text-[11px] font-bold transition-colors cursor-pointer ${
                        isDark ? 'text-[#34D399] hover:text-[#10B981]' : 'text-[#7C3AED] hover:text-[#6D28D9]'
                      }`}
                    >
                      Lupa Password?
                    </button>
                  </div>
                  <div className="relative">
                    <Lock className={iconClass} />
                    <input
                      type="password"
                      placeholder="••••••••"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      required
                      className={inputClass}
                    />
                  </div>
                </div>

                <button type="submit" disabled={isBusy} className={primaryBtnClass}>
                  {isBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <span>Masuk ke Panel Admin</span>}
                </button>

                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => handleGoogleLogin(true)}
                  className={secondaryBtnClass}
                >
                  <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                    <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z" />
                    <path fill="#34A853" d="M12 24c3.3 0 6.08-1.09 8.1-2.96l-3.88-3.05c-1.1.74-2.51 1.18-4.22 1.18-3.24 0-5.99-2.19-6.97-5.13H1.03v3.14C3.05 21.19 7.21 24 12 24Z" />
                    <path fill="#FBBC05" d="M5.03 14.04A7.19 7.19 0 0 1 4.65 12c0-.71.13-1.4.38-2.04V6.82H1.03A11.99 11.99 0 0 0 0 12c0 1.94.46 3.77 1.03 5.18l4-3.14Z" />
                    <path fill="#EA4335" d="M12 4.75c1.8 0 3.41.62 4.68 1.84l3.51-3.51C18.07 1.19 15.3 0 12 0 7.21 0 3.05 2.81 1.03 6.82l4 3.14C6.01 6.94 8.76 4.75 12 4.75Z" />
                  </svg>
                  <span>Masuk Admin dengan Google</span>
                </button>

                <div
                  className={`pt-3 border-t flex flex-col sm:flex-row items-center justify-between gap-2 text-xs ${
                    isDark ? 'border-[#234034] text-[#94B8A8]' : 'border-[#DFD7EB] text-[#635A73]'
                  }`}
                >
                  {adminConfigured === false ? (
                    <button
                      type="button"
                      onClick={() => {
                        setView('admin-activate');
                        setName('Administrator');
                        setIdentifier((prev) => prev || 'admin');
                        setPassword('');
                        resetMessages();
                      }}
                      className={`font-bold hover:underline cursor-pointer ${
                        isDark ? 'text-amber-400 hover:text-amber-300' : 'text-amber-600 hover:text-amber-700'
                      }`}
                    >
                      Aktivasi / Buat Password Admin
                    </button>
                  ) : (
                    <span className="text-[11px]">Gunakan username admin atau akun Google resmi</span>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setIdentifier('');
                      setPassword('');
                      setView('login');
                      resetMessages();
                    }}
                    className="hover:underline cursor-pointer"
                  >
                    Kembali ke Login Pengguna
                  </button>
                </div>
              </form>
            )}

            {/* 7. First-Time Administrator Password Activation */}
            {view === 'admin-activate' && (
              <form onSubmit={handleActivateAdmin} className="space-y-3.5">
                <div className="text-center space-y-1 mb-1">
                  <div
                    className={`w-10 h-10 rounded-lg mx-auto flex items-center justify-center border ${
                      isDark
                        ? 'bg-amber-500/15 border-amber-500/30 text-amber-400'
                        : 'bg-amber-50 border-amber-200 text-amber-600'
                    }`}
                  >
                    <ShieldCheck className="w-5 h-5" />
                  </div>
                  <h3 className={`text-sm font-bold ${isDark ? 'text-[#ECFDF5]' : 'text-[#1E1926]'}`}>
                    Aktivasi Akun Administrator
                  </h3>
                  <p className={`text-xs leading-relaxed ${isDark ? 'text-[#94B8A8]' : 'text-[#635A73]'}`}>
                    Atur kata sandi pertama kali untuk username Administrator agar dapat masuk ke Panel Admin.
                  </p>
                </div>

                <div className="space-y-1">
                  <label className={labelClass}>Nama Administrator</label>
                  <div className="relative">
                    <UserIcon className={iconClass} />
                    <input
                      type="text"
                      placeholder="Administrator"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      required
                      maxLength={80}
                      className={inputClass}
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label className={labelClass}>Username atau Email Administrator</label>
                  <div className="relative">
                    <AtSign className={iconClass} />
                    <input
                      type="text"
                      placeholder="admin"
                      value={identifier}
                      onChange={(e) => setIdentifier(e.target.value)}
                      required
                      maxLength={120}
                      className={inputClass}
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label className={labelClass}>Buat Kata Sandi Admin</label>
                  <div className="relative">
                    <Lock className={iconClass} />
                    <input
                      type="password"
                      placeholder="Minimal 6 karakter"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      required
                      minLength={6}
                      className={inputClass}
                    />
                  </div>
                </div>

                <button type="submit" disabled={isBusy} className={primaryBtnClass}>
                  {isBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <span>Simpan &amp; Masuk sebagai Admin</span>}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setView('admin-login');
                    resetMessages();
                  }}
                  className={`w-full text-center text-xs transition-colors pt-1 cursor-pointer ${
                    isDark ? 'text-[#94B8A8] hover:text-[#ECFDF5]' : 'text-[#635A73] hover:text-[#1E1926]'
                  }`}
                >
                  Sudah punya password? Masuk ke Login Administrator
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
