export interface StudentProfile {
  uid: string;
  fullName: string;
  email: string;
  phone?: string;
  photoUrl?: string;
  college?: string;
  department?: string;
  degree?: string;
  semester: number;
  cgpa: number;
  bio?: string;
  location?: string;
  githubUrl?: string;
  linkedinUrl?: string;
  portfolioUrl?: string;
  targetRole?: string;
  interests?: string[];
  sampleSeeded: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PublicStudentCard {
  uid: string;
  fullName: string;
  college?: string;
  department?: string;
  degree?: string;
  semester: number;
  bio?: string;
  targetRole?: string;
  readinessScore: number;
  topSkills?: string[];
  projectCount: number;
  courseCount: number;
  updatedAt?: unknown;
}

export interface SkillItem {
  id: string;
  ownerId: string;
  name: string;
  category: 'technical' | 'soft';
  proficiency: number;
  targetProficiency: number;
  notes?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CourseItem {
  id: string;
  ownerId: string;
  title: string;
  platform: string;
  category: string;
  hoursCompleted: number;
  totalHours: number;
  progress: number;
  status: 'in_progress' | 'completed' | 'planned';
  completedDate?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AcademicRecord {
  id: string;
  ownerId: string;
  semesterLabel: string;
  semesterNumber: number;
  gpa: number;
  credits: number;
  highlights?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PortfolioItem {
  id: string;
  ownerId: string;
  kind: 'project' | 'achievement';
  title: string;
  description: string;
  issuerOrRole?: string;
  technologies?: string[];
  dateLabel?: string;
  linkUrl?: string;
  imageUrl?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface InterviewSession {
  id: string;
  ownerId: string;
  domain: string;
  question: string;
  answer: string;
  score: number;
  feedback: string;
  improvements?: string;
  createdAt?: unknown;
}

export interface CareerChatMessage {
  id: string;
  ownerId: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt?: unknown;
}

export type DashboardPage =
  | 'home'
  | 'profile'
  | 'academics'
  | 'skills'
  | 'learning'
  | 'projects'
  | 'career'
  | 'interview'
  | 'jobs'
  | 'resume';

export interface GroundedSource {
  url: string;
  title?: string;
}

export interface WorkspaceFileItem {
  id: string;
  name: string;
  mimeType: string;
  modifiedTime?: string;
  webViewLink?: string;
}
