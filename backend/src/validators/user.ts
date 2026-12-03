import { z } from 'zod';

const year = z.number().int().min(1950).max(2100).nullable();

/** Education the student enters on the resume page. Every field is optional. */
export const educationSchema = z
  .object({
    degree: z.string().trim().max(120).optional(),
    branch: z.string().trim().max(120).optional(),
    institution: z.string().trim().max(200).optional(),
    startYear: year.optional(),
    endYear: year.optional(),
    grade: z
      .object({
        value: z.number().min(0),
        scale: z.union([z.literal(4), z.literal(5), z.literal(10), z.literal(100)])
      })
      .strict()
      .refine(g => g.value <= g.scale, { message: 'The grade cannot be above its scale', path: ['value'] })
      .nullable()
      .optional()
  })
  .strict()
  .refine(e => e.startYear == null || e.endYear == null || e.startYear <= e.endYear, {
    message: 'The start year must not be after the end year',
    path: ['endYear']
  });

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
    education: educationSchema.optional()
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
