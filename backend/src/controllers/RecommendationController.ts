import { Request, Response, NextFunction } from 'express';
import mongoose from 'mongoose';
import RecommendationService from '../services/RecommendationService.js';
import RecommendationEngine from '../services/RecommendationEngine.js';
import NextBestActionService from '../services/NextBestActionService.js';
import { AppError } from '../middlewares/errorHandler.js';
import { RecommendationStatus } from '../models/Recommendation.js';

class RecommendationController {
  /**
   * Ranked next actions for a career (`careerId` query; default the target role or best match).
   */
  getNextActions = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const raw = req.query.careerId;
      if (raw !== undefined && (typeof raw !== 'string' || !mongoose.Types.ObjectId.isValid(raw))) {
        throw new AppError('Invalid request: careerId is not a valid id', 400, 'VALIDATION_ERROR');
      }
      res.status(200).json({ success: true, data: await NextBestActionService.forUser(req.user!.userId, raw as string | undefined) });
    } catch (error) {
      next(error);
    }
  };

  /**
   * Retrieves all recommendations for the authenticated user.
   */
  getRecommendations = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const userId = req.user?.userId;
      if (!userId) throw new AppError('Authentication is required.', 401);

      const recommendations = await RecommendationService.getUserRecommendations(userId);

      // Trigger first-time compute if none exist (normally async)
      if (recommendations.length === 0) {
        await RecommendationEngine.generateForUser(userId);
        const fresh = await RecommendationService.getUserRecommendations(userId);
        res.status(200).json({ success: true, data: { recommendations: fresh } });
        return;
      }

      res.status(200).json({
        success: true,
        data: { recommendations }
      });
    } catch (error) {
      next(error);
    }
  };

  /**
   * Updates the status of a specific recommendation (e.g. accepted, dismissed)
   */
  updateStatus = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const userId = req.user?.userId;
      const { id } = req.params;
      const { status } = req.body;

      if (!userId) throw new AppError('Authentication is required.', 401);
      if (!status) throw new AppError('Status is required.', 400);

      const validStatuses: RecommendationStatus[] = [
        'active',
        'accepted',
        'dismissed',
        'completed',
        'saved_for_later'
      ];
      if (!validStatuses.includes(status as RecommendationStatus)) {
        throw new AppError('Invalid status value.', 400);
      }

      const updated = await RecommendationService.updateRecommendationStatus(
        userId,
        id,
        status as RecommendationStatus
      );

      res.status(200).json({
        success: true,
        data: { recommendation: updated }
      });
    } catch (error) {
      next(error);
    }
  };

  /**
   * Forces fresh recalculation of recommendations for the authenticated user.
   */
  regenerateRecommendations = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const userId = req.user?.userId;
      if (!userId) throw new AppError('Authentication is required.', 401);

      await RecommendationEngine.generateForUser(userId);
      const fresh = await RecommendationService.getUserRecommendations(userId);

      res.status(200).json({
        success: true,
        data: { recommendations: fresh }
      });
    } catch (error) {
      next(error);
    }
  };
}


export default new RecommendationController();
