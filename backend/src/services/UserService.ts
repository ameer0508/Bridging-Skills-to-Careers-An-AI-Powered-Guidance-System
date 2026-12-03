import mongoose from 'mongoose';
import UserRepository from '../repositories/UserRepository.js';
import { IUser, type IPastTarget } from '../models/User.js';
import { Career } from '../models/Career.js';
import { escapeRegExp } from '../utils/skillMatching.js';
import { AppError } from '../middlewares/errorHandler.js';

export class UserService {
  private userRepository: UserRepository;

  constructor() {
    this.userRepository = new UserRepository();
  }

  /**
   * Retrieves a user profile. Throws a 404 if the user is missing.
   */
  async getUserProfile(userId: string): Promise<IUser> {
    const user = await this.userRepository.findById(userId);
    if (!user) {
      const error = new Error('User not found.') as AppError;
      error.statusCode = 404;
      error.code = 'USER_NOT_FOUND';
      throw error;
    }
    return user;
  }

  /**
   * Updates user profile parameters.
   *
   * Changing the target career keeps the previous one in `pastTargets`, so the student's history
   * survives the change. A target given only by title is resolved to the catalogue career of
   * that title (and vice versa), so targetCareerId and targetRole stay in step.
   */
  async updateUserProfile(userId: string, updateData: Partial<IUser>): Promise<IUser> {
    const current = await this.getUserProfile(userId);
    const update: Record<string, unknown> = { ...updateData };

    const targetGiven = updateData.targetCareerId !== undefined || updateData.targetRole !== undefined;
    if (targetGiven) {
      const next = await this.resolveTarget(updateData);
      if (next.careerId !== undefined) update.targetCareerId = next.careerId;
      if (next.title !== undefined) update.targetRole = next.title;

      const before = current.targetCareerId ? String(current.targetCareerId) : '';
      const after = next.careerId ? String(next.careerId) : '';
      const titleChanged = (current.targetRole || '').trim().toLowerCase() !== (next.title ?? current.targetRole ?? '').trim().toLowerCase();
      if (before !== after || titleChanged) {
        update.targetSetAt = new Date();
        const previous = await this.previousTarget(current);
        if (previous) {
          // Newest first, and one entry per career
          const kept = (current.pastTargets || []).filter(t => String(t.careerId) !== String(previous.careerId) && String(t.careerId) !== after);
          update.pastTargets = [previous, ...kept].slice(0, 20);
        }
      }
    }

    const user = await this.userRepository.update(userId, update as Partial<IUser>);
    if (!user) {
      const error = new Error('User not found.') as AppError;
      error.statusCode = 404;
      error.code = 'USER_NOT_FOUND';
      throw error;
    }
    return user;
  }

  /** The career a target update points at, by id or by exact title (case ignored). */
  private async resolveTarget(updateData: Partial<IUser>): Promise<{ careerId?: mongoose.Types.ObjectId | null; title?: string }> {
    const rawId = updateData.targetCareerId ? String(updateData.targetCareerId) : '';
    if (rawId && mongoose.Types.ObjectId.isValid(rawId)) {
      const career = await Career.findById(rawId).select('title').lean();
      if (!career) {
        const error = new Error('Career not found.') as AppError;
        error.statusCode = 404;
        error.code = 'CAREER_NOT_FOUND';
        throw error;
      }
      return { careerId: career._id, title: updateData.targetRole?.trim() || career.title };
    }
    if (rawId) {
      const error = new Error('Invalid career id.') as AppError;
      error.statusCode = 400;
      error.code = 'INVALID_CAREER_ID';
      throw error;
    }
    const title = (updateData.targetRole ?? '').trim();
    if (!title) return { careerId: null, title: '' };
    const career = await Career.findOne({ title: new RegExp(`^${escapeRegExp(title)}$`, 'i') })
      .select('_id')
      .lean();
    // A free-text role with no catalogue career keeps no career id
    return { careerId: career ? career._id : null, title };
  }

  /** The current target as a past-target record, or null when there is no catalogue career to keep. */
  private async previousTarget(user: IUser): Promise<IPastTarget | null> {
    let careerId = user.targetCareerId ?? null;
    let careerTitle = '';
    if (careerId) {
      const career = await Career.findById(careerId).select('title').lean();
      careerTitle = career?.title || user.targetRole || '';
    } else if (user.targetRole?.trim()) {
      const career = await Career.findOne({ title: user.targetRole.trim() }).select('_id title').lean();
      if (career) {
        careerId = career._id;
        careerTitle = career.title;
      }
    }
    if (!careerId) return null;
    return { careerId, careerTitle, setAt: user.targetSetAt ?? null, replacedAt: new Date() };
  }
}

export default UserService;
