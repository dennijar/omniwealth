import React, { useEffect, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { Check, Eye, EyeOff, HardDrive, Lock, Mail, Shield, User, UserPlus, X } from 'lucide-react';
import PhoneInput from 'react-phone-number-input';
import 'react-phone-number-input/style.css';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { signInAsGuest, signInLocal, signUpLocal } from '../lib/localAuth';
import { useAuthStore } from '../store/useAuthStore';
import { useNotificationStore } from '../store/useNotificationStore';
import { Button, Field, SegmentedControl, inputClass } from './ui';

type Mode = 'signin' | 'signup';

export const LoginScreen: React.FC = () => {
  const isLocal = !isSupabaseConfigured;

  const [mode, setMode] = useState<Mode>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [phoneNumber, setPhoneNumber] = useState<string | undefined>('+62');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [loading, setLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Surface OAuth errors redirected back from Supabase/Google (e.g. access_denied).
  useEffect(() => {
    const search = new URLSearchParams(window.location.search);
    const hash = new URLSearchParams(window.location.hash.replace(/^#/, ''));
    const description = search.get('error_description') || hash.get('error_description');
    if (description) {
      setAuthError(description.replace(/\+/g, ' '));
      window.history.replaceState(null, '', window.location.pathname);
    }
  }, []);

  const isSignUp = mode === 'signup';
  const hasLength = password.length >= 8;
  const hasUpper = /[A-Z]/.test(password);
  const hasNumber = /[0-9]/.test(password);
  const hasSpecial = /[!@#$%^&*(),.?":{}|<>\\-_+=[\]\\]/.test(password);
  const isMatch = confirmPassword.length > 0 && password === confirmPassword;
  const isValidSignUp = Boolean(fullName && phoneNumber && email && hasLength && hasUpper && hasNumber && hasSpecial && isMatch);

  const applySession = (session: Session) => {
    const auth = useAuthStore.getState();
    auth.setSession(session);
    auth.setUser(session.user);
    auth.setLoadingAuth(false);
    auth.setHydrating(false);
  };

  const welcomeLocal = () => {
    useNotificationStore.getState().notify({
      kind: 'system',
      title: 'Selamat datang di OmniWealth',
      body: 'Mode lokal aktif — data tersimpan di perangkat ini. Buka Notifikasi untuk mengatur push & email.',
    });
  };

  const handleGuest = () => {
    setLoading(true);
    setAuthError(null);
    setNotice(null);
    try {
      const session = signInAsGuest();
      applySession(session);
      welcomeLocal();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Gagal masuk sebagai tamu.');
    } finally {
      setLoading(false);
    }
  };

  const switchMode = (next: Mode) => {
    setMode(next);
    setAuthError(null);
    setNotice(null);
  };

  const handleEmailAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    setAuthError(null);

    if (!email || !password) {
      setAuthError('Email dan password wajib diisi.');
      return;
    }
    if (isSignUp && !isValidSignUp) {
      setAuthError('Lengkapi semua kolom dan aturan password terlebih dahulu.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setAuthError('Masukkan alamat email yang valid.');
      return;
    }

    setLoading(true);
    try {
      if (isLocal) {
        const result = isSignUp
          ? signUpLocal({ email, password, name: fullName })
          : signInLocal(email, password);
        if (result.error || !result.session) {
          setAuthError(result.error ?? 'Gagal masuk.');
          return;
        }
        applySession(result.session);
        if (isSignUp) welcomeLocal();
        return;
      }

      if (isSignUp) {
        const { error } = await supabase.auth.signUp({
          email,
          password,
          options: { data: { full_name: fullName, phone_number: phoneNumber } },
        });
        if (error) throw error;
        setNotice('Pendaftaran berhasil. Cek email kamu untuk tautan konfirmasi, lalu masuk.');
        switchMode('signin');
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
      }
    } catch (err) {
      setAuthError(err instanceof Error && err.message ? err.message : 'Autentikasi gagal.');
    } finally {
      setLoading(false);
    }
  };

  const signInWithGoogle = async () => {
    setLoading(true);
    setAuthError(null);
    setNotice(null);
    try {
      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: `${window.location.origin}/`,
          queryParams: { prompt: 'select_account' },
        },
      });
      if (error) throw error;
    } catch (err) {
      setAuthError(err instanceof Error && err.message ? err.message : 'Masuk dengan Google gagal.');
      setLoading(false);
    }
  };

  const rule = (ok: boolean, label: string) => (
    <li className={`flex items-center gap-1.5 text-[12px] ${ok ? 'text-positive' : 'text-faint'}`}>
      {ok ? <Check size={12} /> : <X size={12} />} {label}
    </li>
  );

  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center bg-canvas px-5 py-10 text-ink">
      <style>{`
        .PhoneInput { display: flex; align-items: center; gap: 0.5rem; }
        .PhoneInputInput {
          background: transparent !important; border: none !important; outline: none !important;
          color: #f5f5f7 !important; font-size: 16px !important; flex: 1; min-width: 0;
        }
        .PhoneInputInput::placeholder { color: #6e6e73 !important; }
        .PhoneInputCountryIcon { width: 1.4rem; height: 1rem; }
      `}</style>

      <div className="w-full max-w-[400px]">
        {/* Brand */}
        <div className="mb-8 flex flex-col items-center text-center">
          <span className="mb-4 flex h-14 w-14 items-center justify-center rounded-[16px] bg-accent text-white shadow-[0_10px_30px_rgba(10,132,255,0.28)]">
            <Shield size={26} strokeWidth={2.3} />
          </span>
          <h1 className="text-[30px] font-bold leading-tight tracking-[-0.03em]">OmniWealth</h1>
          <p className="mt-1.5 text-[15px] text-muted">Keuangan pribadi, sederhana dan terkendali.</p>
        </div>

        <div className="rounded-[26px] border border-hairline bg-surface p-5 sm:p-6">
          {isLocal && (
            <>
              <div className="mb-4 flex items-start gap-2.5 rounded-[14px] bg-surface-2 px-3.5 py-3">
                <HardDrive size={16} className="mt-0.5 flex-shrink-0 text-accent" />
                <p className="text-[12px] leading-relaxed text-muted">
                  <span className="font-semibold text-ink">Mode lokal aktif.</span> Data tersimpan di perangkat ini.
                  Isi <code className="font-mono text-ink">VITE_SUPABASE_URL</code> dan anon key di <code className="font-mono text-ink">.env.local</code> untuk sinkron HP ↔ laptop.
                </p>
              </div>
              <Button variant="primary" size="lg" className="w-full" onClick={handleGuest} disabled={loading}>
                <UserPlus size={17} /> Masuk sebagai Tamu
              </Button>
              <div className="my-5 flex items-center gap-3">
                <div className="h-px flex-1 bg-hairline" />
                <span className="text-[12px] text-faint">atau akun lokal</span>
                <div className="h-px flex-1 bg-hairline" />
              </div>
            </>
          )}

          {!isLocal && (
            <>
              <Button variant="secondary" size="lg" className="w-full" onClick={signInWithGoogle} disabled={loading}>
                <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
                  <path fill="currentColor" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                  <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                  <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
                  <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
                </svg>
                Lanjutkan dengan Google
              </Button>
              <div className="my-5 flex items-center gap-3">
                <div className="h-px flex-1 bg-hairline" />
                <span className="text-[12px] text-faint">atau email</span>
                <div className="h-px flex-1 bg-hairline" />
              </div>
            </>
          )}

          <SegmentedControl
            options={[{ value: 'signin', label: 'Masuk' }, { value: 'signup', label: 'Daftar' }]}
            value={mode}
            onChange={switchMode}
            className="mb-4 w-full [&>button]:flex-1"
          />

          <form onSubmit={handleEmailAuth} className="space-y-3.5">
            {isSignUp && (
              <>
                <Field label="Nama lengkap">
                  <div className="relative">
                    <User size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-faint" />
                    <input
                      type="text"
                      value={fullName}
                      onChange={(e) => { setFullName(e.target.value); setAuthError(null); }}
                      placeholder="Nama kamu"
                      autoComplete="name"
                      className={inputClass + ' pl-10'}
                    />
                  </div>
                </Field>
                <Field label="Nomor telepon">
                  <div className="rounded-[12px] bg-surface-2 px-3.5 py-2.5">
                    <PhoneInput
                      international
                      defaultCountry="ID"
                      value={phoneNumber}
                      onChange={setPhoneNumber}
                      className="w-full"
                    />
                  </div>
                </Field>
              </>
            )}

            <Field label="Email">
              <div className="relative">
                <Mail size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-faint" />
                <input
                  type="email"
                  value={email}
                  onChange={(e) => { setEmail(e.target.value); setAuthError(null); }}
                  placeholder="nama@email.com"
                  autoComplete="email"
                  className={inputClass + ' pl-10'}
                />
              </div>
            </Field>

            <Field label="Password">
              <div className="relative">
                <Lock size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-faint" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => { setPassword(e.target.value); setAuthError(null); }}
                  placeholder="••••••••"
                  autoComplete={isSignUp ? 'new-password' : 'current-password'}
                  className={inputClass + ' pl-10 pr-11'}
                />
                <button
                  type="button"
                  aria-label={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute inset-y-0 right-0 flex items-center pr-3.5 text-faint hover:text-ink"
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </Field>

            {isSignUp && (
              <>
                <Field label="Konfirmasi password">
                  <div className="relative">
                    <Lock size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-faint" />
                    <input
                      type={showConfirm ? 'text' : 'password'}
                      value={confirmPassword}
                      onChange={(e) => { setConfirmPassword(e.target.value); setAuthError(null); }}
                      placeholder="Ulangi password"
                      autoComplete="new-password"
                      className={inputClass + ' pl-10 pr-11'}
                    />
                    <button
                      type="button"
                      aria-label={showConfirm ? 'Sembunyikan password' : 'Tampilkan password'}
                      onClick={() => setShowConfirm((v) => !v)}
                      className="absolute inset-y-0 right-0 flex items-center pr-3.5 text-faint hover:text-ink"
                    >
                      {showConfirm ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>
                </Field>
                <ul className="grid grid-cols-2 gap-x-2 gap-y-1 px-1">
                  {rule(hasLength, 'Minimal 8 karakter')}
                  {rule(hasUpper, 'Satu huruf besar')}
                  {rule(hasNumber, 'Satu angka')}
                  {rule(hasSpecial, 'Satu simbol')}
                  {confirmPassword.length > 0 && rule(isMatch, 'Password cocok')}
                </ul>
              </>
            )}

            {notice && (
              <p role="status" className="rounded-[12px] bg-positive/10 px-3.5 py-2.5 text-[13px] leading-relaxed text-positive">{notice}</p>
            )}
            {authError && (
              <p role="alert" className="rounded-[12px] bg-negative/10 px-3.5 py-2.5 text-[13px] leading-relaxed text-negative">{authError}</p>
            )}

            <Button
              type="submit"
              variant="primary"
              size="lg"
              className="w-full"
              disabled={loading || (isSignUp && !isValidSignUp)}
            >
              {loading ? 'Memproses…' : isSignUp ? 'Buat akun' : 'Masuk'}
            </Button>
          </form>
        </div>

        <p className="mt-5 text-center text-[12px] leading-relaxed text-faint">
          {isLocal
            ? 'Akun lokal hanya berlaku di perangkat ini dan bukan pengganti autentikasi server.'
            : 'Dengan masuk, kamu menyetujui data disimpan di akun Supabase milikmu.'}
        </p>
      </div>
    </div>
  );
};
