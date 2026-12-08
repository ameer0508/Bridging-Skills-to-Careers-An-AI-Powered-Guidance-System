import { NextFunction, Request, Response } from 'express';
import UnifiedProfileService from '../services/UnifiedProfileService.js';
import { AppError } from '../middlewares/errorHandler.js';

export class ProfileController {
  public static async getProfile(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) throw new AppError('Unauthorized', 401, 'UNAUTHORIZED');
      const profile = await UnifiedProfileService.getUnifiedProfile(req.user.userId);
      res.status(200).json({ success: true, message: 'Unified profile retrieved', data: { profile } });
    } catch (error) {
      next(error);
    }
  }

  public static async saveProfile(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) throw new AppError('Unauthorized', 401, 'UNAUTHORIZED');
      const profile = await UnifiedProfileService.saveUnifiedProfile(req.user.userId, req.body);
      res.status(200).json({
        success: true,
        message: 'Unified profile saved and career intelligence updated',
        data: { profile }
      });
    } catch (error) {
      next(error);
    }
  }

  public static async getResumeDraft(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) throw new AppError('Unauthorized', 401, 'UNAUTHORIZED');
      const draft = await UnifiedProfileService.getResumeDraft(req.user.userId);
      res.status(200).json({ success: true, message: 'Resume draft retrieved', data: draft });
    } catch (error) {
      next(error);
    }
  }

  public static async mergeResume(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) throw new AppError('Unauthorized', 401, 'UNAUTHORIZED');
      const strategy = req.body?.strategy === 'replace_with_resume' ? 'replace_with_resume' : 'merge';
      const profile = await UnifiedProfileService.mergeActiveResume(req.user.userId, strategy);
      res.status(200).json({
        success: true,
        message: 'Resume merged into unified profile',
        data: { profile }
      });
    } catch (error) {
      next(error);
    }
  }

  public static async getSkillLexicon(_req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const skills = UnifiedProfileService.getSkillLexicon();
      res.status(200).json({ success: true, message: 'Skill lexicon retrieved', data: { skills } });
    } catch (error) {
      next(error);
    }
  }

  public static async classifySkill(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { term, selectedGroup } = req.body as { term?: string; selectedGroup?: string };
      const validGroups = ['programmingLanguages', 'frameworks', 'databases', 'tools', 'softSkills', 'technical'];
      const groupParam = selectedGroup && validGroups.includes(selectedGroup)
        ? (selectedGroup as 'programmingLanguages' | 'frameworks' | 'databases' | 'tools' | 'softSkills' | 'technical')
        : undefined;
      const result = await UnifiedProfileService.classifySkillInput(String(term || ''), groupParam);
      res.status(200).json({ success: true, data: result });
    } catch (error) {
      next(error);
    }
  }
}

export default ProfileController;
