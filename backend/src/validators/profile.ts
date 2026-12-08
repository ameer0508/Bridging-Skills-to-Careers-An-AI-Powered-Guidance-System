import { z } from 'zod';

const optionalUrlSchema = z
  .string()
  .trim()
  .max(500, 'URL must not exceed 500 characters')
  .transform(val => (val && /^(?:github\.com\/|www\.)/i.test(val) ? `https://${val}` : val))
  .refine(
    val => val === '' || /^https?:\/\/.+/i.test(val),
    'URL must start with http:// or https://'
  )
  .optional()
  .default('');

const stringListSchema = z
  .array(z.string().trim().min(1).max(300))
  .max(50)
  .optional()
  .default([]);

export const profileEducationSchema = z
  .object({
    institution: z.string().trim().max(200).optional().default(''),
    degree: z.string().trim().max(150).optional().default(''),
    specialization: z.string().trim().max(150).optional().default(''),
    startYear: z.string().trim().max(20).optional().default(''),
    graduationYear: z.string().trim().max(20).optional().default(''),
    grade: z.string().trim().max(60).optional().default(''),
    gradeValue: z.string().trim().max(40).optional().default(''),
    gradeType: z.string().trim().max(40).optional().default(''),
    gradeScale: z.string().trim().max(40).optional().default(''),
    originalGradeText: z.string().trim().max(100).optional().default(''),
    source: z.enum(['manual', 'resume']).optional().default('manual')
  })
  .refine(
    e => e.institution.length > 0 || e.degree.length > 0,
    'Education entry must include an institution or degree'
  );

export const profileExperienceSchema = z.object({
  organization: z.string().trim().min(1, 'Organization is required').max(200),
  jobTitle: z.string().trim().min(1, 'Job title or role is required').max(150),
  employmentType: z.string().trim().max(80).optional().default(''),
  duration: z.string().trim().max(100).optional().default(''),
  responsibilities: stringListSchema,
  technologies: stringListSchema,
  achievements: stringListSchema,
  source: z.enum(['manual', 'resume']).optional().default('manual')
});

export const profileProjectSchema = z.object({
  title: z.string().trim().min(2, 'Project title is required').max(200),
  description: z.string().trim().max(2000).optional().default(''),
  technologies: stringListSchema,
  skillsDemonstrated: stringListSchema,
  projectUrl: optionalUrlSchema,
  duration: z.string().trim().max(100).optional().default(''),
  contributions: stringListSchema,
  outcomes: stringListSchema,
  source: z.enum(['manual', 'resume']).optional().default('manual')
});

export const profileCertificationSchema = z.object({
  name: z.string().trim().min(2, 'Certification name is required').max(200),
  issuer: z.string().trim().max(200).optional().default(''),
  issueDate: z.string().trim().max(40).optional().default(''),
  credentialUrl: optionalUrlSchema,
  source: z.enum(['manual', 'resume']).optional().default('manual')
});

export const skillGroupsSchema = z.object({
  technical: stringListSchema,
  programmingLanguages: stringListSchema,
  frameworks: stringListSchema,
  databases: stringListSchema,
  tools: stringListSchema,
  softSkills: stringListSchema
});

export const careerPreferencesSchema = z.object({
  targetRoles: z.array(z.string().trim().min(1).max(150)).max(20).optional().default([]),
  preferredDomains: z.array(z.string().trim().min(1).max(150)).max(20).optional().default([]),
  careerInterests: z.array(z.string().trim().min(1).max(150)).max(30).optional().default([]),
  experienceLevel: z.enum(['entry', 'mid', 'senior', 'lead', 'executive']).optional().default('entry'),
  learningGoals: z.array(z.string().trim().min(1).max(200)).max(20).optional().default([])
});

export const unifiedProfileSchema = z.object({
  mode: z.enum(['manual', 'resume_review', 'merge']).optional().default('manual'),
  mergeStrategy: z.enum(['replace', 'merge']).optional().default('replace'),
  basicInfo: z.object({
    fullName: z.string().trim().min(2, 'Full name must be at least 2 characters').max(120),
    email: z.string().trim().email('Valid email is required').max(200).optional(),
    phone: z.string().trim().max(40).optional().default(''),
    location: z.string().trim().max(120).optional().default(''),
    bio: z.string().trim().max(1500, 'Professional summary must not exceed 1500 characters').optional().default('')
  }),
  education: z.array(profileEducationSchema).max(20).optional().default([]),
  skills: skillGroupsSchema.optional().default({
    technical: [],
    programmingLanguages: [],
    frameworks: [],
    databases: [],
    tools: [],
    softSkills: []
  }),
  flatSkills: z.array(z.string().trim().min(1).max(100)).max(150).optional().default([]),
  experience: z.array(profileExperienceSchema).max(30).optional().default([]),
  projects: z.array(profileProjectSchema).max(30).optional().default([]),
  certifications: z.array(profileCertificationSchema).max(30).optional().default([]),
  careerPreferences: careerPreferencesSchema.optional().default({
    targetRoles: [],
    preferredDomains: [],
    careerInterests: [],
    experienceLevel: 'entry',
    learningGoals: []
  })
});

export type UnifiedProfileInput = z.infer<typeof unifiedProfileSchema>;

export const mergeResumeSchema = z.object({
  strategy: z.enum(['merge', 'replace_with_resume']).optional().default('merge')
});
