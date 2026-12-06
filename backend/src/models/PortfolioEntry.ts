import mongoose, { Schema, Document, Model, Types } from 'mongoose';

export type PortfolioVisibility = 'private' | 'shared';

/** Outcome of reading a linked public GitHub repository's languages (docs/SCORING.md section 15). */
export type GithubCheckStatus =
  | 'verified'
  | 'no_matching_skills'
  | 'not_github'
  | 'not_found_or_private'
  | 'rate_limited'
  | 'unavailable'
  | 'disabled_by_policy';

export interface IGithubLanguage {
  name: string;
  bytes: number;
  /** Fraction of the repository's code bytes, 0-1. */
  share: number;
}

/** The last check of the entry's link, kept so the result can be shown without asking GitHub again. */
export interface IGithubCheck {
  status: GithubCheckStatus;
  /** "owner/repo" as GitHub spells it, when the link is a GitHub repository. */
  repo?: string | null;
  /** The link that was checked. */
  url?: string | null;
  languages: IGithubLanguage[];
  /** Skills that carry evidence from this repository after the check. */
  skillsAdded: string[];
  /** True when the repository is a fork: its code is mostly someone else's, so it earns nothing. */
  fork?: boolean;
  message: string;
  checkedAt: Date;
}

/**
 * The last successful reading of the repository, which the github_repository evidence is built
 * from. It survives a later check that fails for a passing reason (rate limit, GitHub down,
 * switched off) and is cleared when the link changes, the repository is gone or private, or it no
 * longer contains a recognised language.
 */
export interface IGithubProof {
  url: string;
  repo: string;
  languages: IGithubLanguage[];
  /** Lexicon skills the repository's main languages correspond to. */
  skills: string[];
  pushedAt?: Date | null;
  checkedAt: Date;
}

/**
 * A piece of finished work the user records as evidence of skills.
 *
 * Everything on an entry is the user's own statement. SkillBridge does not check who made the
 * work or judge its quality, so an entry is never "assessed" evidence. The one thing it reads is
 * a public GitHub repository's language breakdown, when the link is to one and the zero-cost
 * policy allows the call (githubCheck / githubProof).
 */
export interface IPortfolioEntry extends Document<Types.ObjectId> {
  userId: Types.ObjectId;
  title: string;
  description: string;
  /** Canonical skill names the work used. */
  skills: string[];
  /** The day the work was finished, as stated by the user. */
  completedOn: Date;
  /** Where the work can be seen. Only entries with a link earn evidence points. */
  evidenceUrl?: string | null;
  /** The practice project this entry came from, when it did. */
  sourceProjectId?: Types.ObjectId | null;
  /** "shared" entries appear on the user's public portfolio page while sharing is switched on. */
  visibility: PortfolioVisibility;
  githubCheck?: IGithubCheck | null;
  githubProof?: IGithubProof | null;
  createdAt: Date;
  updatedAt: Date;
}

const GithubLanguageSchema = new Schema<IGithubLanguage>(
  { name: { type: String, required: true }, bytes: { type: Number, required: true }, share: { type: Number, required: true } },
  { _id: false }
);

const GithubCheckSchema = new Schema<IGithubCheck>(
  {
    status: {
      type: String,
      required: true,
      enum: ['verified', 'no_matching_skills', 'not_github', 'not_found_or_private', 'rate_limited', 'unavailable', 'disabled_by_policy']
    },
    repo: { type: String, default: null },
    url: { type: String, default: null },
    languages: { type: [GithubLanguageSchema], default: [] },
    skillsAdded: { type: [String], default: [] },
    fork: { type: Boolean },
    message: { type: String, default: '' },
    checkedAt: { type: Date, required: true }
  },
  { _id: false }
);

const GithubProofSchema = new Schema<IGithubProof>(
  {
    url: { type: String, required: true },
    repo: { type: String, required: true },
    languages: { type: [GithubLanguageSchema], default: [] },
    skills: { type: [String], default: [] },
    pushedAt: { type: Date, default: null },
    checkedAt: { type: Date, required: true }
  },
  { _id: false }
);

const PortfolioEntrySchema = new Schema<IPortfolioEntry>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    title: { type: String, required: true, trim: true },
    description: { type: String, default: '' },
    skills: { type: [String], default: [] },
    completedOn: { type: Date, required: true },
    evidenceUrl: { type: String, default: null },
    sourceProjectId: { type: Schema.Types.ObjectId, ref: 'LearningProject', default: null },
    visibility: { type: String, enum: ['private', 'shared'], default: 'private' },
    githubCheck: { type: GithubCheckSchema, default: null },
    githubProof: { type: GithubProofSchema, default: null }
  },
  { timestamps: true }
);

/** Whether a user's shared entries are reachable by link, and under which unguessable token. */
export interface IPortfolioShare extends Document<Types.ObjectId> {
  userId: Types.ObjectId;
  enabled: boolean;
  token: string | null;
  /** Show the owner's name on the public page. Off unless the user turns it on. */
  showName: boolean;
}

const PortfolioShareSchema = new Schema<IPortfolioShare>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    enabled: { type: Boolean, default: false },
    token: { type: String, default: null, index: true },
    showName: { type: Boolean, default: false }
  },
  { timestamps: true }
);

export const PortfolioEntry: Model<IPortfolioEntry> =
  (mongoose.models.PortfolioEntry as Model<IPortfolioEntry>) || mongoose.model<IPortfolioEntry>('PortfolioEntry', PortfolioEntrySchema);
export const PortfolioShare: Model<IPortfolioShare> =
  (mongoose.models.PortfolioShare as Model<IPortfolioShare>) || mongoose.model<IPortfolioShare>('PortfolioShare', PortfolioShareSchema);
export default PortfolioEntry;
