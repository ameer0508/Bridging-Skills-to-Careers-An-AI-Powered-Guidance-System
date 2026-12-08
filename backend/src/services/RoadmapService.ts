import mongoose from 'mongoose';
import { LearningRoadmap } from '../models/LearningRoadmap.js';
import { RoadmapHistory } from '../models/RoadmapHistory.js';
import { User } from '../models/User.js';
import RoadmapEngine from './RoadmapEngine.js';
import ProgressService from './ProgressService.js';
import { RoadmapItemStatus } from '../models/LearningRoadmap.js';

class RoadmapService {
  /**
   * Stable career-context fingerprint for idempotent roadmap rebuilds:
   * userId + primaryCareerDomain + careerId + profileRevision
   */
  public async computeCareerContextFingerprint(userId: string, careerId: string): Promise<string> {
    const user = await User.findById(userId)
      .select('primaryCareerDomain targetCareerId profileRevision')
      .lean();
    const domain = (user?.primaryCareerDomain || '').trim();
    const rev = user?.profileRevision ?? 1;
    return `${userId}:${domain}:${careerId}:${rev}`;
  }

  /**
   * Retrieves the current roadmap for a user for a specific career.
   */
  public async getRoadmap(userId: string, careerId: string) {
    const roadmap = await LearningRoadmap.findOne({
      userId: new mongoose.Types.ObjectId(userId),
      careerId: new mongoose.Types.ObjectId(careerId)
    });

    return roadmap;
  }

  /**
   * Triggers the engine to regenerate the roadmap with the current context fingerprint.
   */
  public async generateRoadmap(userId: string, careerId: string, fingerprint?: string) {
    const fp = fingerprint ?? (await this.computeCareerContextFingerprint(userId, careerId));
    await RoadmapEngine.generateRoadmap(userId, careerId, fp);
    return await this.getRoadmap(userId, careerId);
  }

  /**
   * Updates an item's status.
   */
  public async updateItemStatus(
    userId: string,
    careerId: string,
    itemId: string,
    status: RoadmapItemStatus
  ) {
    return await ProgressService.updateItemStatus(userId, careerId, itemId, status);
  }

  /**
   * Fetches history for a specific roadmap.
   */
  public async getRoadmapHistory(userId: string, roadmapId: string) {
    return await RoadmapHistory.find({
      userId: new mongoose.Types.ObjectId(userId),
      roadmapId: new mongoose.Types.ObjectId(roadmapId)
    }).sort({ createdAt: -1 });
  }
}

export default new RoadmapService();
