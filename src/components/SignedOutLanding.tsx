import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  ShieldCheck,
  FileText,
  BarChart3,
  Award,
  Compass,
  Briefcase,
  Mail,
  Lock,
  User as UserIcon,
  ExternalLink,
  KeyRound,
  ArrowUpRight,
} from 'lucide-react';
import { GOOGLE_OAUTH_CLIENT_ID } from '../lib/firebase.ts';
import { ensureGoogleIdentityLoaded } from '../lib/googleIdentity.ts';

interface SignedOutLandingProps {
  onGoogleIdTokenSignIn: (idToken: string) => Promise<void>;
  onGoogleDirectOAuthSignIn: () => Promise<void>;
  onGoogleSignIn: () => void;
  onGoogleRedirectSignIn: () => void;
  onEmailSignIn: (email: string, password: string) => Promise<void>;
  onEmailRegister: (fullName: string, email: string, password: string) => Promise<void>;
  onForgotPassword: (email: string) => Promise<void>;
  isSigningIn: boolean;
  notice: string | null;
}

export function SignedOutLanding({
  onGoogleIdTokenSignIn,
  onGoogleDirectOAuthSignIn,
  onGoogleSignIn,
  onGoogleRedirectSignIn,
  onEmailSignIn,
  onEmailRegister,
  onForgotPassword,
  isSigningIn,
  notice,
}: SignedOutLandingProps) {
  const [authTab, setAuthTab] = useState<'google' | 'email'>('google');
  const [emailMode, setEmailMode] = useState<'login' | 'register'>('login');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [localStatus, setLocalStatus] = useState<string | null>(null);
  const [gisReady, setGisReady] = useState(false);

  const gisButtonRef = useRef<HTMLDivElement | null>(null);
  const idTokenCallbackRef = useRef(onGoogleIdTokenSignIn);
  idTokenCallbackRef.current = onGoogleIdTokenSignIn;

  const isInIframe = typeof window !== 'undefined' && window.self !== window.top;
  const currentUrl = typeof window !== 'undefined' ? window.location.href : '/';

  useEffect(() => {
    if (authTab !== 'google' || !GOOGLE_OAUTH_CLIENT_ID) return;
    let cancelled = false;

    ensureGoogleIdentityLoaded()
      .then((accounts) => {
        if (cancelled || !gisButtonRef.current) return;
        accounts.id.initialize({
          client_id: GOOGLE_OAUTH_CLIENT_ID,
          callback: (response) => {
            if (response.credential) {
              idTokenCallbackRef.current(response.credential);
            }
          },
          use_fedcm_for_prompt: true,
          itp_support: true,
        });
        gisButtonRef.current.innerHTML = '';
        accounts.id.renderButton(gisButtonRef.current, {
          type: 'standard',
          theme: 'outline',
          size: 'large',
          text: 'signin_with',
          shape: 'rectangular',
          logo_alignment: 'left',
          width: 300,
        });
        setGisReady(true);
      })
      .catch(() => {
        if (!cancelled) setGisReady(false);
      });

    return () => {
      cancelled = true;
    };
  }, [authTab]);

  const handleEmailSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setLocalStatus(null);
    if (!email.trim() || !password) {
      setLocalStatus('Please enter your email address and password.');
      return;
    }
    if (emailMode === 'register') {
      if (!fullName.trim()) {
        setLocalStatus('Please enter your full name.');
        return;
      }
      if (password.length < 6) {
        setLocalStatus('Password must be at least 6 characters.');
        return;
      }
      await onEmailRegister(fullName, email, password);
    } else {
      await onEmailSignIn(email, password);
    }
  };

  const handlePasswordReset = async () => {
    if (!email.trim()) {
      setLocalStatus('Enter your email address above first to receive a password reset link.');
      return;
    }
    await onForgotPassword(email);
    setLocalStatus('Password reset email sent. Check your inbox.');
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <header className="w-full bg-white border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between gap-8">
          <span className="text-lg font-bold tracking-tight bg-gradient-to-r from-blue-600 to-violet-600 bg-clip-text text-transparent whitespace-nowrap shrink-0">
            StudentID Studio
          </span>
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
            <a href="#identity" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
              Identity
            </a>
            <a href="#skills" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
              Skills
            </a>
            <a href="#career" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
              Career AI
            </a>
            <a href="#workspace" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
              Workspace
            </a>
          </nav>
          <button
            type="button"
            onClick={onGoogleDirectOAuthSignIn}
            disabled={isSigningIn}
            className="px-4 py-2 text-sm font-semibold text-white bg-gradient-to-r from-blue-600 to-violet-600 hover:from-blue-700 hover:to-violet-700 rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
          >
            {isSigningIn ? 'Signing in...' : 'Sign In'}
          </button>
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-6 py-10 lg:py-14">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
          <div className="lg:col-span-7 flex flex-col justify-center">
            <p className="text-sm font-semibold text-indigo-600 mb-3">
              Smart Student Profile Dashboard
            </p>
            <h1 className="text-4xl lg:text-5xl font-extrabold tracking-tight text-slate-900 leading-tight mb-4 text-balance">
              A Complete Digital Identity for Every Student
            </h1>
            <p className="text-base text-slate-600 leading-relaxed max-w-2xl mb-6">
              Sign in with your Google / Gmail account or Email & Password to manage your academic record, skills, learning hours, verified projects, AI career mentor, mock interviews, and Google Docs, Sheets, and Slides exports.
            </p>

            {/* Auth Method Container */}
            <div className="bg-white border border-slate-200 rounded-2xl p-6 max-w-xl space-y-5">
              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl">
                <button
                  type="button"
                  onClick={() => setAuthTab('google')}
                  className={`flex-1 py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                    authTab === 'google'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Google / Gmail Account
                </button>
                <button
                  type="button"
                  onClick={() => setAuthTab('email')}
                  className={`flex-1 py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                    authTab === 'email'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Email & Password
                </button>
              </div>

              {(notice || localStatus) && (
                <div
                  role="alert"
                  className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 leading-relaxed"
                >
                  {notice || localStatus}
                </div>
              )}

              {authTab === 'google' ? (
                <div className="space-y-4">
                  {/* Embedded Google Identity Services Button (FedCM / Inline) */}
                  {GOOGLE_OAUTH_CLIENT_ID && (
                    <div className="space-y-1.5">
                      <div ref={gisButtonRef} className="min-h-[44px] flex items-center" />
                      {gisReady && (
                        <p className="text-xs text-slate-500">
                          Recommended: Uses Google One-Tap / FedCM directly without Firebase pop-up handlers.
                        </p>
                      )}
                    </div>
                  )}

                  {/* Direct OAuth & Backup Google Methods */}
                  <div className="flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      onClick={onGoogleDirectOAuthSignIn}
                      disabled={isSigningIn}
                      className="gsi-material-button"
                    >
                      <div className="gsi-material-button-content-wrapper">
                        <div className="gsi-material-button-icon">
                          <svg
                            version="1.1"
                            xmlns="http://www.w3.org/2000/svg"
                            viewBox="0 0 48 48"
                            style={{ display: 'block' }}
                          >
                            <path
                              fill="#EA4335"
                              d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                            />
                            <path
                              fill="#4285F4"
                              d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                            />
                            <path
                              fill="#FBBC05"
                              d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                            />
                            <path
                              fill="#34A853"
                              d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                            />
                          </svg>
                        </div>
                        <span className="gsi-material-button-contents">
                          {isSigningIn ? 'Connecting Google...' : 'Google Direct OAuth'}
                        </span>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={onGoogleSignIn}
                      disabled={isSigningIn}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors cursor-pointer disabled:opacity-60"
                    >
                      <KeyRound className="w-3.5 h-3.5" />
                      Firebase Pop-up
                    </button>

                    <button
                      type="button"
                      onClick={onGoogleRedirectSignIn}
                      disabled={isSigningIn}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 rounded-xl transition-colors cursor-pointer disabled:opacity-60"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      Redirect Sign-In
                    </button>
                  </div>

                  {isInIframe && (
                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs text-slate-600">
                        Preview frame blocking Google sign-in? Open directly in a browser tab.
                      </p>
                      <a
                        href={currentUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg whitespace-nowrap"
                      >
                        Open in New Tab
                        <ArrowUpRight className="w-3.5 h-3.5" />
                      </a>
                    </div>
                  )}

                  <p className="text-xs text-slate-500 flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-blue-600 shrink-0" />
                    <span>
                      Works directly with your Google / Gmail account without needing Firebase Console setup.
                    </span>
                  </p>
                </div>
              ) : (
                <form onSubmit={handleEmailSubmit} className="space-y-3.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-slate-800">
                      {emailMode === 'login' ? 'Sign in with Email' : 'Create Student Account'}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setEmailMode(emailMode === 'login' ? 'register' : 'login');
                        setLocalStatus(null);
                      }}
                      className="font-semibold text-indigo-600 hover:text-indigo-800 cursor-pointer"
                    >
                      {emailMode === 'login' ? 'Need an account? Register' : 'Already have an account? Sign In'}
                    </button>
                  </div>

                  {emailMode === 'register' && (
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1">Full Name</label>
                      <div className="relative">
                        <UserIcon className="w-4 h-4 text-slate-400 absolute left-3.5 top-2.5" />
                        <input
                          type="text"
                          required
                          value={fullName}
                          onChange={(e) => setFullName(e.target.value)}
                          placeholder="Alex Rivera"
                          className="w-full pl-10 pr-3.5 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
                        />
                      </div>
                    </div>
                  )}

                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                      Gmail or Email Address
                    </label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-2.5" />
                      <input
                        type="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="student@gmail.com"
                        className="w-full pl-10 pr-3.5 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      />
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-xs font-semibold text-slate-600">Password</label>
                      {emailMode === 'login' && (
                        <button
                          type="button"
                          onClick={handlePasswordReset}
                          className="text-xs font-medium text-indigo-600 hover:underline cursor-pointer"
                        >
                          Forgot password?
                        </button>
                      )}
                    </div>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-2.5" />
                      <input
                        type="password"
                        required
                        minLength={6}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Minimum 6 characters"
                        className="w-full pl-10 pr-3.5 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={isSigningIn}
                    className="w-full py-2.5 text-sm font-semibold text-white bg-gradient-to-r from-blue-600 to-violet-600 hover:from-blue-700 hover:to-violet-700 rounded-xl transition-colors cursor-pointer disabled:opacity-60"
                  >
                    {isSigningIn
                      ? 'Please wait...'
                      : emailMode === 'login'
                        ? 'Sign In with Email'
                        : 'Register & Verify Email'}
                  </button>
                </form>
              )}
            </div>
          </div>

          <div className="lg:col-span-5 flex">
            <div className="w-full rounded-2xl overflow-hidden border border-slate-200 bg-white flex flex-col">
              <div className="relative h-64 lg:h-72 bg-gradient-to-br from-blue-600 to-violet-700">
                <img
                  src="/src/assets/images/student_hero_banner_1797416576136.jpg"
                  alt="Modern university collaborative engineering studio"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-slate-900/75 via-slate-900/20 to-transparent" />
                <div className="absolute bottom-5 left-5 right-5 text-white">
                  <p className="text-xs font-medium text-blue-200 mb-1">Unified Student Workspace</p>
                  <p className="text-lg font-bold leading-snug">
                    Track Academics, Skills, Projects & Career Readiness
                  </p>
                </div>
              </div>
              <div className="p-6 space-y-4 flex-1 flex flex-col justify-between">
                <div className="space-y-3 text-sm text-slate-600">
                  <div className="flex items-start gap-3">
                    <BarChart3 className="w-4 h-4 text-blue-600 mt-0.5 shrink-0" />
                    <span>Interactive skill charts, semester GPA trends, and peer progress benchmarks.</span>
                  </div>
                  <div className="flex items-start gap-3">
                    <Compass className="w-4 h-4 text-indigo-600 mt-0.5 shrink-0" />
                    <span>AI Career Mentor, live internship search grounding, and domain mock interviews.</span>
                  </div>
                  <div className="flex items-start gap-3">
                    <FileText className="w-4 h-4 text-violet-600 mt-0.5 shrink-0" />
                    <span>ATS Resume Builder, transcript PDF analysis, and QR digital student card.</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        <section id="identity" className="mt-14 pt-10 border-t border-slate-200 grid grid-cols-1 md:grid-cols-4 gap-6">
          <div id="skills" className="bg-white border border-slate-200 rounded-2xl p-6">
            <BarChart3 className="w-6 h-6 text-blue-600 mb-3" />
            <h2 className="text-base font-bold text-slate-900 mb-1.5">Skills & Learning</h2>
            <p className="text-sm text-slate-600">
              Track technical and soft skill growth, course hours, and sync directly to Google Sheets.
            </p>
          </div>
          <div className="bg-white border border-slate-200 rounded-2xl p-6">
            <Award className="w-6 h-6 text-indigo-600 mb-3" />
            <h2 className="text-base font-bold text-slate-900 mb-1.5">Verified Portfolio</h2>
            <p className="text-sm text-slate-600">
              Showcase projects and certificates, analyze documents, and export pitch decks to Google Slides.
            </p>
          </div>
          <div id="career" className="bg-white border border-slate-200 rounded-2xl p-6">
            <Briefcase className="w-6 h-6 text-violet-600 mb-3" />
            <h2 className="text-base font-bold text-slate-900 mb-1.5">AI Career & Interviews</h2>
            <p className="text-sm text-slate-600">
              Practice domain mock interviews, match live internships, and plan your learning roadmap.
            </p>
          </div>
          <div id="workspace" className="bg-white border border-slate-200 rounded-2xl p-6">
            <FileText className="w-6 h-6 text-blue-600 mb-3" />
            <h2 className="text-base font-bold text-slate-900 mb-1.5">Resume & QR Card</h2>
            <p className="text-sm text-slate-600">
              Generate an ATS-ready resume in Google Docs and share your scannable QR student profile.
            </p>
          </div>
        </section>
      </main>
    </div>
  );
}
