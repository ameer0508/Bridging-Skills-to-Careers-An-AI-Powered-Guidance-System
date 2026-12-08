import { Request, Response, NextFunction } from 'express';
import UserSkillService from '../services/UserSkillService.js';
import { AppError } from '../middlewares/errorHandler.js';
import { ISkill } from '../models/Skill.js';

class SkillController {
  /**
   * Retrieves all skills for the authenticated user, grouped by category.
   */
  getMine = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const userId = req.user?.userId;
      if (!userId) {
        throw new AppError('Authentication is required.', 401);
      }

      const userSkills = await UserSkillService.getUserSkills(userId);

      const grouped: Record<string, unknown[]> = {};

      for (const us of userSkills) {
        const skill = us.skillId as unknown as ISkill; // populated canonical skill
        if (!skill) continue;

        const category = skill.category || 'Uncategorized';
        if (!grouped[category]) grouped[category] = [];

        grouped[category].push({
          id: us.id,
          skillId: skill.id,
          name: skill.canonicalName,
          evidenceScore: us.evidenceScore,
          evidences: us.evidences,
          aliases: skill.aliases
        });
      }

      res.status(200).json({
        success: true,
        data: {
          categories: grouped,
          totalSkills: userSkills.length
        }
      });
    } catch (error) {
      next(error);
    }
  };

  /**
   * Retrieves the career-aware skill relationship graph with user evidence annotations.
   */
  getGraph = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const userId = req.user?.userId;
      if (!userId) {
        throw new AppError('Authentication is required.', 401);
      }
      const careerId = typeof req.query.careerId === 'string' ? req.query.careerId : undefined;
      const { default: SkillGraphService } = await import('../services/SkillGraphService.js');
      const graph = await SkillGraphService.getCareerAwareGraph(userId, careerId);

      res.status(200).json({
        success: true,
        data: graph
      });
    } catch (error) {
      next(error);
    }
  };
}

export default new SkillController();
