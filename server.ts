import express, { type Request, type Response, type NextFunction } from 'express';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';
import { initializeApp, getApps, getApp } from 'firebase-admin/app';
import { getAuth, type DecodedIdToken } from 'firebase-admin/auth';
import firebaseConfig from './firebase-applet-config.json';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const adminApp = getApps().length
  ? getApp()
  : initializeApp({
      projectId: firebaseConfig.projectId,
    });

const adminAuth = getAuth(adminApp);

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: { 'User-Agent': 'aistudio-build' },
  },
});

interface AuthRequest extends Request {
  user?: DecodedIdToken;
}

const requireAuth = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required. Please sign in with Google.' });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'Authentication token is empty.' });
    return;
  }

  try {
    req.user = await adminAuth.verifyIdToken(token);
    next();
  } catch (error) {
    console.error('Firebase token verification error:', error);
    res.status(401).json({ error: 'Invalid or expired session. Please sign in again.' });
  }
};

function extractGroundedSources(interaction: { steps?: Array<Record<string, unknown>> }): Array<{ url: string; title?: string }> {
  const seen = new Set<string>();
  const sources: Array<{ url: string; title?: string }> = [];
  for (const step of interaction.steps ?? []) {
    if (step.type === 'model_output' && Array.isArray(step.content)) {
      for (const block of step.content as Array<Record<string, unknown>>) {
        if (block.type === 'text' && Array.isArray(block.annotations)) {
          for (const ann of block.annotations as Array<Record<string, unknown>>) {
            if (ann.type === 'url_citation' && typeof ann.url === 'string' && !seen.has(ann.url)) {
              seen.add(ann.url);
              sources.push({
                url: ann.url,
                title: typeof ann.title === 'string' ? ann.title : undefined,
              });
            }
          }
        }
      }
    }
  }
  return sources;
}

function handleGeminiError(res: Response, error: unknown, fallbackMsg: string): void {
  console.error(fallbackMsg, error);
  const message = error instanceof Error ? error.message : fallbackMsg;
  if (message.includes('API_KEY_INVALID') || message.includes('PERMISSION_DENIED')) {
    res.status(403).json({
      error: 'Gemini API key permission issue. Please check Settings > Secrets.',
    });
    return;
  }
  if (message.includes('RESOURCE_EXHAUSTED') || message.includes('429')) {
    res.status(429).json({
      error: 'AI request rate limit reached. Please wait a moment and try again.',
    });
    return;
  }
  res.status(500).json({ error: message || fallbackMsg });
}

