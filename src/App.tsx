import { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  Award,
  BookOpen,
  Briefcase,
  Compass,
  Cpu,
  FileText,
  GraduationCap,
  LayoutDashboard,
  LogOut,
  MailCheck,
  Menu,
  MessageSquareCode,
  RefreshCw,
  UserCircle2,
  X,
} from 'lucide-react';
import {
  auth,
  checkGoogleRedirectResult,
  getFriendlyAuthError,
  registerWithEmail,
  resendVerificationEmail,
  sendResetPasswordEmail,
  signInWithEmail,
  signInWithGoogleBasic,
  signInWithGoogleDirectOAuth,
  signInWithGoogleIdToken,
  signInWithGoogleRedirect,
  signInWithGoogleWorkspace,
  signOutUser,
} from './lib/firebase.ts';
import {
  addAcademicRecord,
  addCareerChatMessage,
  addCourse,
  addInterviewSession,
  addPortfolioItem,
  addSkill,
  clearCareerChats,
  computeReadinessScore,
  deleteAcademicRecord,
  deleteCourse,
  deleteInterviewSession,
  deletePortfolioItem,
  deleteSkill,
  ensureStudentProfile,
  loadAllStudentData,
  seedSampleStudentPortfolio,
  syncPublicCard,
  updateAcademicRecord,
  updateCourse,
  updatePortfolioItem,
  updateSkill,
  updateStudentProfile,
} from './lib/firestoreService.ts';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { SignedOutLanding } from './components/SignedOutLanding.tsx';
import { PublicCardView } from './components/PublicCardView.tsx';
import { HomeDashboard } from './components/pages/HomeDashboard.tsx';
import { ProfilePage } from './components/pages/ProfilePage.tsx';
import { AcademicsPage } from './components/pages/AcademicsPage.tsx';
import { SkillsPage } from './components/pages/SkillsPage.tsx';
import { LearningPage } from './components/pages/LearningPage.tsx';
import { ProjectsPage } from './components/pages/ProjectsPage.tsx';
import { CareerAssistantPage } from './components/pages/CareerAssistantPage.tsx';
import { MockInterviewPage } from './components/pages/MockInterviewPage.tsx';
import { OpportunitiesPage } from './components/pages/OpportunitiesPage.tsx';
import { ResumePage } from './components/pages/ResumePage.tsx';
import type {
  AcademicRecord,
  CareerChatMessage,
  CourseItem,
  DashboardPage,
  InterviewSession,
  PortfolioItem,
  SkillItem,
  StudentProfile,
} from './types/student.ts';

const NAV_ITEMS: Array<{ id: DashboardPage; label: string; icon: typeof LayoutDashboard }> = [
  { id: 'home', label: 'Home Dashboard', icon: LayoutDashboard },
  { id: 'profile', label: 'My Profile', icon: UserCircle2 },
  { id: 'academics', label: 'Academic Details', icon: GraduationCap },
  { id: 'skills', label: 'Skills Overview', icon: Cpu },
  { id: 'learning', label: 'Learning Progress', icon: BookOpen },
  { id: 'projects', label: 'Projects & Achievements', icon: Award },
  { id: 'career', label: 'AI Career Assistant', icon: Compass },
  { id: 'interview', label: 'AI Mock Interview', icon: MessageSquareCode },
  { id: 'jobs', label: 'Internships & Jobs', icon: Briefcase },
  { id: 'resume', label: 'Resume Generator', icon: FileText },
];

