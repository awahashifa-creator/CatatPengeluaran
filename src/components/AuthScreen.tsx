import React, { useState, useEffect } from 'react';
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
  FileText,
  BarChart3,
  Sparkles,
} from 'lucide-react';
import { User } from '../types';
import {
  activateAdminLocal,
  AuthActionResult,
  checkAdminLocalConfigured,
  loginLocal,
  registerUserLocal,
  resetPasswordLocal,
} from '../utils/auth';
import { InteractiveBackgroundCanvas } from './InteractiveBackgroundCanvas';

interface AuthScreenProps {
  onLoginSuccess: (user: User) => void;
  theme?: 'dark' | 'light';
  onToggleTheme?: () => void;
}

export const AuthScreen: React.FC<AuthScreenProps> = ({
  onLoginSuccess,
  theme = 'dark',
  onToggleTheme,
}) => {
  const isDark = theme === 'dark';
  const [view, setView] = useState<'login' | 'register' | 'forgot' | 'admin-login' | 'admin-activate'>(
    'login'
  );

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');

  const [isBusy, setIsBusy] = useState(false);
  const [adminConfigured, setAdminConfigured] = useState<boolean>(() => checkAdminLocalConfigured());
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    setAdminConfigured(checkAdminLocalConfigured());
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
    if (res.needsAdminSetup) {
      setName((prev) => prev || 'Administrator');
      setIdentifier('admin');
      setPassword('');
      setView('admin-activate');
      return;
    }
    setErrorMsg(res.error || 'Autentikasi gagal. Silakan coba lagi.');
  };

  const handleLogin = async (e: React.FormEvent, asAdmin = false) => {
    e.preventDefault();
    resetMessages();

    if (!identifier.trim() || !password) {
      setErrorMsg('Email atau username dan kata sandi wajib diisi.');
      return;
    }

    setIsBusy(true);
    try {
      const res = await loginLocal(identifier.trim(), password, asAdmin);
      handleAuthResult(res);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Gagal memproses login.');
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
      const res = await registerUserLocal(name, email, password, username);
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
      const res = await activateAdminLocal(name || 'Administrator', adminId, password);
      if (res.success) {
        setAdminConfigured(true);
      }
      handleAuthResult(res);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Gagal mengaktifkan akun Administrator.');
    } finally {
      setIsBusy(false);
    }
  };

  const handleForgotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    resetMessages();

    if (!identifier.trim()) {
      setErrorMsg('Masukkan email atau username akun Anda.');
      return;
    }
    if (password.length < 6) {
      setErrorMsg('Kata sandi baru minimal 6 karakter.');
      return;
    }
    if (password !== confirmNewPassword) {
      setErrorMsg('Konfirmasi kata sandi baru tidak cocok.');
      return;
    }

    setIsBusy(true);
    try {
      const res = await resetPasswordLocal(identifier, password);
      if (res.success) {
        setSuccessMsg(
          'Kata sandi berhasil diperbarui. Silakan masuk menggunakan kata sandi baru Anda.'
        );
        setPassword('');
        setConfirmNewPassword('');
      } else {
        setErrorMsg(res.error || 'Gagal memperbarui kata sandi.');
      }
    } finally {
      setIsBusy(false);
    }
  };

  const openAdminEntry = () => {
    resetMessages();
    const configured = checkAdminLocalConfigured();
    setAdminConfigured(configured);
    setPassword('');
    if (configured) {
      setIdentifier('admin');
      setView('admin-login');
    } else {
      setName('Administrator');
      setIdentifier('admin');
      setView('admin-activate');
    }
  };

  const inputClass = isDark
    ? 'w-full border rounded-lg pl-9 pr-3.5 py-2.5 text-xs sm:text-sm focus:outline-none transition-colors bg-[#091712] border-[#234034] text-[#ECFDF5] placeholder:text-[#94B8A8]/55 focus:border-[#10B981] focus:ring-2 focus:ring-[#10B981]/20'
    : 'w-full border rounded-lg pl-9 pr-3.5 py-2.5 text-xs sm:text-sm focus:outline-none transition-colors bg-[#FAF8FD] border-[#DFD7EB] text-[#1E1926] placeholder:text-[#635A73]/65 focus:bg-white focus:border-[#7C3AED] focus:ring-2 focus:ring-[#7C3AED]/15';

  const primaryBtnClass = isDark
    ? 'w-full py-2.5 px-4 rounded-lg bg-[#10B981] hover:bg-[#059669] disabled:opacity-60 text-[#041F15] font-bold text-xs sm:text-sm transition-colors duration-200 flex items-center justify-center gap-2 group cursor-pointer active:scale-[0.99]'
    : 'w-full py-2.5 px-4 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] disabled:opacity-60 text-white font-bold text-xs sm:text-sm transition-colors duration-200 flex items-center justify-center gap-2 group cursor-pointer active:scale-[0.99]';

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
                <h1
                  className={`text-xl font-extrabold tracking-tight leading-tight ${
                    isDark ? 'text-[#ECFDF5]' : 'text-[#1E1926]'
                  }`}
                >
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

            {/* Hairline-Divided Feature Highlights */}
            <div
              className={`border-t divide-y ${
                isDark ? 'border-[#234034] divide-[#234034]' : 'border-[#DFD7EB] divide-[#DFD7EB]'
              }`}
            >
              <div className="py-3.5 flex items-start gap-3">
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

              <div className="py-3.5 flex items-start gap-3">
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

              <div className="py-3.5 flex items-start gap-3">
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

          <div
            className={`pt-4 mt-4 border-t text-[11px] font-mono ${
              isDark ? 'border-[#234034] text-[#94B8A8]' : 'border-[#DFD7EB] text-[#635A73]'
            }`}
          >
            Tanggal · Kategori · Keterangan · IDR
          </div>
        </div>

        {/* Right Form Panel (7 cols on desktop, full width on mobile) */}
        <div className="lg:col-span-7 flex flex-col justify-center space-y-5">
          {/* Mobile Brand Header */}
          <div className="text-center space-y-2 lg:hidden">
            <div
              className={`inline-flex items-center justify-center w-14 h-14 rounded-xl mb-1 ${
                isDark ? 'bg-[#10B981] text-[#041F15]' : 'bg-[#7C3AED] text-white'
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
                          setPassword('');
                          setConfirmNewPassword('');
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

                <div
                  className={`pt-3.5 border-t flex items-center justify-between text-xs ${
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
                    onClick={openAdminEntry}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold hover:underline cursor-pointer opacity-85 hover:opacity-100"
                  >
                    <ShieldCheck className="w-3.5 h-3.5 text-amber-500" />
                    <span>Login Administrator</span>
                  </button>
                </div>
              </div>
            )}

            {/* 2. Self Registration Form (Direct LocalStorage Registration) */}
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
                    Daftar akun{' '}
                    <strong className={isDark ? 'text-[#ECFDF5]' : 'text-[#1E1926]'}>Pengguna</strong>{' '}
                    secara lokal dan langsung masuk ke halaman pencatatan tanpa verifikasi email.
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

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className={labelClass}>Alamat Email</label>
                    <div className="relative">
                      <Mail className={iconClass} />
                      <input
                        type="email"
                        placeholder="nama@email.com"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        required
                        maxLength={120}
                        className={inputClass}
                      />
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label className={labelClass}>Username (Opsional)</label>
                    <div className="relative">
                      <AtSign className={iconClass} />
                      <input
                        type="text"
                        placeholder="Otomatis jika kosong"
                        value={username}
                        onChange={(e) =>
                          setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9_-]/g, ''))
                        }
                        maxLength={30}
                        className={inputClass}
                      />
                    </div>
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
                      <span>Daftar &amp; Langsung Masuk</span>
                      <ArrowRight className="w-4 h-4" />
                    </>
                  )}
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

            {/* 3. Local Forgot Password */}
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
                    Atur Ulang Kata Sandi Lokal
                  </h3>
                  <p className={`text-xs ${isDark ? 'text-[#94B8A8]' : 'text-[#635A73]'}`}>
                    Masukkan email atau username akun terdaftar untuk menetapkan kata sandi baru.
                  </p>
                </div>

                <div className="space-y-1.5">
                  <label className={labelClass}>Email atau Username Akun</label>
                  <div className="relative">
                    <UserIcon className={iconClass} />
                    <input
                      type="text"
                      placeholder="Masukkan email atau username"
                      value={identifier}
                      onChange={(e) => setIdentifier(e.target.value)}
                      required
                      className={inputClass}
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className={labelClass}>Kata Sandi Baru</label>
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

                <div className="space-y-1.5">
                  <label className={labelClass}>Ulangi Kata Sandi Baru</label>
                  <div className="relative">
                    <Lock className={iconClass} />
                    <input
                      type="password"
                      placeholder="Ketik ulang kata sandi baru"
                      value={confirmNewPassword}
                      onChange={(e) => setConfirmNewPassword(e.target.value)}
                      required
                      minLength={6}
                      className={inputClass}
                    />
                  </div>
                </div>

                <button type="submit" disabled={isBusy} className={primaryBtnClass}>
                  {isBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <span>Simpan Kata Sandi Baru</span>}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setPassword('');
                    setConfirmNewPassword('');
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

            {/* 4. Private Administrator Login */}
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
                    Masuk langsung ke Dashboard Administrator menggunakan akun lokal yang tersimpan di perangkat ini.
                  </p>
                </div>

                <div className="space-y-1.5">
                  <label className={labelClass}>Username atau Email Administrator</label>
                  <div className="relative">
                    <AtSign className={iconClass} />
                    <input
                      type="text"
                      placeholder="admin"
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
                        setPassword('');
                        setConfirmNewPassword('');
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
                  {isBusy ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <>
                      <span>Masuk ke Dashboard Admin</span>
                      <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </button>

                {!adminConfigured && (
                  <button
                    type="button"
                    onClick={() => {
                      setName('Administrator');
                      setIdentifier('admin');
                      setPassword('');
                      setView('admin-activate');
                      resetMessages();
                    }}
                    className={`w-full text-center text-xs font-bold hover:underline cursor-pointer ${
                      isDark ? 'text-[#34D399]' : 'text-[#7C3AED]'
                    }`}
                  >
                    Pertama kali? Aktifkan Kata Sandi Admin Sekarang
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setIdentifier('');
                    setPassword('');
                    setView('login');
                    resetMessages();
                  }}
                  className={`w-full text-center text-xs transition-colors pt-1 cursor-pointer ${
                    isDark ? 'text-[#94B8A8] hover:text-[#ECFDF5]' : 'text-[#635A73] hover:text-[#1E1926]'
                  }`}
                >
                  Kembali ke Login Pengguna
                </button>
              </form>
            )}

            {/* 5. First-Time Administrator Activation (Direct to Admin Dashboard) */}
            {view === 'admin-activate' && (
              <form onSubmit={handleActivateAdmin} className="space-y-4">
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
                    Buat kata sandi Administrator untuk perangkat ini dan langsung masuk ke Dashboard Admin.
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
                  {isBusy ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <>
                      <span>Simpan &amp; Masuk Dashboard Admin</span>
                      <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </button>

                <div className="flex items-center justify-between pt-1 text-xs">
                  {adminConfigured ? (
                    <button
                      type="button"
                      onClick={() => {
                        setView('admin-login');
                        resetMessages();
                      }}
                      className={`hover:underline cursor-pointer ${
                        isDark ? 'text-[#34D399]' : 'text-[#7C3AED]'
                      }`}
                    >
                      Sudah punya password? Masuk
                    </button>
                  ) : (
                    <span />
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setIdentifier('');
                      setPassword('');
                      setView('login');
                      resetMessages();
                    }}
                    className={`transition-colors cursor-pointer ${
                      isDark ? 'text-[#94B8A8] hover:text-[#ECFDF5]' : 'text-[#635A73] hover:text-[#1E1926]'
                    }`}
                  >
                    Kembali ke Login Pengguna
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
