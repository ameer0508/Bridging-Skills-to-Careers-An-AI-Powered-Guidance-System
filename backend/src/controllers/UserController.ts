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
      }
      const user = await this.userService.updateUserProfile(userId, updateData);

      // Trigger downstream intelligence recalculations if domain/target role changed or onboarding completed
      if (updateData.primaryCareerDomain || updateData.targetRole || updateData.onboardingCompleted) {
        // Await recalculation so returning users immediately see updated recommendations/matches
        await Promise.all([
          import('../services/RecalculationService.js').then(m => m.default.run(userId, 'target_role_changed')),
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
}

export default UserController;
