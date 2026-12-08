import mongoose from 'mongoose';
import User from '../models/User.js';
import { Career, type ICareer } from '../models/Career.js';
import { CareerMatch } from '../models/CareerMatch.js';
import { escapeRegExp } from './skillMatching.js';

export interface ResolvedTargetCareer {
  career: ICareer | null;
  careerId: string | null;
  title: string | null;
  source: 'requested' | 'targetCareerId' | 'targetRole' | 'topMatch' | 'none';
}

/**
 * Canonical target-career resolver used across all backend services so an explicit
 * user-selected target role/career always takes precedence over `matches[0]`.
 */
export async function resolveTargetCareer(
  userId: string,
  requestedCareerId?: string | null
): Promise<ResolvedTargetCareer> {
  if (!mongoose.Types.ObjectId.isValid(userId)) {
    return { career: null, careerId: null, title: null, source: 'none' };
  }
  const uid = new mongoose.Types.ObjectId(userId);

  if (requestedCareerId && mongoose.Types.ObjectId.isValid(requestedCareerId)) {
    const career = await Career.findById(requestedCareerId);
    if (career) {
      return {
        career,
        careerId: career._id.toString(),
        title: career.title,
        source: 'requested'
      };
    }
  }

  const user = await User.findById(uid).select('targetCareerId targetRole primaryCareerDomain');

  if (user?.targetCareerId) {
    const career = await Career.findById(user.targetCareerId);
    if (career) {
      return {
        career,
        careerId: career._id.toString(),
        title: career.title,
        source: 'targetCareerId'
      };
    }
  }

  const roleTitle = (user?.targetRole || '').trim();
  if (roleTitle) {
    const career = await Career.findOne({
      title: new RegExp(`^${escapeRegExp(roleTitle)}$`, 'i'),
      isActive: { $ne: false },
      $or: [{ createdBy: { $exists: false } }, { createdBy: null }, { createdBy: uid }]
    });
    if (career) {
      return {
        career,
        careerId: career._id.toString(),
        title: career.title,
        source: 'targetRole'
      };
    }
  }

  const topMatch = await CareerMatch.findOne({ userId: uid })
    .sort({ matchScore: -1, confidence: -1, _id: 1 })
    .populate('careerId');
  const matchedCareer = topMatch?.careerId as unknown as ICareer | undefined;
  if (matchedCareer && matchedCareer._id) {
    return {
      career: matchedCareer,
      careerId: matchedCareer._id.toString(),
      title: matchedCareer.title,
      source: 'topMatch'
    };
  }

  return {
    career: null,
    careerId: null,
    title: roleTitle || null,
    source: 'none'
  };
}
