import { z } from 'zod';
import mongoose from 'mongoose';
import LearningResourceService from '../services/LearningResourceService.js';
import { AppError } from '../middlewares/errorHandler.js';
import { handle, userIdOf } from '../utils/requestHelpers.js';

const statusSchema = z.object({ status: z.enum(['saved', 'done']).nullable() }).strict();

/** Free third-party learning resources and the user's private marks on them. */
class LearningResourceController {
  /** Free third-party resources for the caller's gaps for a career (`careerId` query; default the best match). */
  forCareer = handle(async (req, res) => {
    const raw = req.query.careerId;
    if (raw !== undefined && (typeof raw !== 'string' || !mongoose.Types.ObjectId.isValid(raw))) {
      throw new AppError('Invalid request: careerId is not a valid id', 400, 'VALIDATION_ERROR');
    }
    res.status(200).json({ success: true, data: await LearningResourceService.forCareer(userIdOf(req), raw as string | undefined) });
  });

  mine = handle(async (req, res) => {
    res.status(200).json({ success: true, data: { resources: await LearningResourceService.mine(userIdOf(req)) } });
  });

  setStatus = handle(async (req, res) => {
    const parsed = statusSchema.safeParse(req.body ?? {});
    if (!parsed.success) throw new AppError('Invalid request: status must be "saved", "done" or null', 400, 'VALIDATION_ERROR');
    res.status(200).json({ success: true, data: { resource: await LearningResourceService.setStatus(userIdOf(req), req.params.resourceId, parsed.data.status) } });
  });
}

export default new LearningResourceController();
