import { getWorkspaceAccessToken } from './firebase.ts';
import type {
  AcademicRecord,
  CourseItem,
  PortfolioItem,
  SkillItem,
  StudentProfile,
  WorkspaceFileItem,
} from '../types/student.ts';

function requireToken(): string {
  const token = getWorkspaceAccessToken();
  if (!token) {
    throw new Error('WORKSPACE_REAUTH_REQUIRED');
  }
  return token;
}

async function workspaceFetch(url: string, init: RequestInit = {}) {
  const token = requireToken();
  const res = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      ...(init.headers || {}),
    },
  });
  if (res.status === 401) {
    throw new Error('WORKSPACE_REAUTH_REQUIRED');
  }
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Google Workspace API error (${res.status}): ${errText}`);
  }
  return res.json();
}

export async function listWorkspaceFiles(
  mimeType:
    | 'application/vnd.google-apps.document'
    | 'application/vnd.google-apps.spreadsheet'
    | 'application/vnd.google-apps.presentation'
): Promise<WorkspaceFileItem[]> {
  const q = encodeURIComponent(`mimeType='${mimeType}' and trashed=false`);
  const fields = encodeURIComponent('files(id,name,mimeType,modifiedTime,webViewLink)');
  const data = await workspaceFetch(
    `https://www.googleapis.com/drive/v3/files?q=${q}&fields=${fields}&orderBy=modifiedTime desc&pageSize=12`
  );
  return (data.files || []) as WorkspaceFileItem[];
}

export async function deleteWorkspaceFile(fileId: string): Promise<void> {
  const token = requireToken();
  const res = await fetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
  });
  if (res.status === 401) throw new Error('WORKSPACE_REAUTH_REQUIRED');
  if (!res.ok) {
    throw new Error(`Failed to delete Workspace file (${res.status}).`);
  }
}

// GOOGLE DOCS: Create & Read Resume Doc
export async function exportResumeToGoogleDoc(
  profile: StudentProfile,
  summary: string,
  skills: SkillItem[],
  projects: PortfolioItem[],
  academics: AcademicRecord[]
): Promise<{ documentId: string; title: string; url: string }> {
  const title = `${profile.fullName} - Student Resume`;
  const created = await workspaceFetch('https://docs.googleapis.com/v1/documents', {
    method: 'POST',
    body: JSON.stringify({ title }),
  });
  const documentId = created.documentId as string;

  const techSkills = skills.filter((s) => s.category === 'technical').map((s) => `${s.name} (${s.proficiency}%)`).join(', ');
  const softSkills = skills.filter((s) => s.category === 'soft').map((s) => s.name).join(', ');
  const projectLines = projects
    .map(
      (p) =>
        `• ${p.title}${p.issuerOrRole ? ` — ${p.issuerOrRole}` : ''}${p.dateLabel ? ` (${p.dateLabel})` : ''}\n  ${p.description}${
          p.technologies && p.technologies.length > 0 ? `\n  Stack: ${p.technologies.join(', ')}` : ''
        }`
    )
    .join('\n\n');
  const academicLines = academics
    .map((a) => `• ${a.semesterLabel}: GPA ${a.gpa} (${a.credits} credits)${a.highlights ? ` — ${a.highlights}` : ''}`)
    .join('\n');

  const bodyText = [
    `${profile.fullName}`,
    `${profile.email}${profile.phone ? ` | ${profile.phone}` : ''}${profile.location ? ` | ${profile.location}` : ''}`,
    `${profile.targetRole ? `Target Role: ${profile.targetRole}` : ''}`,
    '',
    'PROFESSIONAL SUMMARY',
    summary || profile.bio || 'Motivated college student focused on technology, research, and software engineering.',
    '',
    'EDUCATION',
    `${profile.college || 'University'} — ${profile.degree || 'Undergraduate Degree'} in ${profile.department || 'Engineering'}`,
    `Current Semester: ${profile.semester} | Cumulative GPA: ${profile.cgpa}`,
    academicLines,
    '',
    'SKILLS',
    techSkills ? `Technical: ${techSkills}` : '',
    softSkills ? `Soft Skills: ${softSkills}` : '',
    '',
    'PROJECTS & ACHIEVEMENTS',
    projectLines || 'No projects added yet.',
  ]
    .filter((line) => line !== undefined)
    .join('\n');

  await workspaceFetch(`https://docs.googleapis.com/v1/documents/${encodeURIComponent(documentId)}:batchUpdate`, {
    method: 'POST',
    body: JSON.stringify({
      requests: [
        {
          insertText: {
            location: { index: 1 },
            text: bodyText,
          },
        },
      ],
    }),
  });

  return {
    documentId,
    title,
    url: `https://docs.google.com/document/d/${documentId}/edit`,
  };
}

