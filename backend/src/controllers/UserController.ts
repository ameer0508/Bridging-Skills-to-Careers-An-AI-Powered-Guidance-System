import { Request, Response, NextFunction } from 'express';
import UserService from '../services/UserService.js';
import logger from '../config/logger.js';
import type { IUser } from '../models/User.js';

/** The profile fields the app reads. Missing education is null, never an invented default. */
const toProfile = (user: IUser) => ({
  id: user.id,
  fullName: user.fullName,
  email: user.email,
  avatar: user.avatar,
  role: user.role,
  accountStatus: user.accountStatus,
  primaryCareerDomain: user.primaryCareerDomain || '',
  secondaryCareerDomains: user.secondaryCareerDomains || [],
  targetCareerId: user.targetCareerId || null,
  targetRole: user.targetRole || '',
  targetSetAt: user.targetSetAt || null,
  pastTargets: (user.pastTargets || []).map(t => ({
    careerId: String(t.careerId),
    careerTitle: t.careerTitle,
    setAt: t.setAt || null,
    replacedAt: t.replacedAt
  })),
  education: user.education
    ? {
        degree: user.education.degree || '',
        branch: user.education.branch || '',
        institution: user.education.institution || '',
        startYear: user.education.startYear ?? null,
        endYear: user.education.endYear ?? null,
        grade: user.education.grade ? { value: user.education.grade.value, scale: user.education.grade.scale } : null
      }
    : null,
  onboardingCompleted: user.onboardingCompleted,
  onboardingCompletedAt: user.onboardingCompletedAt || null,
  profileCompleted: user.profileCompleted,
  bio: user.bio || '',
  location: user.location || '',
  experienceLevel: user.experienceLevel || 'entry',
  createdAt: user.createdAt,
  updatedAt: user.updatedAt,
  lastLogin: user.lastLogin
});

export class UserController {
  private userService: UserService;

  constructor() {
    this.userService = new UserService();
  }

  /**
   * Retrieves the current user's profile information.
   */
  getMe = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const userId = req.user!.userId;
      const user = await this.userService.getUserProfile(userId);
      res.status(200).json({
        success: true,
        data: toProfile(user)
      });
    } catch (error) {
      next(error);
    }
  };

  /**
   * Updates the current user's profile information.
   */
  deleteMe = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { default: AccountDeletionService } = await import('../services/AccountDeletionService.js');
      const result = await AccountDeletionService.deleteAccount(req.user!.userId, req.body.password);
      res.status(200).json({ success: true, data: { deleted: true, ...result } });
    } catch (error) {
      next(error);
    }
  };

  updateMe = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const userId = req.user!.userId;
      const updateData = req.body;
      if (updateData.onboardingCompleted && !updateData.onboardingCompletedAt) {
        updateData.onboardingCompletedAt = new Date();
      }
      const user = await this.userService.updateUserProfile(userId, updateData);

      // Trigger downstream intelligence recalculations if domain/target role changed or onboarding completed
      if (updateData.primaryCareerDomain || updateData.targetRole || updateData.targetCareerId || updateData.onboardingCompleted) {
        // One ordered run; a repeat with unchanged inputs is skipped by the service
        Promise.all([
          import('../services/RecalculationService.js').then(m => m.default.run(userId, 'target_role_changed')),
          import('../services/SnapshotService.js').then(m => m.default.createSnapshot(userId)),
        ]).catch(err => {
          logger.error('Downstream evaluation failure after domain update:', err);
        });
      }

      if (updateData.education || updateData.experienceLevel) {
        // Education and experience level feed readiness only
        import('../services/RecalculationService.js')
          .then(m => m.default.run(userId, 'profile_changed'))
          .catch(err => logger.error('Readiness recalculation failure after profile update:', err));
      }

      res.status(200).json({
        success: true,
        data: toProfile(user)
      });
    } catch (error) {
      next(error);
    }
  };

  /**
   * What the student keeps whatever their target: verified skills, finished roadmap tasks,
   * achievements, interview history and earlier targets.
   */
  getRecord = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { default: StudentRecordService } = await import('../services/StudentRecordService.js');
      const record = await StudentRecordService.getRecord(req.user!.userId);
      res.status(200).json({ success: true, data: record });
    } catch (error) {
      next(error);
    }
  };

  /** Readiness over time for one career (query careerId; default the target), with dated events. */
  getJourney = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { default: JourneyService } = await import('../services/JourneyService.js');
      const careerId = typeof req.query.careerId === 'string' && req.query.careerId ? req.query.careerId : undefined;
      res.status(200).json({ success: true, data: await JourneyService.getJourney(req.user!.userId, careerId) });
    } catch (error) {
      next(error);
    }
  };

  /**
   * Retrieves the unified server-side career snapshot for the current authenticated user.
   */
  getCareerSnapshot = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const userId = req.user!.userId;
      const { default: snapshotService } = await import('../services/SnapshotService.js');
      const snapshot = await snapshotService.getUnifiedCareerSnapshot(userId);
      res.status(200).json({
        success: true,
        data: snapshot,
      });
    } catch (error) {
      next(error);
    }
  };
}

export default UserController;
