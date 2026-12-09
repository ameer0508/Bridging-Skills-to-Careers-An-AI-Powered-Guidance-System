import { Request, Response, NextFunction } from 'express';
import UserService from '../services/UserService.js';
import logger from '../config/logger.js';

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
        data: {
          id: user.id,
          fullName: user.fullName,
          email: user.email,
          phone: user.phone || '',
          avatar: user.avatar,
          role: user.role,
          accountStatus: user.accountStatus,
          primaryCareerDomain: user.primaryCareerDomain || '',
          secondaryCareerDomains: user.secondaryCareerDomains || [],
          targetCareerId: user.targetCareerId || null,
          targetRole: user.targetRole || '',
          onboardingCompleted: user.onboardingCompleted,
          onboardingCompletedAt: user.onboardingCompletedAt || null,
          profileCompleted: user.profileCompleted,
          profileSource: user.profileSource || 'none',
          degree: user.degree || '',
          branch: user.branch || '',
          semester: user.semester || '',
          cgpa: user.cgpa || '',
          skills: user.skills || [],
          bio: user.bio || '',
          location: user.location || '',
          experienceLevel: user.experienceLevel || 'entry',
          themePreference: user.themePreference || 'light',
          notificationPreferences: user.notificationPreferences || {
            emailAlerts: true,
            careerDigest: true,
            roadmapReminders: true,
            aiTips: false
          },
          createdAt: user.createdAt,
          updatedAt: user.updatedAt,
          lastLogin: user.lastLogin
        }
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
      if (updateData.targetRole && !updateData.targetCareerId) {
        const { Career } = await import('../models/Career.js');
        const escaped = String(updateData.targetRole).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const matchedCareer =
          (await Career.findOne({ title: new RegExp(`^${escaped}$`, 'i') }).select('_id')) ||
          (await Career.findOne({ title: new RegExp(escaped, 'i') }).select('_id'));
        updateData.targetCareerId = matchedCareer ? matchedCareer._id : null;
      } else if ('targetRole' in updateData && !updateData.targetRole && !('targetCareerId' in updateData)) {
        updateData.targetCareerId = null;
      } else if (updateData.targetCareerId && !('targetRole' in updateData)) {
        const { Career } = await import('../models/Career.js');
        const matchedCareer = await Career.findById(updateData.targetCareerId).select('title');
        if (matchedCareer?.title) {
          updateData.targetRole = matchedCareer.title;
        }
      }
      const user = await this.userService.updateUserProfile(userId, updateData);

      // Trigger downstream intelligence recalculations if skills, domain, target role/career or onboarding changed
      const skillsChanged = Boolean(updateData.skills || updateData.academicProjects);
      const roleChanged = Boolean(
        'primaryCareerDomain' in updateData ||
          'targetRole' in updateData ||
          'targetCareerId' in updateData ||
          updateData.onboardingCompleted
      );
      if (skillsChanged || roleChanged) {
        await import('../models/User.js').then(m =>
          m.default.updateOne({ _id: userId }, { $inc: { profileRevision: 1 } })
        );
        if (skillsChanged) {
          const { default: UnifiedProfileService } = await import('../services/UnifiedProfileService.js');
          await UnifiedProfileService.syncUserSkills(userId).catch(err => {
            logger.error('Skill sync failure after profile update:', err);
          });
        }
        await Promise.all([
          import('../services/RecalculationService.js').then(m =>
            m.default.run(
              userId,
              skillsChanged ? 'skill_evidence_changed' : 'target_role_changed'
            )
          ),
          import('../services/SnapshotService.js').then(m => m.default.createSnapshot(userId)),
        ]).catch(err => {
          logger.error('Downstream evaluation failure after domain update:', err);
        });
      }

      res.status(200).json({
        success: true,
        data: {
          id: user.id,
          fullName: user.fullName,
          email: user.email,
          phone: user.phone || '',
          avatar: user.avatar,
          role: user.role,
          accountStatus: user.accountStatus,
          primaryCareerDomain: user.primaryCareerDomain || '',
          secondaryCareerDomains: user.secondaryCareerDomains || [],
          targetCareerId: user.targetCareerId || null,
          targetRole: user.targetRole || '',
          onboardingCompleted: user.onboardingCompleted,
          onboardingCompletedAt: user.onboardingCompletedAt || null,
          profileCompleted: user.profileCompleted,
          profileSource: user.profileSource || 'none',
          degree: user.degree || '',
          branch: user.branch || '',
          semester: user.semester || '',
          cgpa: user.cgpa || '',
          skills: user.skills || [],
          bio: user.bio || '',
          location: user.location || '',
          experienceLevel: user.experienceLevel || 'entry',
          themePreference: user.themePreference || 'light',
          notificationPreferences: user.notificationPreferences || {
            emailAlerts: true,
            careerDigest: true,
            roadmapReminders: true,
            aiTips: false
          },
          createdAt: user.createdAt,
          updatedAt: user.updatedAt,
          lastLogin: user.lastLogin
        }
      });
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

  getNotificationSettings = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const userId = req.user!.userId;
      const { default: EmailNotificationService } = await import('../services/EmailNotificationService.js');
      const settings = await EmailNotificationService.getSettings(userId);
      res.status(200).json({ success: true, data: settings });
    } catch (error) {
      next(error);
    }
  };

  updateNotificationSettings = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const userId = req.user!.userId;
      const { default: EmailNotificationService } = await import('../services/EmailNotificationService.js');
      const preferences = await EmailNotificationService.updateSettings(userId, req.body);
      res.status(200).json({ success: true, data: { preferences } });
    } catch (error) {
      next(error);
    }
  };

  sendTestNotificationEmail = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const userId = req.user!.userId;
      const { default: EmailNotificationService } = await import('../services/EmailNotificationService.js');
      const result = await EmailNotificationService.sendTestEmail(userId);
      res.status(200).json({ success: true, data: result });
    } catch (error) {
      next(error);
    }
  };
}

export default UserController;