export async function readGoogleDocText(documentId: string): Promise<{ title: string; text: string }> {
  const doc = await workspaceFetch(`https://docs.googleapis.com/v1/documents/${encodeURIComponent(documentId)}`);
  const content = (doc.body?.content || []) as Array<{
    paragraph?: { elements?: Array<{ textRun?: { content?: string } }> };
  }>;
  const text = content
    .map((el) => el.paragraph?.elements?.map((e) => e.textRun?.content || '').join('') || '')
    .join('');
  return { title: doc.title || 'Untitled Document', text };
}

export async function updateGoogleDocText(documentId: string, newText: string): Promise<void> {
  const doc = await workspaceFetch(`https://docs.googleapis.com/v1/documents/${encodeURIComponent(documentId)}`);
  const content = (doc.body?.content || []) as Array<{ endIndex?: number }>;
  const endIndex = content[content.length - 1]?.endIndex ?? 1;
  const requests: Array<Record<string, unknown>> = [];
  if (endIndex > 2) {
    requests.push({
      deleteContentRange: {
        range: { startIndex: 1, endIndex: endIndex - 1 },
      },
    });
  }
  requests.push({
    insertText: {
      location: { index: 1 },
      text: newText,
    },
  });

  await workspaceFetch(`https://docs.googleapis.com/v1/documents/${encodeURIComponent(documentId)}:batchUpdate`, {
    method: 'POST',
    body: JSON.stringify({ requests }),
  });
}

