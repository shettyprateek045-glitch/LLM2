import { useState } from 'react';
import { motion } from 'motion/react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  ShieldCheck,
  User,
} from 'lucide-react';
import {
  confirmPasswordResetCode,
  requestPasswordResetCode,
  verifyEmailCode,
} from '../lib/platformApi.ts';
import type { UserProfile } from '../shared/platform.ts';
import { Scene3D } from './three/Scene3D.tsx';

type AuthMode = 'login' | 'signup' | 'forgot' | 'verify';

interface AuthPageProps {
  initialMode: 'login' | 'signup';
  reducedMotion: boolean;
  onLogin: (email: string, password: string) => Promise<void>;
  onRegister: (
    name: string,
    email: string,
    password: string
  ) => Promise<{ verificationCode?: string }>;
  onEmailVerified: (user: UserProfile) => void;
  onBackToLanding: () => void;
  onContinueAsGuest: () => void;
}

export function AuthPage({
  initialMode,
  reducedMotion,
  onLogin,
  onRegister,
  onEmailVerified,
  onBackToLanding,
  onContinueAsGuest,
}: AuthPageProps) {
  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [acceptTerms, setAcceptTerms] = useState(true);
  const [verificationCodeInput, setVerificationCodeInput] = useState('');
  const [demoCodeBanner, setDemoCodeBanner] = useState<string | null>(null);
  const [resetStep, setResetStep] = useState<'request' | 'confirm'>('request');
  const [resetCode, setResetCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [googleNotice, setGoogleNotice] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const resetMessages = () => {
    setError(null);
    setSuccessMsg(null);
    setGoogleNotice(false);
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    resetMessages();
    setIsSubmitting(true);
    try {
      await onLogin(email, password);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSignupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    resetMessages();
    if (!name.trim()) {
      setError('Please enter your full name.');
      return;
    }
    if (password.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    if (!acceptTerms) {
      setError('Please accept the Terms of Service to create your account.');
      return;
    }
    setIsSubmitting(true);
    try {
      const res = await onRegister(name, email, password);
      if (res.verificationCode) {
        setDemoCodeBanner(res.verificationCode);
        setMode('verify');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create account.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleVerifyEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    resetMessages();
    setIsSubmitting(true);
    try {
      const verified = await verifyEmailCode(verificationCodeInput);
      onEmailVerified(verified);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verification failed.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleForgotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    resetMessages();
    setIsSubmitting(true);
    try {
      if (resetStep === 'request') {
        const res = await requestPasswordResetCode(email);
        setSuccessMsg(res.message);
        if (res.demoResetCode) {
          setDemoCodeBanner(res.demoResetCode);
        }
        setResetStep('confirm');
      } else {
        await confirmPasswordResetCode({
          email,
          code: resetCode,
          newPassword,
        });
        setSuccessMsg('Password updated successfully. You can now sign in.');
        setMode('login');
        setResetStep('request');
        setDemoCodeBanner(null);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Password reset failed.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen futuristic-bg text-white flex flex-col">
      {/* Minimal Top Navigation */}
      <header className="mx-auto flex h-16 w-full max-w-[1320px] items-center justify-between px-4 sm:px-6 lg:px-8">
        <button
          type="button"
          onClick={onBackToLanding}
          className="inline-flex items-center gap-2 text-xs font-semibold text-slate-300 hover:text-white transition-colors cursor-pointer"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back to IntelliSummarize AI</span>
        </button>
        <button
          type="button"
          onClick={onContinueAsGuest}
          className="text-xs font-semibold text-[#27E5FF] hover:underline cursor-pointer"
        >
          Open Workspace Without Signing In
        </button>
      </header>

      {/* Split 3D Authentication Layout */}
      <main className="mx-auto flex-1 w-full max-w-[1280px] px-4 sm:px-6 lg:px-8 py-6 lg:py-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
        {/* Left Side: Animated 3D AI Brain Orb & Floating Glowing Glass Documents */}
        <motion.section
          initial={reducedMotion ? false : { opacity: 0, x: -16 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.45 }}
          className="lg:col-span-6 space-y-6 order-2 lg:order-1"
        >
          <div className="relative h-[320px] sm:h-[400px] lg:h-[440px] w-full rounded-2xl border border-[#813BFF]/30 bg-[#0b0f2e]/75 overflow-hidden shadow-[0_24px_65px_-20px_rgba(129,59,255,0.45)]">
            <Scene3D
              variant="auth-brain"
              reducedMotion={reducedMotion}
              className="h-full w-full"
            />
          </div>

          <div className="space-y-2.5 px-1">
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-white">
              Your private AI document intelligence vault
            </h1>
            <p className="text-sm text-slate-300 leading-relaxed max-w-lg">
              Sign in to sync your uploaded PDFs, vector-indexed RAG chats, custom prompt
              templates, research analyses, and saved summary history securely across sessions.
            </p>
          </div>
        </motion.section>

        {/* Right Side: Glassmorphism Auth Card */}
        <motion.section
          initial={reducedMotion ? false : { opacity: 0, x: 16 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.45 }}
          className="lg:col-span-6 order-1 lg:order-2 flex justify-center"
        >
          <div className="w-full max-w-[460px] glass-panel rounded-2xl p-6 sm:p-8 space-y-6">
            {/* Mode Header */}
            <div className="space-y-1.5">
              <p className="text-xs font-semibold text-[#27E5FF]">IntelliSummarize AI Account</p>
              <h2 className="font-display text-2xl font-bold text-white">
                {mode === 'login' && 'Welcome back'}
                {mode === 'signup' && 'Create your workspace account'}
                {mode === 'forgot' && 'Reset your password'}
                {mode === 'verify' && 'Verify your email address'}
              </h2>
              <p className="text-xs text-slate-300">
                {mode === 'login' && 'Sign in to access your documents, summaries, and RAG chat.'}
                {mode === 'signup' && 'Get started with private document storage and AI tools.'}
                {mode === 'forgot' &&
                  'Enter your email to receive a 6-digit password recovery code.'}
                {mode === 'verify' &&
                  'Enter the 6-digit verification code to confirm your account email.'}
              </p>
            </div>

            {error && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-rose-500/40 bg-rose-950/50 px-3.5 py-2.5 text-xs text-rose-200"
              >
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-rose-400" />
                <span>{error}</span>
              </div>
            )}

            {successMsg && (
              <div className="flex items-start gap-2 rounded-xl border border-emerald-500/40 bg-emerald-950/40 px-3.5 py-2.5 text-xs text-emerald-200">
                <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-emerald-400" />
                <span>{successMsg}</span>
              </div>
            )}

            {demoCodeBanner && (mode === 'verify' || mode === 'forgot') && (
              <div className="rounded-xl border border-[#27E5FF]/40 bg-[#18BFFF]/10 px-3.5 py-2.5 text-xs text-slate-200">
                <span className="font-semibold text-[#27E5FF]">Preview workspace code:</span>{' '}
                <code className="font-mono font-bold text-white">{demoCodeBanner}</code>
              </div>
            )}

            {/* LOGIN FORM */}
            {mode === 'login' && (
              <form onSubmit={(e) => void handleLoginSubmit(e)} className="space-y-4">
                <div className="space-y-1.5">
                  <label htmlFor="auth-email" className="block text-xs font-medium text-slate-200">
                    Email address
                  </label>
                  <div className="relative">
                    <Mail className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                    <input
                      id="auth-email"
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@domain.com"
                      className="w-full rounded-xl border border-white/15 bg-[#080B24]/80 pl-10 pr-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-[#27E5FF] focus:outline-none"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="auth-pass" className="block text-xs font-medium text-slate-200">
                    Password
                  </label>
                  <div className="relative">
                    <Lock className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                    <input
                      id="auth-pass"
                      type={showPassword ? 'text' : 'password'}
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter your password"
                      className="w-full rounded-xl border border-white/15 bg-[#080B24]/80 pl-10 pr-10 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-[#27E5FF] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                <div className="flex items-center justify-between text-xs">
                  <label className="inline-flex items-center gap-2 text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={rememberMe}
                      onChange={(e) => setRememberMe(e.target.checked)}
                      className="rounded border-white/25 bg-[#080B24] accent-[#813BFF]"
                    />
                    <span>Remember me</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      resetMessages();
                      setResetStep('request');
                      setMode('forgot');
                    }}
                    className="font-medium text-[#27E5FF] hover:underline cursor-pointer"
                  >
                    Forgot password?
                  </button>
                </div>

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#813BFF] to-[#18BFFF] px-4 py-2.5 text-sm font-semibold text-white hover:opacity-95 disabled:opacity-50 transition-opacity cursor-pointer"
                >
                  {isSubmitting ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <>
                      <span>Sign In</span>
                      <ArrowRight className="h-4 w-4" />
                    </>
                  )}
                </button>

                <div className="relative py-1">
                  <div className="absolute inset-0 flex items-center">
                    <div className="w-full border-t border-white/10" />
                  </div>
                  <div className="relative flex justify-center text-[11px]">
                    <span className="bg-[#12123c] px-2.5 text-slate-400">or continue with</span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setGoogleNotice(true)}
                  className="w-full inline-flex items-center justify-center gap-2.5 rounded-xl border border-white/15 bg-white/5 px-4 py-2.5 text-xs font-semibold text-white hover:bg-white/10 transition-colors cursor-pointer"
                >
                  <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      fill="#4285F4"
                      d="M23.745 12.27c0-.79-.07-1.54-.19-2.27h-11.3v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
                    />
                    <path
                      fill="#34A853"
                      d="M12.255 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96h-3.98v3.09C3.515 21.3 7.565 24 12.255 24z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.525 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62h-3.98a11.86 11.86 0 000 10.76l3.98-3.09z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12.255 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C18.205 1.19 15.495 0 12.255 0c-4.69 0-8.74 2.7-10.71 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
                    />
                  </svg>
                  <span>Sign in with Google</span>
                </button>

                {googleNotice && (
                  <p className="rounded-xl border border-[#18BFFF]/35 bg-[#18BFFF]/10 px-3 py-2 text-[11px] text-slate-200 leading-relaxed">
                    Google OAuth sign-in activates once Google OAuth credentials are configured in
                    your environment. Use Email & Password above or{' '}
                    <button
                      type="button"
                      onClick={onContinueAsGuest}
                      className="font-semibold text-[#27E5FF] underline cursor-pointer"
                    >
                      continue directly to the workspace
                    </button>
                    .
                  </p>
                )}

                <p className="text-center text-xs text-slate-400 pt-1">
                  New to IntelliSummarize AI?{' '}
                  <button
                    type="button"
                    onClick={() => {
                      resetMessages();
                      setMode('signup');
                    }}
                    className="font-semibold text-[#27E5FF] hover:underline cursor-pointer"
                  >
                    Create an account
                  </button>
                </p>
              </form>
            )}

            {/* SIGN UP FORM */}
            {mode === 'signup' && (
              <form onSubmit={(e) => void handleSignupSubmit(e)} className="space-y-4">
                <div className="space-y-1.5">
                  <label htmlFor="su-name" className="block text-xs font-medium text-slate-200">
                    Full Name
                  </label>
                  <div className="relative">
                    <User className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                    <input
                      id="su-name"
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Alex Chen"
                      className="w-full rounded-xl border border-white/15 bg-[#080B24]/80 pl-10 pr-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-[#27E5FF] focus:outline-none"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="su-email" className="block text-xs font-medium text-slate-200">
                    Email address
                  </label>
                  <div className="relative">
                    <Mail className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                    <input
                      id="su-email"
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="alex@university.edu"
                      className="w-full rounded-xl border border-white/15 bg-[#080B24]/80 pl-10 pr-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-[#27E5FF] focus:outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <label htmlFor="su-pass" className="block text-xs font-medium text-slate-200">
                      Password
                    </label>
                    <input
                      id="su-pass"
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={8}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="8+ characters"
                      className="w-full rounded-xl border border-white/15 bg-[#080B24]/80 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-[#27E5FF] focus:outline-none"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label htmlFor="su-confirm" className="block text-xs font-medium text-slate-200">
                      Confirm Password
                    </label>
                    <input
                      id="su-confirm"
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={8}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Repeat password"
                      className="w-full rounded-xl border border-white/15 bg-[#080B24]/80 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-[#27E5FF] focus:outline-none"
                    />
                  </div>
                </div>

                <label className="flex items-start gap-2 text-xs text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={acceptTerms}
                    onChange={(e) => setAcceptTerms(e.target.checked)}
                    className="mt-0.5 rounded border-white/25 bg-[#080B24] accent-[#813BFF]"
                  />
                  <span>
                    I agree to the Terms of Service and Privacy Policy for private document
                    processing.
                  </span>
                </label>

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#813BFF] to-[#18BFFF] px-4 py-2.5 text-sm font-semibold text-white hover:opacity-95 disabled:opacity-50 transition-opacity cursor-pointer"
                >
                  {isSubmitting ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <span>Create Account</span>
                  )}
                </button>

                <p className="text-center text-xs text-slate-400">
                  Already have an account?{' '}
                  <button
                    type="button"
                    onClick={() => {
                      resetMessages();
                      setMode('login');
                    }}
                    className="font-semibold text-[#27E5FF] hover:underline cursor-pointer"
                  >
                    Sign in
                  </button>
                </p>
              </form>
            )}

            {/* EMAIL VERIFICATION STEP */}
            {mode === 'verify' && (
              <form onSubmit={(e) => void handleVerifyEmail(e)} className="space-y-4">
                <div className="space-y-1.5">
                  <label htmlFor="verify-code" className="block text-xs font-medium text-slate-200">
                    6-Digit Verification Code
                  </label>
                  <div className="relative">
                    <ShieldCheck className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                    <input
                      id="verify-code"
                      type="text"
                      required
                      value={verificationCodeInput}
                      onChange={(e) => setVerificationCodeInput(e.target.value)}
                      placeholder="123456"
                      className="w-full rounded-xl border border-white/15 bg-[#080B24]/80 pl-10 pr-3.5 py-2.5 font-mono text-sm tracking-widest text-white placeholder:text-slate-500 focus:border-[#27E5FF] focus:outline-none"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full rounded-xl bg-gradient-to-r from-[#813BFF] to-[#18BFFF] px-4 py-2.5 text-sm font-semibold text-white hover:opacity-95 disabled:opacity-50 cursor-pointer"
                >
                  {isSubmitting ? 'Verifying...' : 'Verify Email & Enter Dashboard'}
                </button>
                <button
                  type="button"
                  onClick={onContinueAsGuest}
                  className="w-full text-center text-xs text-slate-400 hover:text-white cursor-pointer"
                >
                  Verify later in Settings
                </button>
              </form>
            )}

            {/* FORGOT / RESET PASSWORD */}
            {mode === 'forgot' && (
              <form onSubmit={(e) => void handleForgotSubmit(e)} className="space-y-4">
                <div className="space-y-1.5">
                  <label htmlFor="fp-email" className="block text-xs font-medium text-slate-200">
                    Account Email
                  </label>
                  <input
                    id="fp-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@domain.com"
                    className="w-full rounded-xl border border-white/15 bg-[#080B24]/80 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-[#27E5FF] focus:outline-none"
                  />
                </div>

                {resetStep === 'confirm' && (
                  <>
                    <div className="space-y-1.5">
                      <label htmlFor="fp-code" className="block text-xs font-medium text-slate-200">
                        6-Digit Recovery Code
                      </label>
                      <div className="relative">
                        <KeyRound className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                        <input
                          id="fp-code"
                          type="text"
                          required
                          value={resetCode}
                          onChange={(e) => setResetCode(e.target.value)}
                          placeholder="123456"
                          className="w-full rounded-xl border border-white/15 bg-[#080B24]/80 pl-10 pr-3.5 py-2.5 font-mono text-sm tracking-widest text-white focus:border-[#27E5FF] focus:outline-none"
                        />
                      </div>
                    </div>
                    <div className="space-y-1.5">
                      <label htmlFor="fp-pass" className="block text-xs font-medium text-slate-200">
                        New Password (8+ characters)
                      </label>
                      <input
                        id="fp-pass"
                        type="password"
                        required
                        minLength={8}
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        placeholder="Enter new password"
                        className="w-full rounded-xl border border-white/15 bg-[#080B24]/80 px-3.5 py-2.5 text-sm text-white focus:border-[#27E5FF] focus:outline-none"
                      />
                    </div>
                  </>
                )}

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full rounded-xl bg-gradient-to-r from-[#813BFF] to-[#18BFFF] px-4 py-2.5 text-sm font-semibold text-white hover:opacity-95 disabled:opacity-50 cursor-pointer"
                >
                  {isSubmitting
                    ? 'Processing...'
                    : resetStep === 'request'
                      ? 'Send Recovery Code'
                      : 'Update Password'}
                </button>

                <p className="text-center text-xs text-slate-400">
                  <button
                    type="button"
                    onClick={() => {
                      resetMessages();
                      setResetStep('request');
                      setMode('login');
                    }}
                    className="font-semibold text-[#27E5FF] hover:underline cursor-pointer"
                  >
                    Back to Sign In
                  </button>
                </p>
              </form>
            )}
          </div>
        </motion.section>
      </main>
    </div>
  );
}