function DashboardShell() {
  const [publicCardUid, setPublicCardUid] = useState<string | null>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('card');
  });

  const [isCheckingAuth, setIsCheckingAuth] = useState(true);
  const [user, setUser] = useState<User | null>(null);
  const [emailVerified, setEmailVerified] = useState(false);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [authNotice, setAuthNotice] = useState<string | null>(null);
  const [verifyNotice, setVerifyNotice] = useState<string | null>(null);

  const [activePage, setActivePage] = useState<DashboardPage>('home');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [loadingData, setLoadingData] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [globalError, setGlobalError] = useState<string | null>(null);

  const [profile, setProfile] = useState<StudentProfile | null>(null);
  const [skills, setSkills] = useState<SkillItem[]>([]);
  const [courses, setCourses] = useState<CourseItem[]>([]);
  const [academics, setAcademics] = useState<AcademicRecord[]>([]);
  const [projects, setProjects] = useState<PortfolioItem[]>([]);
  const [interviews, setInterviews] = useState<InterviewSession[]>([]);
  const [careerChats, setCareerChats] = useState<CareerChatMessage[]>([]);

  const fetchStudentWorkspace = useCallback(async (firebaseUser: User) => {
    setLoadingData(true);
    setGlobalError(null);
    try {
      const prof = await ensureStudentProfile(
        firebaseUser.uid,
        firebaseUser.email || '',
        firebaseUser.displayName || 'Student',
        firebaseUser.photoURL || ''
      );
      const data = await loadAllStudentData(firebaseUser.uid);
      setProfile(prof);
      setSkills(data.skills);
      setCourses(data.courses);
      setAcademics(data.academics);
      setProjects(data.projects);
      setInterviews(data.interviews);
      setCareerChats(data.careerChats);
    } catch (err) {
      setGlobalError(err instanceof Error ? err.message : 'Unable to load your student profile.');
    } finally {
      setLoadingData(false);
    }
  }, []);

  useEffect(() => {
    checkGoogleRedirectResult().catch((err) => {
      const friendly = getFriendlyAuthError(err);
      setAuthNotice(friendly.message);
    });

    const unsub = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setEmailVerified(Boolean(currentUser?.emailVerified));
      setIsCheckingAuth(false);
      if (currentUser && currentUser.emailVerified) {
        fetchStudentWorkspace(currentUser);
      } else if (!currentUser) {
        setProfile(null);
        setSkills([]);
        setCourses([]);
        setAcademics([]);
        setProjects([]);
        setInterviews([]);
        setCareerChats([]);
      }
    });
    return unsub;
  }, [fetchStudentWorkspace]);

  const readinessScore = useMemo(
    () => computeReadinessScore(profile, skills, courses, projects, interviews),
    [profile, skills, courses, projects, interviews]
  );

  useEffect(() => {
    if (!profile) return;
    const topSkills = [...skills]
      .sort((a, b) => b.proficiency - a.proficiency)
      .slice(0, 6)
      .map((s) => s.name);
    syncPublicCard(profile, readinessScore, topSkills, projects.length, courses.length).catch(() => {
      // Non-blocking background sync
    });
  }, [profile, skills, projects.length, courses.length, readinessScore]);

  const handleGoogleIdTokenSignIn = async (idToken: string) => {
    setIsSigningIn(true);
    setAuthNotice(null);
    try {
      await signInWithGoogleIdToken(idToken);
    } catch (err) {
      console.error('Google ID Token Sign-In failed:', err);
      const friendly = getFriendlyAuthError(err);
      setAuthNotice(friendly.message);
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleGoogleDirectOAuthSignIn = async () => {
    setIsSigningIn(true);
    setAuthNotice(null);
    try {
      await signInWithGoogleDirectOAuth();
    } catch (err) {
      console.error('Google Direct OAuth Sign-In failed:', err);
      const friendly = getFriendlyAuthError(err);
      setAuthNotice(friendly.message);
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setIsSigningIn(true);
    setAuthNotice(null);
    try {
      await signInWithGoogleBasic();
    } catch (err) {
      console.error('Google Sign-In failed:', err);
      const friendly = getFriendlyAuthError(err);
      setAuthNotice(friendly.message);
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleGoogleRedirectSignIn = async () => {
    setIsSigningIn(true);
    setAuthNotice(null);
    try {
      await signInWithGoogleRedirect();
    } catch (err) {
      console.error('Google Redirect Sign-In failed:', err);
      const friendly = getFriendlyAuthError(err);
      setAuthNotice(friendly.message);
      setIsSigningIn(false);
    }
  };

  const handleEmailSignIn = async (email: string, password: string) => {
    setIsSigningIn(true);
    setAuthNotice(null);
    try {
      await signInWithEmail(email, password);
    } catch (err) {
      const friendly = getFriendlyAuthError(err);
      setAuthNotice(friendly.message);
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleEmailRegister = async (fullName: string, email: string, password: string) => {
    setIsSigningIn(true);
    setAuthNotice(null);
    try {
      await registerWithEmail(fullName, email, password);
    } catch (err) {
      const friendly = getFriendlyAuthError(err);
      setAuthNotice(friendly.message);
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleForgotPassword = async (email: string) => {
    setAuthNotice(null);
    try {
      await sendResetPasswordEmail(email);
    } catch (err) {
      const friendly = getFriendlyAuthError(err);
      setAuthNotice(friendly.message);
    }
  };

  const handleReconnectWorkspace = async () => {
    await signInWithGoogleWorkspace();
  };

  const handleSignOut = async () => {
    await signOutUser();
  };

  const refreshData = async () => {
    if (!user) return;
    await fetchStudentWorkspace(user);
  };

  if (publicCardUid) {
    return (
      <PublicCardView
        uid={publicCardUid}
        onExit={() => {
          setPublicCardUid(null);
          const url = new URL(window.location.href);
          url.searchParams.delete('card');
          window.history.replaceState({}, '', url.toString());
        }}
      />
    );
  }

  if (isCheckingAuth) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <div className="w-10 h-10 rounded-full border-4 border-indigo-200 border-t-indigo-600 animate-spin" />
          <p className="text-sm font-medium text-slate-600">Checking session...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <SignedOutLanding
        onGoogleIdTokenSignIn={handleGoogleIdTokenSignIn}
        onGoogleDirectOAuthSignIn={handleGoogleDirectOAuthSignIn}
        onGoogleSignIn={handleGoogleSignIn}
        onGoogleRedirectSignIn={handleGoogleRedirectSignIn}
        onEmailSignIn={handleEmailSignIn}
        onEmailRegister={handleEmailRegister}
        onForgotPassword={handleForgotPassword}
        isSigningIn={isSigningIn}
        notice={authNotice}
      />
    );
  }

  if (!emailVerified) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-5">
          <div className="w-12 h-12 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center mx-auto">
            <MailCheck className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-xl font-bold text-slate-900">Verify Your Email Address</h2>
            <p className="text-sm text-slate-600 mt-2">
              We sent a verification link to <strong className="text-slate-900">{user.email}</strong>. Click the link in your inbox, then click Refresh below to enter your dashboard.
            </p>
          </div>
          {verifyNotice && (
            <div className="p-3 rounded-xl bg-indigo-50 border border-indigo-100 text-xs text-indigo-800">
              {verifyNotice}
            </div>
          )}
          <div className="space-y-2.5">
            <button
              type="button"
              onClick={async () => {
                await user.reload();
                if (auth.currentUser?.emailVerified) {
                  setEmailVerified(true);
                  fetchStudentWorkspace(auth.currentUser);
                } else {
                  setVerifyNotice('Still waiting for verification. Please check your inbox or spam folder.');
                }
              }}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-gradient-to-r from-blue-600 to-violet-600 rounded-xl cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
              I’ve Verified — Continue
            </button>
            <button
              type="button"
              onClick={async () => {
                await resendVerificationEmail();
                setVerifyNotice('Verification email sent again.');
              }}
              className="w-full px-4 py-2.5 text-sm font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl cursor-pointer"
            >
              Resend Verification Email
            </button>
            <button
              type="button"
              onClick={handleSignOut}
              className="w-full px-4 py-2 text-xs font-medium text-slate-500 hover:text-slate-800 cursor-pointer"
            >
              Sign Out & Use Another Account
            </button>
          </div>
        </div>
      </div>
    );
  }

  const currentNav = NAV_ITEMS.find((n) => n.id === activePage) || NAV_ITEMS[0];

  const handleSeedSample = async () => {
    if (!profile) return;
    setSeeding(true);
    try {
      await seedSampleStudentPortfolio(profile);
      await refreshData();
    } finally {
      setSeeding(false);
    }
  };

  const handleAddExtractedSkills = async (names: string[]) => {
    if (!user) return;
    const existingLower = new Set(skills.map((s) => s.name.toLowerCase()));
    for (const rawName of names.slice(0, 6)) {
      const clean = rawName.trim();
      if (clean && !existingLower.has(clean.toLowerCase())) {
        await addSkill(user.uid, {
          name: clean,
          category: 'technical',
          proficiency: 65,
          targetProficiency: 85,
          notes: 'Extracted from uploaded document',
        });
      }
    }
    await refreshData();
  };

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* Desktop Sidebar */}
      <aside className="no-print hidden lg:flex lg:flex-col lg:w-64 bg-white border-r border-slate-200 shrink-0 sticky top-0 h-screen">
        <div className="px-5 py-5 border-b border-slate-100">
          <span className="text-lg font-extrabold tracking-tight bg-gradient-to-r from-blue-600 to-violet-600 bg-clip-text text-transparent">
            StudentID Studio
          </span>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activePage === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActivePage(item.id)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors text-left cursor-pointer ${
                  isActive
                    ? 'bg-gradient-to-r from-blue-600 to-violet-600 text-white shadow-xs'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-100 space-y-3">
          {profile && (
            <div className="flex items-center gap-3">
              {profile.photoUrl ? (
                <img
                  src={profile.photoUrl}
                  alt={profile.fullName}
                  referrerPolicy="no-referrer"
                  className="w-9 h-9 rounded-full object-cover border border-slate-200 shrink-0"
                />
              ) : (
                <div className="w-9 h-9 rounded-full bg-indigo-100 text-indigo-700 flex items-center justify-center font-bold text-sm shrink-0">
                  {profile.fullName.charAt(0).toUpperCase()}
                </div>
              )}
              <div className="min-w-0">
                <p className="text-xs font-bold text-slate-900 truncate">{profile.fullName}</p>
                <p className="text-xs text-slate-500 truncate">{profile.email}</p>
              </div>
            </div>
          )}
          <button
            type="button"
            onClick={handleSignOut}
            className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="no-print fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-slate-900/40" onClick={() => setMobileMenuOpen(false)} />
          <aside className="relative w-72 max-w-[80vw] bg-white h-full flex flex-col z-10 shadow-xl">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <span className="text-lg font-extrabold bg-gradient-to-r from-blue-600 to-violet-600 bg-clip-text text-transparent">
                StudentID Studio
              </span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="p-1.5 text-slate-500 hover:text-slate-900"
                aria-label="Close navigation menu"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const isActive = activePage === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActivePage(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium text-left ${
                      isActive
                        ? 'bg-gradient-to-r from-blue-600 to-violet-600 text-white'
                        : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </nav>
            <div className="p-4 border-t border-slate-200">
              <button
                type="button"
                onClick={handleSignOut}
                className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold text-slate-700 bg-slate-100 rounded-xl"
              >
                <LogOut className="w-3.5 h-3.5" />
                Sign Out
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Viewport */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="no-print bg-white border-b border-slate-200 sticky top-0 z-30">
          <div className="max-w-7xl mx-auto px-4 sm:px-8 h-16 flex items-center justify-between gap-6">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                className="lg:hidden p-2 -ml-2 text-slate-600 hover:text-slate-900 rounded-xl"
                aria-label="Open navigation menu"
              >
                <Menu className="w-5 h-5" />
              </button>
              <h1 className="text-lg font-bold text-slate-900 truncate">{currentNav.label}</h1>
            </div>

            <div className="hidden md:flex items-center gap-2 text-xs text-slate-500">
              <span>Readiness</span>
              <span className="font-mono-num font-bold text-indigo-600">{readinessScore}%</span>
              <span aria-hidden="true">·</span>
              <span className="truncate max-w-xs">{profile?.targetRole || profile?.department || 'Student'}</span>
            </div>

            <div className="shrink-0">
              <button
                type="button"
                onClick={() => setActivePage('resume')}
                className="px-4 py-2 text-xs font-semibold text-white bg-gradient-to-r from-blue-600 to-violet-600 hover:from-blue-700 hover:to-violet-700 rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Resume Builder
              </button>
            </div>
          </div>
        </header>

        <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-8 py-8">
          {globalError && (
            <div className="mb-6 p-4 rounded-xl bg-rose-50 border border-rose-200 text-sm text-rose-700">
              {globalError.startsWith('{')
                ? 'Database permission check triggered. Please refresh or sign in again.'
                : globalError}
            </div>
          )}

          {loadingData || !profile ? (
            <div className="space-y-6 animate-pulse">
              <div className="h-44 bg-white border border-slate-200 rounded-2xl" />
              <div className="grid grid-cols-1 md:grid-cols-4 gap-5">
                <div className="h-28 bg-white border border-slate-200 rounded-2xl" />
                <div className="h-28 bg-white border border-slate-200 rounded-2xl" />
                <div className="h-28 bg-white border border-slate-200 rounded-2xl" />
                <div className="h-28 bg-white border border-slate-200 rounded-2xl" />
              </div>
            </div>
          ) : (
            <>
              {activePage === 'home' && (
                <HomeDashboard
                  profile={profile}
                  skills={skills}
                  courses={courses}
                  projects={projects}
                  interviews={interviews}
                  readinessScore={readinessScore}
                  seeding={seeding}
                  onSeedSample={handleSeedSample}
                  onNavigate={setActivePage}
                />
              )}

              {activePage === 'profile' && (
                <ProfilePage
                  profile={profile}
                  readinessScore={readinessScore}
                  onSaveProfile={async (updates) => {
                    await updateStudentProfile(user.uid, updates);
                    await refreshData();
                  }}
                  onOpenPublicCard={(uid) => setPublicCardUid(uid)}
                />
              )}

              {activePage === 'academics' && (
                <AcademicsPage
                  profile={profile}
                  academics={academics}
                  onAddAcademic={async (rec) => {
                    await addAcademicRecord(user.uid, rec);
                    await refreshData();
                  }}
                  onUpdateAcademic={async (id, updates) => {
                    await updateAcademicRecord(user.uid, id, updates);
                    await refreshData();
                  }}
                  onDeleteAcademic={async (id) => {
                    await deleteAcademicRecord(user.uid, id);
                    await refreshData();
                  }}
                  onAddExtractedSkills={handleAddExtractedSkills}
                />
              )}

              {activePage === 'skills' && (
                <SkillsPage
                  profile={profile}
                  skills={skills}
                  onAddSkill={async (s) => {
                    await addSkill(user.uid, s);
                    await refreshData();
                  }}
                  onUpdateSkill={async (id, updates) => {
                    await updateSkill(user.uid, id, updates);
                    await refreshData();
                  }}
                  onDeleteSkill={async (id) => {
                    await deleteSkill(user.uid, id);
                    await refreshData();
                  }}
                />
              )}

              {activePage === 'learning' && (
                <LearningPage
                  profile={profile}
                  courses={courses}
                  skills={skills}
                  onAddCourse={async (c) => {
                    await addCourse(user.uid, c);
                    await refreshData();
                  }}
                  onUpdateCourse={async (id, updates) => {
                    await updateCourse(user.uid, id, updates);
                    await refreshData();
                  }}
                  onDeleteCourse={async (id) => {
                    await deleteCourse(user.uid, id);
                    await refreshData();
                  }}
                  onReconnectWorkspace={handleReconnectWorkspace}
                />
              )}

              {activePage === 'projects' && (
                <ProjectsPage
                  profile={profile}
                  projects={projects}
                  skills={skills}
                  onAddPortfolioItem={async (item) => {
                    await addPortfolioItem(user.uid, item);
                    await refreshData();
                  }}
                  onUpdatePortfolioItem={async (id, updates) => {
                    await updatePortfolioItem(user.uid, id, updates);
                    await refreshData();
                  }}
                  onDeletePortfolioItem={async (id) => {
                    await deletePortfolioItem(user.uid, id);
                    await refreshData();
                  }}
                  onAddExtractedSkills={handleAddExtractedSkills}
                  onReconnectWorkspace={handleReconnectWorkspace}
                />
              )}

              {activePage === 'career' && (
                <CareerAssistantPage
                  profile={profile}
                  skills={skills}
                  courses={courses}
                  projects={projects}
                  messages={careerChats}
                  onSaveMessage={async (role, content) => {
                    await addCareerChatMessage(user.uid, role, content);
                    await refreshData();
                  }}
                  onClearMessages={async () => {
                    await clearCareerChats(
                      user.uid,
                      careerChats.map((m) => m.id)
                    );
                    await refreshData();
                  }}
                />
              )}

              {activePage === 'interview' && (
                <MockInterviewPage
                  profile={profile}
                  skills={skills}
                  interviews={interviews}
                  onSaveInterview={async (session) => {
                    await addInterviewSession(user.uid, session);
                    await refreshData();
                  }}
                  onDeleteInterview={async (id) => {
                    await deleteInterviewSession(user.uid, id);
                    await refreshData();
                  }}
                />
              )}

              {activePage === 'jobs' && <OpportunitiesPage profile={profile} skills={skills} />}

              {activePage === 'resume' && (
                <ResumePage
                  profile={profile}
                  skills={skills}
                  academics={academics}
                  projects={projects}
                  onReconnectWorkspace={handleReconnectWorkspace}
                />
              )}
            </>
          )}
        </main>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <DashboardShell />
    </ErrorBoundary>
  );
}