const ALLOWED_DOC_MIME_TYPES = new Set([
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'image/png',
  'image/jpeg',
  'text/plain',
]);

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '20mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  // Low-latency AI Career Pulse & Quick Insights (gemini-3.5-flash-lite)
  app.post('/api/ai/fast-pulse', requireAuth, async (req: AuthRequest, res) => {
    try {
      const { profile, skillsSummary, coursesSummary, readinessScore } = req.body ?? {};
      const interaction = await ai.interactions.create({
        model: 'gemini-3.5-flash-lite',
        system_instruction:
          'You are a concise, encouraging academic & career coach. Return 3 ultra-sharp, actionable next steps tailored to the student data. Keep each bullet under 20 words.',
        input: `Student: ${JSON.stringify({
          targetRole: profile?.targetRole || 'Software Engineer',
          department: profile?.department || 'Computer Science',
          semester: profile?.semester || 1,
          cgpa: profile?.cgpa || 0,
          readinessScore: readinessScore ?? 0,
          skillsSummary,
          coursesSummary,
        })}`,
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              headline: { type: 'string' },
              quickTips: {
                type: 'array',
                items: { type: 'string' },
              },
              focusSkill: { type: 'string' },
            },
            required: ['headline', 'quickTips', 'focusSkill'],
          },
        },
      });

      const parsed = JSON.parse(interaction.output_text?.trim() || '{}');
      res.json(parsed);
    } catch (error) {
      handleGeminiError(res, error, 'Failed to generate fast career pulse.');
    }
  });

  // Document & File Analysis (PDF, DOCX, XLSX, PPTX, Images) via gemini-4-hydrogen
  app.post('/api/ai/analyze-document', requireAuth, async (req: AuthRequest, res) => {
    try {
      const { fileName, mimeType, base64Data, analysisMode, customQuestion } = req.body ?? {};
      if (!mimeType || !base64Data || typeof base64Data !== 'string') {
        res.status(400).json({ error: 'Missing file data or MIME type.' });
        return;
      }
      if (!ALLOWED_DOC_MIME_TYPES.has(mimeType)) {
        res.status(400).json({
          error: 'Unsupported file type. Upload PDF, DOCX, XLSX, PPTX, TXT, PNG, or JPEG.',
        });
        return;
      }

      const contentType = mimeType.startsWith('image/') ? 'image' : 'document';
      const modeInstructions =
        analysisMode === 'transcript'
          ? 'Extract academic grades, GPA/CGPA highlights, completed courses, credits, and academic strengths.'
          : analysisMode === 'certificate'
            ? 'Extract certificate title, issuing organization, completion date, verified skills covered, and suggested portfolio description.'
            : analysisMode === 'syllabus'
              ? 'Summarize key modules, required prerequisites, learning outcomes, and estimated study roadmap.'
              : 'Summarize key points, extract structured takeaways, and answer the user question grounded strictly in the uploaded file.';

      const promptText = [
        `File name: ${String(fileName || 'uploaded-file').slice(0, 120)}`,
        `Task: ${modeInstructions}`,
        customQuestion ? `User Question: ${String(customQuestion).slice(0, 1000)}` : '',
      ]
        .filter(Boolean)
        .join('\n');

      const interaction = await ai.interactions.create({
        model: 'gemini-4-hydrogen',
        input: [
          {
            type: contentType,
            mime_type: mimeType,
            data: base64Data,
          },
          {
            type: 'text',
            text: promptText,
          },
        ],
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              summary: { type: 'string' },
              keyPoints: { type: 'array', items: { type: 'string' } },
              extractedSkills: { type: 'array', items: { type: 'string' } },
              structuredHighlights: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    label: { type: 'string' },
                    value: { type: 'string' },
                  },
                  required: ['label', 'value'],
                },
              },
              answerToQuestion: { type: 'string' },
            },
            required: ['summary', 'keyPoints', 'extractedSkills', 'structuredHighlights', 'answerToQuestion'],
          },
        },
      });

      const parsed = JSON.parse(interaction.output_text?.trim() || '{}');
      res.json(parsed);
    } catch (error) {
      handleGeminiError(res, error, 'Document analysis failed.');
    }
  });

  // AI Skill Analyzer (gemini-4-hydrogen)
  app.post('/api/ai/skill-analyzer', requireAuth, async (req: AuthRequest, res) => {
    try {
      const { profile, skills } = req.body ?? {};
      const interaction = await ai.interactions.create({
        model: 'gemini-4-hydrogen',
        system_instruction:
          'Analyze a college student’s technical and soft skills against their target career role. Provide honest, constructive analysis.',
        input: JSON.stringify({
          targetRole: profile?.targetRole || 'Full-Stack Software Engineer',
          department: profile?.department || 'Computer Science',
          semester: profile?.semester || 1,
          interests: profile?.interests || [],
          skills: Array.isArray(skills) ? skills.slice(0, 40) : [],
        }),
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              overallAssessment: { type: 'string' },
              topStrengths: { type: 'array', items: { type: 'string' } },
              improvementAreas: { type: 'array', items: { type: 'string' } },
              recommendedNewSkills: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    name: { type: 'string' },
                    category: { type: 'string', enum: ['technical', 'soft'] },
                    reason: { type: 'string' },
                  },
                  required: ['name', 'category', 'reason'],
                },
              },
              weeklyActionPlan: { type: 'array', items: { type: 'string' } },
            },
            required: [
              'overallAssessment',
              'topStrengths',
              'improvementAreas',
              'recommendedNewSkills',
              'weeklyActionPlan',
            ],
          },
        },
      });

      const parsed = JSON.parse(interaction.output_text?.trim() || '{}');
      res.json(parsed);
    } catch (error) {
      handleGeminiError(res, error, 'Skill analysis failed.');
    }
  });

  // Multi-Turn AI Career Assistant Chatbot with optional Google Search Grounding
  app.post('/api/ai/career-chat', requireAuth, async (req: AuthRequest, res) => {
    try {
      const { messages, studentContext, useSearchGrounding } = req.body ?? {};
      if (!Array.isArray(messages) || messages.length === 0) {
        res.status(400).json({ error: 'Conversation messages are required.' });
        return;
      }

      const historySteps = messages.slice(-16).map((m: { role: string; content: string }) => {
        if (m.role === 'assistant') {
          return {
            type: 'model_output' as const,
            content: [{ type: 'text' as const, text: String(m.content || '').slice(0, 6000) }],
          };
        }
        return {
          type: 'user_input' as const,
          content: [{ type: 'text' as const, text: String(m.content || '').slice(0, 6000) }],
        };
      });

      const systemInstruction = `You are an expert University Career Mentor and Technical Advisor inside the Smart Student Profile Dashboard.
Ground your advice in the student's real profile:
- Name: ${studentContext?.fullName || 'Student'}
- College & Dept: ${studentContext?.college || 'University'} · ${studentContext?.department || 'Engineering'} (Semester ${studentContext?.semester || 1}, CGPA ${studentContext?.cgpa || 0})
- Target Role: ${studentContext?.targetRole || 'Not specified yet'}
- Interests: ${(studentContext?.interests || []).join(', ') || 'General tech & leadership'}
- Top Skills: ${(studentContext?.topSkills || []).join(', ') || 'None logged yet'}
- Completed Projects: ${studentContext?.projectCount ?? 0}

Give concrete, structured, encouraging guidance with realistic project ideas, skill roadmaps, and internship strategy.`;

      const interaction = await ai.interactions.create({
        model: 'gemini-4-hydrogen',
        system_instruction: systemInstruction,
        input: historySteps,
        tools: useSearchGrounding ? [{ type: 'google_search' }] : undefined,
        store: false,
      });

      const sources = extractGroundedSources(interaction as unknown as { steps?: Array<Record<string, unknown>> });
      res.json({
        reply: interaction.output_text || 'I could not generate a response. Please try again.',
        sources,
      });
    } catch (error) {
      handleGeminiError(res, error, 'Career Assistant chat failed.');
    }
  });

  // Personalized Career Path & Learning Roadmap Generator
  app.post('/api/ai/career-roadmap', requireAuth, async (req: AuthRequest, res) => {
    try {
      const { profile, skills, courses } = req.body ?? {};
      const interaction = await ai.interactions.create({
        model: 'gemini-4-hydrogen',
        system_instruction:
          'Recommend 3 distinct, realistic career paths tailored to the college student and build a concrete 4-phase personalized learning roadmap for their top target career.',
        input: JSON.stringify({ profile, skills, courses }),
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              careerPaths: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    title: { type: 'string' },
                    matchPercentage: { type: 'number' },
                    whyItFits: { type: 'string' },
                    requiredSkills: { type: 'array', items: { type: 'string' } },
                    missingSkills: { type: 'array', items: { type: 'string' } },
                  },
                  required: ['title', 'matchPercentage', 'whyItFits', 'requiredSkills', 'missingSkills'],
                },
              },
              roadmap: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    phase: { type: 'string' },
                    timeframe: { type: 'string' },
                    focus: { type: 'string' },
                    milestones: { type: 'array', items: { type: 'string' } },
                  },
                  required: ['phase', 'timeframe', 'focus', 'milestones'],
                },
              },
            },
            required: ['careerPaths', 'roadmap'],
          },
        },
      });

      const parsed = JSON.parse(interaction.output_text?.trim() || '{}');
      res.json(parsed);
    } catch (error) {
      handleGeminiError(res, error, 'Failed to generate career roadmap.');
    }
  });

  // AI Mock Interview: Generate Domain Question
  app.post('/api/ai/interview/question', requireAuth, async (req: AuthRequest, res) => {
    try {
      const { domain, difficulty, profile, skills, previousQuestions } = req.body ?? {};
      const interaction = await ai.interactions.create({
        model: 'gemini-4-hydrogen',
        system_instruction:
          'You are an experienced technical and HR interviewer for university internships and entry-level roles. Generate one realistic interview question tailored to the student profile and domain, avoiding previous questions.',
        input: JSON.stringify({
          domain: domain || 'Technical Software Engineering',
          difficulty: difficulty || 'Intermediate',
          targetRole: profile?.targetRole || 'Software Engineer Intern',
          department: profile?.department || 'Computer Science',
          skills: Array.isArray(skills) ? skills.map((s: { name: string }) => s.name).slice(0, 15) : [],
          previousQuestions: Array.isArray(previousQuestions) ? previousQuestions.slice(-5) : [],
        }),
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              question: { type: 'string' },
              focusArea: { type: 'string' },
              expectedKeyPoints: { type: 'array', items: { type: 'string' } },
            },
            required: ['question', 'focusArea', 'expectedKeyPoints'],
          },
        },
      });

      const parsed = JSON.parse(interaction.output_text?.trim() || '{}');
      res.json(parsed);
    } catch (error) {
      handleGeminiError(res, error, 'Failed to generate interview question.');
    }
  });

  // Low-Latency Mock Interview Quick Hint (gemini-3.5-flash-lite)
  app.post('/api/ai/interview/hint', requireAuth, async (req: AuthRequest, res) => {
    try {
      const { domain, question } = req.body ?? {};
      const interaction = await ai.interactions.create({
        model: 'gemini-3.5-flash-lite',
        system_instruction: 'Give a brief 2-sentence structuring hint for answering this interview question without giving away the full answer.',
        input: `Domain: ${domain}\nQuestion: ${question}`,
        store: false,
      });
      res.json({ hint: interaction.output_text || '' });
    } catch (error) {
      handleGeminiError(res, error, 'Failed to generate interview hint.');
    }
  });

  // AI Mock Interview: Evaluate Answer
  app.post('/api/ai/interview/evaluate', requireAuth, async (req: AuthRequest, res) => {
    try {
      const { domain, question, answer, targetRole } = req.body ?? {};
      if (!question || !answer) {
        res.status(400).json({ error: 'Question and answer are required.' });
        return;
      }

      const interaction = await ai.interactions.create({
        model: 'gemini-4-hydrogen',
        system_instruction:
          'Evaluate the student’s interview response constructively on clarity, accuracy, structure (STAR for HR, complexity/architecture for Technical), and depth. Score 0 to 100.',
        input: JSON.stringify({ domain, targetRole, question, answer }),
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              score: { type: 'number' },
              clarityScore: { type: 'number' },
              depthScore: { type: 'number' },
              feedback: { type: 'string' },
              strengths: { type: 'array', items: { type: 'string' } },
              improvements: { type: 'string' },
              sampleStrongOutline: { type: 'string' },
            },
            required: ['score', 'clarityScore', 'depthScore', 'feedback', 'strengths', 'improvements', 'sampleStrongOutline'],
          },
        },
      });

      const parsed = JSON.parse(interaction.output_text?.trim() || '{}');
      res.json(parsed);
    } catch (error) {
      handleGeminiError(res, error, 'Failed to evaluate interview response.');
    }
  });

  // Live Google Search Grounded Internship & Job Recommendations (gemini-4-hydrogen + google_search)
  app.post('/api/ai/opportunities', requireAuth, async (req: AuthRequest, res) => {
    try {
      const { profile, skills, locationPreference } = req.body ?? {};
      const skillList = Array.isArray(skills) ? skills.map((s: { name: string; proficiency: number }) => `${s.name} (${s.proficiency}%)`).join(', ') : '';

      const interaction = await ai.interactions.create({
        model: 'gemini-4-hydrogen',
        system_instruction: `You are a career placement advisor using live Google Search to identify active internships, graduate programs, and entry-level roles in 2026 matching the student's profile.
Format your response as clean, structured Markdown with 4-5 specific role recommendations. For each role include:
- Role Title & Typical Companies Hiring
- Match Assessment & Why It Fits
- Required Skills vs. Missing Skills to Build
- Concrete Readiness Action Plan`,
        input: `Find current internship and entry-level opportunities for:
- Department/Degree: ${profile?.degree || 'B.Tech'} in ${profile?.department || 'Computer Science'} (Semester ${profile?.semester || 6})
- Target Role: ${profile?.targetRole || 'Software Engineering / AI Intern'}
- Location / Remote Preference: ${locationPreference || profile?.location || 'Global / Remote / Hybrid'}
- Current Skills: ${skillList || 'Programming, Problem Solving'}
- Interests: ${(profile?.interests || []).join(', ') || 'Software Development, AI'}`,
        tools: [{ type: 'google_search' }],
        store: false,
      });

      const sources = extractGroundedSources(interaction as unknown as { steps?: Array<Record<string, unknown>> });
      res.json({
        recommendationsMarkdown: interaction.output_text || '',
        sources,
      });
    } catch (error) {
      handleGeminiError(res, error, 'Failed to fetch grounded internship recommendations.');
    }
  });

  // Automatic Resume Polish (gemini-4-hydrogen)
  app.post('/api/ai/resume-polish', requireAuth, async (req: AuthRequest, res) => {
    try {
      const { profile, skills, projects, academics, targetJobTitle } = req.body ?? {};
      const interaction = await ai.interactions.create({
        model: 'gemini-4-hydrogen',
        system_instruction:
          'Rewrite and optimize the student’s resume summary and project descriptions into crisp, ATS-friendly, impact-oriented bullet points without inventing fake employers or metrics.',
        input: JSON.stringify({
          targetJobTitle: targetJobTitle || profile?.targetRole || 'Software Engineer Intern',
          profile,
          skills,
          projects,
          academics,
        }),
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              professionalSummary: { type: 'string' },
              highlightedSkills: { type: 'array', items: { type: 'string' } },
              polishedProjects: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    title: { type: 'string' },
                    bullets: { type: 'array', items: { type: 'string' } },
                  },
                  required: ['title', 'bullets'],
                },
              },
              atsTips: { type: 'array', items: { type: 'string' } },
            },
            required: ['professionalSummary', 'highlightedSkills', 'polishedProjects', 'atsTips'],
          },
        },
      });

      const parsed = JSON.parse(interaction.output_text?.trim() || '{}');
      res.json(parsed);
    } catch (error) {
      handleGeminiError(res, error, 'Failed to polish resume content.');
    }
  });

  // Editable Layered SVG Generator for Student Identity Card / Achievement Crest
  app.post('/api/ai/generate-layered-svg', requireAuth, async (req: AuthRequest, res) => {
    try {
      const { studentName, department, college, targetRole, themeStyle } = req.body ?? {};
      const interaction = await ai.interactions.create({
        model: 'gemini-4-hydrogen',
        system_instruction: `Generate a crisp, modern, clean SVG graphic (viewBox="0 0 640 360") representing a student digital identity banner / achievement crest.
STRICT REQUIREMENTS:
- Output ONLY valid JSON containing { "svg": "<svg ...>...</svg>" }.
- The <svg> MUST have viewBox="0 0 640 360" and xmlns="http://www.w3.org/2000/svg".
- Organize the SVG into 5 clean, toggleable <g> layer groups with id and data-layer-name attributes:
  1. <g id="layer-backdrop" data-layer-name="Gradient Backdrop"> (using linearGradient blue #2563EB to violet #7C3AED or slate tones)
  2. <g id="layer-geometry" data-layer-name="Geometric Grid & Accents"> (clean subtle vector lines/rings)
  3. <g id="layer-crest" data-layer-name="Academic Crest Emblem"> (geometric emblem on the left)
  4. <g id="layer-typography" data-layer-name="Student Identity Text"> (contains clean <text> elements for name, department, college, role)
  5. <g id="layer-footer" data-layer-name="Verified Seal & Footer"> (clean bottom accent bar & verified seal)
- Do NOT include <script>, onload, onclick, or foreignObject.`,
        input: `Create an editable layered SVG banner for:
Name: ${String(studentName || 'Alex Rivera').slice(0, 80)}
Department: ${String(department || 'Computer Science').slice(0, 80)}
College: ${String(college || 'Institute of Technology').slice(0, 80)}
Target Role: ${String(targetRole || 'Full-Stack & AI Engineer').slice(0, 80)}
Theme Style: ${String(themeStyle || 'Royal Blue & Violet Gradient').slice(0, 80)}`,
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              svg: { type: 'string' },
            },
            required: ['svg'],
          },
        },
      });

      const parsed = JSON.parse(interaction.output_text?.trim() || '{}');
      res.json({ svg: parsed.svg || '' });
    } catch (error) {
      handleGeminiError(res, error, 'Failed to generate layered SVG.');
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const PORT = 3000;
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Smart Student Profile Dashboard listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
