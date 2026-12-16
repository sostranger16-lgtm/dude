import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  addDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  limit,
  orderBy,
  serverTimestamp,
  writeBatch,
} from 'firebase/firestore';
import { auth, db } from './firebase.ts';
import type {
  AcademicRecord,
  CareerChatMessage,
  CourseItem,
  InterviewSession,
  PortfolioItem,
  PublicStudentCard,
  SkillItem,
  StudentProfile,
} from '../types/student.ts';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export function computeReadinessScore(
  profile: StudentProfile | null,
  skills: SkillItem[],
  courses: CourseItem[],
  projects: PortfolioItem[],
  interviews: InterviewSession[]
): number {
  if (!profile) return 0;
  const gpaScore = Math.min(20, ((profile.cgpa || 0) / 10) * 20);
  const avgSkill =
    skills.length > 0
      ? skills.reduce((acc, s) => acc + s.proficiency, 0) / skills.length
      : 0;
  const skillScore = Math.min(25, (avgSkill / 100) * 25 + Math.min(5, skills.length * 0.8));
  const completedCourses = courses.filter((c) => c.status === 'completed').length;
  const totalHours = courses.reduce((acc, c) => acc + (c.hoursCompleted || 0), 0);
  const learningScore = Math.min(20, completedCourses * 4 + totalHours * 0.12);
  const projectScore = Math.min(20, projects.length * 5);
  const avgInterview =
    interviews.length > 0
      ? interviews.reduce((acc, i) => acc + i.score, 0) / interviews.length
      : 0;
  const interviewScore = interviews.length > 0 ? Math.min(15, (avgInterview / 100) * 15) : 0;
  return Math.round(Math.min(100, gpaScore + skillScore + learningScore + projectScore + interviewScore));
}

