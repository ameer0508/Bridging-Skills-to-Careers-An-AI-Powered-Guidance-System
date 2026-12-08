import { z } from 'zod';

export const updateProfileSchema = z
  .object({
    fullName: z
      .string()
      .min(2, 'Full name must be at least 2 characters long')
      .max(100, 'Full name must not exceed 100 characters')
      .trim()
      .optional(),
    avatar: z
      .string()
      .url('Avatar must be a valid URL')
      .or(z.literal('')) // Allow empty string to clear avatar
      .optional(),
    primaryCareerDomain: z.string().trim().optional(),
    secondaryCareerDomains: z.array(z.string().trim()).optional(),
    targetCareerId: z.string().trim().optional(),
    targetRole: z.string().trim().optional(),
    onboardingCompleted: z.boolean().optional(),
    onboardingCompletedAt: z.string().or(z.date()).optional(),
    profileCompleted: z.boolean().optional(),
    bio: z.string().max(1000, 'Bio must not exceed 1000 characters').trim().optional(),
    location: z.string().max(100, 'Location must not exceed 100 characters').trim().optional(),
    experienceLevel: z.enum(['entry', 'mid', 'senior', 'lead', 'executive']).optional(),
    degree: z.string().trim().optional(),
    branch: z.string().trim().optional(),
    semester: z.string().trim().optional(),
    cgpa: z.number().or(z.string()).optional(),
    academicProjects: z.array(z.any()).optional(),
    skills: z.array(z.string().trim()).optional(),
    themePreference: z.enum(['light', 'dark', 'system']).optional(),
  })
  .strict('Unexpected properties detected in profile updates');

export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;

/** Deleting an account needs the password and an explicit confirmation word. */
export const deleteAccountSchema = z
  .object({
    password: z.string().min(1, 'Your password is required').max(200),
    confirm: z.literal('DELETE', { errorMap: () => ({ message: 'Type DELETE to confirm' }) }),
  })
  .strict();

export const notificationPreferencesSchema = z
  .object({
    emailAlerts: z.boolean().optional(),
    careerDigest: z.boolean().optional(),
    roadmapReminders: z.boolean().optional(),
    aiTips: z.boolean().optional(),
  })
  .strict();

export const testEmailSchema = z
  .object({
    recipient: z.string().email().optional(),
  })
  .strict();
