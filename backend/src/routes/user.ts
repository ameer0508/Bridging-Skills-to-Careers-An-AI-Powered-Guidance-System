import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import CareerLabController from '../controllers/CareerLabController.js';
import LearningPlanController from '../controllers/LearningPlanController.js';
import ProfileController from '../controllers/ProfileController.js';
import UserController from '../controllers/UserController.js';
import validate from '../middlewares/validate.js';
import { deleteAccountSchema, notificationPreferencesSchema, testEmailSchema, updateProfileSchema } from '../validators/user.js';
import { mergeResumeSchema, unifiedProfileSchema } from '../validators/profile.js';
import authenticate from '../middlewares/auth.js';

const router = Router();
const controller = new UserController();

const testEmailRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 5,
  keyGenerator: req => req.user?.userId || req.ip || 'unknown',
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: {
      code: 'RATE_LIMITED',
      message: 'Too many test email requests. Please try again in a few minutes.',
    },
  },
});

// Fetch current user details - Requires JWT Auth
router.get('/me', authenticate, controller.getMe);
router.get('/me/profile', authenticate, ProfileController.getProfile);
router.put('/me/profile', authenticate, validate(unifiedProfileSchema), ProfileController.saveProfile);
router.get('/me/profile/resume-draft', authenticate, ProfileController.getResumeDraft);
router.post('/me/profile/merge-resume', authenticate, validate(mergeResumeSchema), ProfileController.mergeResume);
router.get('/me/profile/lexicon', authenticate, ProfileController.getSkillLexicon);
router.post('/me/profile/classify-skill', authenticate, ProfileController.classifySkill);
router.get('/me/career-snapshot', authenticate, controller.getCareerSnapshot);
router.get('/me/intelligence-history', authenticate, CareerLabController.intelligenceHistory);
router.get('/me/learning-preferences', authenticate, LearningPlanController.getPreferences);
router.put('/me/learning-preferences', authenticate, LearningPlanController.updatePreferences);
router.get('/me/notifications/settings', authenticate, controller.getNotificationSettings);
router.put('/me/notifications/settings', authenticate, validate(notificationPreferencesSchema), controller.updateNotificationSettings);
router.post('/me/notifications/test', authenticate, testEmailRateLimiter, validate(testEmailSchema), controller.sendTestNotificationEmail);

// Update profile details - Requires JWT Auth and validates the schema fields
router.put('/me', authenticate, validate(updateProfileSchema), controller.updateMe);

// Deletes the account and everything stored about it (X12)
router.delete('/me', authenticate, validate(deleteAccountSchema), controller.deleteMe);

export default router;