export async function ensureStudentProfile(
  uid: string,
  email: string,
  displayName: string,
  photoUrl: string
): Promise<StudentProfile> {
  const path = `students/${uid}`;
  try {
    const ref = doc(db, 'students', uid);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      return snap.data() as StudentProfile;
    }

    const initialProfile: StudentProfile = {
      uid,
      fullName: (displayName || email.split('@')[0] || 'Student').slice(0, 120),
      email: email.slice(0, 160),
      phone: '',
      photoUrl: (photoUrl || '').slice(0, 500),
      college: '',
      department: '',
      degree: 'B.Tech / B.S.',
      semester: 1,
      cgpa: 0,
      bio: '',
      location: '',
      githubUrl: '',
      linkedinUrl: '',
      portfolioUrl: '',
      targetRole: '',
      interests: [],
      sampleSeeded: false,
    };

    await setDoc(ref, {
      ...initialProfile,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await syncPublicCard(initialProfile, 0, [], 0, 0);
    return initialProfile;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateStudentProfile(
  uid: string,
  updates: Partial<StudentProfile>
): Promise<void> {
  const path = `students/${uid}`;
  try {
    const ref = doc(db, 'students', uid);
    const payload: Record<string, unknown> = {
      updatedAt: serverTimestamp(),
    };
    const allowedKeys: Array<keyof StudentProfile> = [
      'fullName',
      'email',
      'phone',
      'photoUrl',
      'college',
      'department',
      'degree',
      'semester',
      'cgpa',
      'bio',
      'location',
      'githubUrl',
      'linkedinUrl',
      'portfolioUrl',
      'targetRole',
      'interests',
      'sampleSeeded',
    ];
    for (const key of allowedKeys) {
      if (updates[key] !== undefined) {
        if (key === 'interests' && Array.isArray(updates.interests)) {
          payload[key] = updates.interests.slice(0, 15).map((i) => String(i).slice(0, 80));
        } else {
          payload[key] = updates[key];
        }
      }
    }
    await updateDoc(ref, payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function syncPublicCard(
  profile: StudentProfile,
  readinessScore: number,
  topSkills: string[],
  projectCount: number,
  courseCount: number
): Promise<void> {
  const path = `publicProfiles/${profile.uid}`;
  try {
    const ref = doc(db, 'publicProfiles', profile.uid);
    await setDoc(ref, {
      uid: profile.uid,
      fullName: (profile.fullName || 'Student').slice(0, 120),
      college: (profile.college || '').slice(0, 160),
      department: (profile.department || '').slice(0, 120),
      degree: (profile.degree || '').slice(0, 100),
      semester: Math.min(12, Math.max(1, Number(profile.semester) || 1)),
      bio: (profile.bio || '').slice(0, 1000),
      targetRole: (profile.targetRole || '').slice(0, 120),
      readinessScore: Math.min(100, Math.max(0, Math.round(readinessScore))),
      topSkills: topSkills.slice(0, 10).map((s) => s.slice(0, 80)),
      projectCount: Math.max(0, projectCount),
      courseCount: Math.max(0, courseCount),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function getPublicStudentCard(uid: string): Promise<PublicStudentCard | null> {
  const path = `publicProfiles/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'publicProfiles', uid));
    return snap.exists() ? (snap.data() as PublicStudentCard) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function loadAllStudentData(uid: string): Promise<{
  skills: SkillItem[];
  courses: CourseItem[];
  academics: AcademicRecord[];
  projects: PortfolioItem[];
  interviews: InterviewSession[];
  careerChats: CareerChatMessage[];
}> {
  try {
    const [skillsSnap, coursesSnap, academicsSnap, projectsSnap, interviewsSnap, chatsSnap] =
      await Promise.all([
        getDocs(query(collection(db, `students/${uid}/skills`), where('ownerId', '==', uid), limit(50))),
        getDocs(query(collection(db, `students/${uid}/courses`), where('ownerId', '==', uid), limit(50))),
        getDocs(query(collection(db, `students/${uid}/academics`), where('ownerId', '==', uid), limit(24))),
        getDocs(query(collection(db, `students/${uid}/projects`), where('ownerId', '==', uid), limit(50))),
        getDocs(
          query(
            collection(db, `students/${uid}/interviews`),
            where('ownerId', '==', uid),
            orderBy('createdAt', 'desc'),
            limit(25)
          )
        ),
        getDocs(
          query(
            collection(db, `students/${uid}/careerChats`),
            where('ownerId', '==', uid),
            orderBy('createdAt', 'asc'),
            limit(40)
          )
        ),
      ]);

    const skills = skillsSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SkillItem, 'id'>) }));
    const courses = coursesSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CourseItem, 'id'>) }));
    const academics = academicsSnap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<AcademicRecord, 'id'>) }))
      .sort((a, b) => a.semesterNumber - b.semesterNumber);
    const projects = projectsSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PortfolioItem, 'id'>) }));
    const interviews = interviewsSnap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<InterviewSession, 'id'>),
    }));
    const careerChats = chatsSnap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<CareerChatMessage, 'id'>),
    }));

    return { skills, courses, academics, projects, interviews, careerChats };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, `students/${uid}`);
  }
}

// CRUD helpers
export async function addSkill(uid: string, skill: Omit<SkillItem, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>): Promise<string> {
  const path = `students/${uid}/skills`;
  try {
    const res = await addDoc(collection(db, path), {
      ownerId: uid,
      name: skill.name.slice(0, 80),
      category: skill.category,
      proficiency: Math.min(100, Math.max(0, Number(skill.proficiency))),
      targetProficiency: Math.min(100, Math.max(0, Number(skill.targetProficiency))),
      notes: (skill.notes || '').slice(0, 300),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return res.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateSkill(uid: string, id: string, updates: Partial<SkillItem>): Promise<void> {
  const path = `students/${uid}/skills/${id}`;
  try {
    await updateDoc(doc(db, `students/${uid}/skills`, id), {
      name: updates.name?.slice(0, 80),
      category: updates.category,
      proficiency: updates.proficiency !== undefined ? Math.min(100, Math.max(0, Number(updates.proficiency))) : undefined,
      targetProficiency:
        updates.targetProficiency !== undefined
          ? Math.min(100, Math.max(0, Number(updates.targetProficiency)))
          : undefined,
      notes: (updates.notes ?? '').slice(0, 300),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteSkill(uid: string, id: string): Promise<void> {
  const path = `students/${uid}/skills/${id}`;
  try {
    await deleteDoc(doc(db, `students/${uid}/skills`, id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function addCourse(uid: string, course: Omit<CourseItem, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>): Promise<string> {
  const path = `students/${uid}/courses`;
  try {
    const res = await addDoc(collection(db, path), {
      ownerId: uid,
      title: course.title.slice(0, 140),
      platform: course.platform.slice(0, 80),
      category: course.category.slice(0, 60),
      hoursCompleted: Math.max(0, Number(course.hoursCompleted)),
      totalHours: Math.max(1, Number(course.totalHours)),
      progress: Math.min(100, Math.max(0, Number(course.progress))),
      status: course.status,
      completedDate: (course.completedDate || '').slice(0, 30),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return res.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateCourse(uid: string, id: string, updates: Partial<CourseItem>): Promise<void> {
  const path = `students/${uid}/courses/${id}`;
  try {
    await updateDoc(doc(db, `students/${uid}/courses`, id), {
      title: updates.title?.slice(0, 140),
      platform: updates.platform?.slice(0, 80),
      category: updates.category?.slice(0, 60),
      hoursCompleted: Math.max(0, Number(updates.hoursCompleted ?? 0)),
      totalHours: Math.max(1, Number(updates.totalHours ?? 1)),
      progress: Math.min(100, Math.max(0, Number(updates.progress ?? 0))),
      status: updates.status,
      completedDate: (updates.completedDate ?? '').slice(0, 30),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteCourse(uid: string, id: string): Promise<void> {
  const path = `students/${uid}/courses/${id}`;
  try {
    await deleteDoc(doc(db, `students/${uid}/courses`, id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function addAcademicRecord(
  uid: string,
  record: Omit<AcademicRecord, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>
): Promise<string> {
  const path = `students/${uid}/academics`;
  try {
    const res = await addDoc(collection(db, path), {
      ownerId: uid,
      semesterLabel: record.semesterLabel.slice(0, 40),
      semesterNumber: Math.min(12, Math.max(1, Number(record.semesterNumber))),
      gpa: Math.min(10, Math.max(0, Number(record.gpa))),
      credits: Math.min(60, Math.max(0, Number(record.credits))),
      highlights: (record.highlights || '').slice(0, 400),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return res.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateAcademicRecord(
  uid: string,
  id: string,
  updates: Partial<AcademicRecord>
): Promise<void> {
  const path = `students/${uid}/academics/${id}`;
  try {
    await updateDoc(doc(db, `students/${uid}/academics`, id), {
      semesterLabel: updates.semesterLabel?.slice(0, 40),
      semesterNumber: Math.min(12, Math.max(1, Number(updates.semesterNumber ?? 1))),
      gpa: Math.min(10, Math.max(0, Number(updates.gpa ?? 0))),
      credits: Math.min(60, Math.max(0, Number(updates.credits ?? 0))),
      highlights: (updates.highlights ?? '').slice(0, 400),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteAcademicRecord(uid: string, id: string): Promise<void> {
  const path = `students/${uid}/academics/${id}`;
  try {
    await deleteDoc(doc(db, `students/${uid}/academics`, id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function addPortfolioItem(
  uid: string,
  item: Omit<PortfolioItem, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>
): Promise<string> {
  const path = `students/${uid}/projects`;
  try {
    const res = await addDoc(collection(db, path), {
      ownerId: uid,
      kind: item.kind,
      title: item.title.slice(0, 140),
      description: item.description.slice(0, 1500),
      issuerOrRole: (item.issuerOrRole || '').slice(0, 120),
      technologies: (item.technologies || []).slice(0, 12).map((t) => String(t).slice(0, 80)),
      dateLabel: (item.dateLabel || '').slice(0, 40),
      linkUrl: (item.linkUrl || '').slice(0, 400),
      imageUrl: (item.imageUrl || '').slice(0, 400),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return res.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updatePortfolioItem(
  uid: string,
  id: string,
  updates: Partial<PortfolioItem>
): Promise<void> {
  const path = `students/${uid}/projects/${id}`;
  try {
    await updateDoc(doc(db, `students/${uid}/projects`, id), {
      kind: updates.kind,
      title: updates.title?.slice(0, 140),
      description: updates.description?.slice(0, 1500),
      issuerOrRole: (updates.issuerOrRole ?? '').slice(0, 120),
      technologies: (updates.technologies || []).slice(0, 12).map((t) => String(t).slice(0, 80)),
      dateLabel: (updates.dateLabel ?? '').slice(0, 40),
      linkUrl: (updates.linkUrl ?? '').slice(0, 400),
      imageUrl: (updates.imageUrl ?? '').slice(0, 400),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deletePortfolioItem(uid: string, id: string): Promise<void> {
  const path = `students/${uid}/projects/${id}`;
  try {
    await deleteDoc(doc(db, `students/${uid}/projects`, id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function addInterviewSession(
  uid: string,
  session: Omit<InterviewSession, 'id' | 'ownerId' | 'createdAt'>
): Promise<string> {
  const path = `students/${uid}/interviews`;
  try {
    const res = await addDoc(collection(db, path), {
      ownerId: uid,
      domain: session.domain.slice(0, 80),
      question: session.question.slice(0, 1000),
      answer: session.answer.slice(0, 3000),
      score: Math.min(100, Math.max(0, Number(session.score))),
      feedback: session.feedback.slice(0, 2000),
      improvements: (session.improvements || '').slice(0, 1500),
      createdAt: serverTimestamp(),
    });
    return res.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteInterviewSession(uid: string, id: string): Promise<void> {
  const path = `students/${uid}/interviews/${id}`;
  try {
    await deleteDoc(doc(db, `students/${uid}/interviews`, id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function addCareerChatMessage(
  uid: string,
  role: 'user' | 'assistant',
  content: string
): Promise<string> {
  const path = `students/${uid}/careerChats`;
  try {
    const res = await addDoc(collection(db, path), {
      ownerId: uid,
      role,
      content: content.slice(0, 8000),
      createdAt: serverTimestamp(),
    });
    return res.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function clearCareerChats(uid: string, messageIds: string[]): Promise<void> {
  const path = `students/${uid}/careerChats`;
  try {
    const batch = writeBatch(db);
    for (const id of messageIds.slice(0, 50)) {
      batch.delete(doc(db, path, id));
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// Explicit 1-click realistic sample data seeding (guarded by profile.sampleSeeded flag)
export async function seedSampleStudentPortfolio(profile: StudentProfile): Promise<void> {
  const uid = profile.uid;
  const path = `students/${uid}`;
  try {
    const batch = writeBatch(db);
    const studentRef = doc(db, 'students', uid);

    batch.update(studentRef, {
      college: profile.college || 'Pacific Institute of Technology',
      department: profile.department || 'Computer Science & Engineering',
      degree: profile.degree || 'B.Tech in Computer Science',
      semester: profile.semester > 1 ? profile.semester : 6,
      cgpa: profile.cgpa > 0 ? profile.cgpa : 8.92,
      bio:
        profile.bio ||
        'Junior Computer Science student passionate about full-stack systems, applied machine learning, and scalable cloud architecture. Building real-world products and mentoring peers.',
      location: profile.location || 'San Francisco Bay Area, CA',
      targetRole: profile.targetRole || 'Full-Stack & AI Software Engineer Intern',
      interests:
        profile.interests && profile.interests.length > 0
          ? profile.interests
          : ['Distributed Systems', 'Applied AI & LLMs', 'Full-Stack Web', 'Open Source', 'Product Design'],
      githubUrl: profile.githubUrl || 'https://github.com/student-portfolio',
      linkedinUrl: profile.linkedinUrl || 'https://linkedin.com/in/student-portfolio',
      sampleSeeded: true,
      updatedAt: serverTimestamp(),
    });

    const sampleSkills: Array<Omit<SkillItem, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>> = [
      { name: 'TypeScript & React', category: 'technical', proficiency: 88, targetProficiency: 95, notes: 'Production SPAs & hooks' },
      { name: 'Python & FastAPI', category: 'technical', proficiency: 84, targetProficiency: 90, notes: 'ML pipelines & REST APIs' },
      { name: 'SQL & Data Modeling', category: 'technical', proficiency: 80, targetProficiency: 90, notes: 'Query optimization & schemas' },
      { name: 'Machine Learning', category: 'technical', proficiency: 72, targetProficiency: 88, notes: 'PyTorch & scikit-learn' },
      { name: 'Cloud & Docker', category: 'technical', proficiency: 68, targetProficiency: 85, notes: 'Containers & CI/CD' },
      { name: 'System Design', category: 'technical', proficiency: 62, targetProficiency: 82, notes: 'Caching & microservices' },
      { name: 'Technical Communication', category: 'soft', proficiency: 86, targetProficiency: 92, notes: 'Design docs & demos' },
      { name: 'Team Leadership', category: 'soft', proficiency: 78, targetProficiency: 88, notes: 'Hackathon & club lead' },
    ];

    for (const s of sampleSkills) {
      const ref = doc(collection(db, `students/${uid}/skills`));
      batch.set(ref, { ...s, ownerId: uid, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
    }

    const sampleCourses: Array<Omit<CourseItem, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>> = [
      {
        title: 'Distributed Cloud Architectures',
        platform: 'Coursera',
        category: 'Cloud Systems',
        hoursCompleted: 36,
        totalHours: 36,
        progress: 100,
        status: 'completed',
        completedDate: '2026-09-18',
      },
      {
        title: 'Applied Deep Learning Specialization',
        platform: 'DeepLearning.AI',
        category: 'AI & ML',
        hoursCompleted: 28,
        totalHours: 40,
        progress: 70,
        status: 'in_progress',
        completedDate: '',
      },
      {
        title: 'Data Structures & Graph Algorithms',
        platform: 'University Core',
        category: 'Algorithms',
        hoursCompleted: 45,
        totalHours: 45,
        progress: 100,
        status: 'completed',
        completedDate: '2026-05-12',
      },
      {
        title: 'Modern Database Internals',
        platform: 'MIT OpenCourseWare',
        category: 'Databases',
        hoursCompleted: 14,
        totalHours: 32,
        progress: 44,
        status: 'in_progress',
        completedDate: '',
      },
    ];

    for (const c of sampleCourses) {
      const ref = doc(collection(db, `students/${uid}/courses`));
      batch.set(ref, { ...c, ownerId: uid, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
    }

    const sampleAcademics: Array<Omit<AcademicRecord, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>> = [
      { semesterLabel: 'Sem 1', semesterNumber: 1, gpa: 8.4, credits: 20, highlights: 'Programming Fundamentals, Calculus' },
      { semesterLabel: 'Sem 2', semesterNumber: 2, gpa: 8.65, credits: 22, highlights: 'Data Structures, Discrete Math' },
      { semesterLabel: 'Sem 3', semesterNumber: 3, gpa: 8.8, credits: 22, highlights: 'Operating Systems, DBMS' },
      { semesterLabel: 'Sem 4', semesterNumber: 4, gpa: 9.05, credits: 24, highlights: 'Computer Networks, Algorithms' },
      { semesterLabel: 'Sem 5', semesterNumber: 5, gpa: 9.2, credits: 24, highlights: 'Machine Learning, Software Engineering' },
    ];

    for (const a of sampleAcademics) {
      const ref = doc(collection(db, `students/${uid}/academics`));
      batch.set(ref, { ...a, ownerId: uid, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
    }

    const samplePortfolio: Array<Omit<PortfolioItem, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>> = [
      {
        kind: 'project',
        title: 'CampusPulse AI Academic Predictor',
        description:
          'Built a predictive academic engagement platform using Python, React, and gradient-boosted models to identify study bottlenecks early across 4,800+ simulated course profiles.',
        issuerOrRole: 'Lead Full-Stack Developer',
        technologies: ['React', 'TypeScript', 'Python', 'Scikit-Learn'],
        dateLabel: 'Oct 2026',
        linkUrl: 'https://github.com/student-portfolio/campuspulse',
        imageUrl: '/src/assets/images/project_ai_analytics_1797416576176.jpg',
      },
      {
        kind: 'project',
        title: 'EdgeMesh API Gateway & Telemetry',
        description:
          'Designed a low-latency distributed API gateway prototype with health checks, circuit breaking, and real-time node topology dashboards.',
        issuerOrRole: 'Systems Architect',
        technologies: ['Node.js', 'Docker', 'PostgreSQL', 'Redis'],
        dateLabel: 'Aug 2026',
        linkUrl: 'https://github.com/student-portfolio/edgemesh',
        imageUrl: '/src/assets/images/project_cloud_system_1797416576156.jpg',
      },
      {
        kind: 'project',
        title: 'StudySync Smart Planner App',
        description:
          'Responsive study schedule and Pomodoro companion helping college cohorts balance coursework deadlines and lab sessions.',
        issuerOrRole: 'Creator & UI Designer',
        technologies: ['TypeScript', 'Tailwind CSS', 'Firebase'],
        dateLabel: 'May 2026',
        linkUrl: 'https://github.com/student-portfolio/studysync',
        imageUrl: '/src/assets/images/project_mobile_app_1797416576970.jpg',
      },
      {
        kind: 'achievement',
        title: '1st Place — National University Cloud Hackathon',
        description:
          'Led a 3-person engineering team to build an accessible campus transit assistant in 36 hours, beating 140+ competing teams.',
        issuerOrRole: 'National Tech Consortium',
        technologies: ['Cloud Functions', 'React', 'AI API'],
        dateLabel: 'Nov 2026',
        linkUrl: '',
        imageUrl: '',
      },
      {
        kind: 'achievement',
        title: 'Dean’s Merit List & Honours Scholarship',
        description:
          'Awarded top 5% academic standing across the Department of Computer Science & Engineering for 3 consecutive semesters.',
        issuerOrRole: 'Pacific Institute of Technology',
        technologies: ['Academic Excellence'],
        dateLabel: 'Jun 2026',
        linkUrl: '',
        imageUrl: '',
      },
    ];

    for (const p of samplePortfolio) {
      const ref = doc(collection(db, `students/${uid}/projects`));
      batch.set(ref, { ...p, ownerId: uid, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}