// GOOGLE SHEETS: Create, Read & Update Learning/Skill Tracker
export async function exportLearningToGoogleSheet(
  profile: StudentProfile,
  courses: CourseItem[],
  skills: SkillItem[]
): Promise<{ spreadsheetId: string; title: string; url: string }> {
  const title = `${profile.fullName} - Learning & Skills Tracker`;
  const created = await workspaceFetch('https://sheets.googleapis.com/v4/spreadsheets', {
    method: 'POST',
    body: JSON.stringify({
      properties: { title },
      sheets: [{ properties: { title: 'Courses' } }, { properties: { title: 'Skills' } }],
    }),
  });
  const spreadsheetId = created.spreadsheetId as string;

  const courseRows = [
    ['Course Title', 'Platform', 'Category', 'Hours Completed', 'Total Hours', 'Progress %', 'Status', 'Completed Date'],
    ...courses.map((c) => [
      c.title,
      c.platform,
      c.category,
      c.hoursCompleted,
      c.totalHours,
      c.progress,
      c.status,
      c.completedDate || '',
    ]),
  ];

  const skillRows = [
    ['Skill Name', 'Category', 'Proficiency %', 'Target %', 'Notes'],
    ...skills.map((s) => [s.name, s.category, s.proficiency, s.targetProficiency, s.notes || '']),
  ];

  await workspaceFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values:batchUpdate`,
    {
      method: 'POST',
      body: JSON.stringify({
        valueInputOption: 'USER_ENTERED',
        data: [
          { range: 'Courses!A1', values: courseRows },
          { range: 'Skills!A1', values: skillRows },
        ],
      }),
    }
  );

  return {
    spreadsheetId,
    title,
    url: `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`,
  };
}

export async function readGoogleSheetPreview(
  spreadsheetId: string
): Promise<{ title: string; sheetTitle: string; rows: string[][] }> {
  const meta = await workspaceFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}?fields=properties.title,sheets.properties.title`
  );
  const firstSheetTitle = meta.sheets?.[0]?.properties?.title || 'Sheet1';
  const range = encodeURIComponent(`'${firstSheetTitle}'!A1:H25`);
  const valuesRes = await workspaceFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values/${range}`
  );
  return {
    title: meta.properties?.title || 'Spreadsheet',
    sheetTitle: firstSheetTitle,
    rows: (valuesRes.values || []) as string[][],
  };
}

export async function updateGoogleSheetCourses(
  spreadsheetId: string,
  courses: CourseItem[]
): Promise<void> {
  const meta = await workspaceFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}?fields=sheets.properties.title`
  );
  const firstSheetTitle = meta.sheets?.[0]?.properties?.title || 'Courses';
  const courseRows = [
    ['Course Title', 'Platform', 'Category', 'Hours Completed', 'Total Hours', 'Progress %', 'Status', 'Completed Date'],
    ...courses.map((c) => [
      c.title,
      c.platform,
      c.category,
      c.hoursCompleted,
      c.totalHours,
      c.progress,
      c.status,
      c.completedDate || '',
    ]),
  ];

  await workspaceFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(
      `'${firstSheetTitle}'!A1`
    )}?valueInputOption=USER_ENTERED`,
    {
      method: 'PUT',
      body: JSON.stringify({ values: courseRows }),
    }
  );
}

// GOOGLE SLIDES: Create & Read Portfolio Deck
export async function exportPortfolioToGoogleSlides(
  profile: StudentProfile,
  projects: PortfolioItem[],
  skills: SkillItem[]
): Promise<{ presentationId: string; title: string; url: string }> {
  const title = `${profile.fullName} - Portfolio Pitch Deck`;
  const created = await workspaceFetch('https://slides.googleapis.com/v1/presentations', {
    method: 'POST',
    body: JSON.stringify({ title }),
  });
  const presentationId = created.presentationId as string;

  const topSkillsText = skills
    .slice(0, 8)
    .map((s) => `${s.name} (${s.proficiency}%)`)
    .join(' · ');

  const requests: Array<Record<string, unknown>> = [];
  const itemsToSlide = projects.slice(0, 6);

  itemsToSlide.forEach((item, idx) => {
    const slideId = `slide_item_${idx}`;
    const titleBoxId = `title_box_${idx}`;
    const bodyBoxId = `body_box_${idx}`;
    requests.push(
      {
        createSlide: {
          objectId: slideId,
          insertionIndex: idx + 1,
          slideLayoutReference: { predefinedLayout: 'TITLE_AND_BODY' },
        },
      },
      {
        createShape: {
          objectId: titleBoxId,
          shapeType: 'TEXT_BOX',
          elementProperties: {
            pageObjectId: slideId,
            size: { width: { magnitude: 620, unit: 'PT' }, height: { magnitude: 60, unit: 'PT' } },
            transform: { scaleX: 1, scaleY: 1, translateX: 48, translateY: 36, unit: 'PT' },
          },
        },
      },
      {
        insertText: {
          objectId: titleBoxId,
          text: `${item.kind === 'achievement' ? 'Achievement' : 'Project'}: ${item.title}`,
        },
      },
      {
        createShape: {
          objectId: bodyBoxId,
          shapeType: 'TEXT_BOX',
          elementProperties: {
            pageObjectId: slideId,
            size: { width: { magnitude: 620, unit: 'PT' }, height: { magnitude: 240, unit: 'PT' } },
            transform: { scaleX: 1, scaleY: 1, translateX: 48, translateY: 112, unit: 'PT' },
          },
        },
      },
      {
        insertText: {
          objectId: bodyBoxId,
          text: [
            item.issuerOrRole ? `Role / Issuer: ${item.issuerOrRole}` : '',
            item.dateLabel ? `Date: ${item.dateLabel}` : '',
            '',
            item.description,
            item.technologies && item.technologies.length > 0 ? `\nTechnologies: ${item.technologies.join(', ')}` : '',
            item.linkUrl ? `Link: ${item.linkUrl}` : '',
          ]
            .filter(Boolean)
            .join('\n'),
        },
      }
    );
  });

  // Add intro text box on first slide
  const firstSlideId = created.slides?.[0]?.objectId as string | undefined;
  if (firstSlideId) {
    requests.unshift(
      {
        createShape: {
          objectId: 'intro_cover_title',
          shapeType: 'TEXT_BOX',
          elementProperties: {
            pageObjectId: firstSlideId,
            size: { width: { magnitude: 620, unit: 'PT' }, height: { magnitude: 80, unit: 'PT' } },
            transform: { scaleX: 1, scaleY: 1, translateX: 48, translateY: 100, unit: 'PT' },
          },
        },
      },
      {
        insertText: {
          objectId: 'intro_cover_title',
          text: `${profile.fullName}\n${profile.targetRole || profile.department || 'Student Portfolio'}`,
        },
      },
      {
        createShape: {
          objectId: 'intro_cover_sub',
          shapeType: 'TEXT_BOX',
          elementProperties: {
            pageObjectId: firstSlideId,
            size: { width: { magnitude: 620, unit: 'PT' }, height: { magnitude: 100, unit: 'PT' } },
            transform: { scaleX: 1, scaleY: 1, translateX: 48, translateY: 200, unit: 'PT' },
          },
        },
      },
      {
        insertText: {
          objectId: 'intro_cover_sub',
          text: `${profile.college || 'University'} · Semester ${profile.semester} · CGPA ${profile.cgpa}\nCore Skills: ${topSkillsText || 'Engineering & Leadership'}`,
        },
      }
    );
  }

  if (requests.length > 0) {
    await workspaceFetch(
      `https://slides.googleapis.com/v1/presentations/${encodeURIComponent(presentationId)}:batchUpdate`,
      {
        method: 'POST',
        body: JSON.stringify({ requests }),
      }
    );
  }

  return {
    presentationId,
    title,
    url: `https://docs.google.com/presentation/d/${presentationId}/edit`,
  };
}

export async function readGoogleSlidesPreview(
  presentationId: string
): Promise<{ title: string; slides: Array<{ index: number; texts: string[] }> }> {
  const pres = await workspaceFetch(
    `https://slides.googleapis.com/v1/presentations/${encodeURIComponent(presentationId)}`
  );
  const slides = (
    (pres.slides || []) as Array<{
      pageElements?: Array<{
        shape?: { text?: { textElements?: Array<{ textRun?: { content?: string } }> } };
      }>;
    }>
  ).map((slide, index) => {
    const texts: string[] = [];
    for (const el of slide.pageElements || []) {
      const text =
        el.shape?.text?.textElements
          ?.map((t) => t.textRun?.content || '')
          .join('')
          .trim() || '';
      if (text) texts.push(text);
    }
    return { index: index + 1, texts };
  });

  return {
    title: pres.title || 'Presentation',
    slides,
  };
}
