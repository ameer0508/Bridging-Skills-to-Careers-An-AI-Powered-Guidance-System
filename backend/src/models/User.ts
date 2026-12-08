import mongoose, { Schema, Document, Model, Types } from 'mongoose';

/** What the user has told SkillBridge about how they study. Nothing here is assumed for them. */
export interface ILearningPreferences {
  /** Hours a week the user says they can study; absent until they set it. */
  hoursPerWeek?: number | null;
  /** In-app reminders. Off until the user switches them on. */
  reminders?: boolean;
  /** In-app milestone notifications. Off until the user switches them on. */
  milestoneNotifications?: boolean;
}

export type ProfileSource = 'none' | 'resume' | 'manual' | 'hybrid';

export interface IProfileEducation {
  institution: string;
  degree: string;
  specialization?: string;
  startYear?: string;
  graduationYear?: string;
  grade?: string;
  gradeValue?: string;
  gradeType?: string;
  gradeScale?: string;
  originalGradeText?: string;
  source?: 'manual' | 'resume';
}

export interface IProfileExperience {
  organization: string;
  jobTitle: string;
  employmentType?: string;
  duration?: string;
  responsibilities: string[];
  technologies: string[];
  achievements?: string[];
  source?: 'manual' | 'resume';
}

export interface IProfileProject {
  title: string;
  description: string;
  technologies: string[];
  skillsDemonstrated: string[];
  projectUrl?: string;
  duration?: string;
  contributions: string[];
  outcomes?: string[];
  source?: 'manual' | 'resume';
}

export interface IProfileCertification {
  name: string;
  issuer: string;
  issueDate?: string;
  credentialUrl?: string;
  source?: 'manual' | 'resume';
}

export interface IProfileSkillGroups {
  technical: string[];
  programmingLanguages: string[];
  frameworks: string[];
  databases: string[];
  tools: string[];
  softSkills: string[];
}

export interface IProfileCareerPreferences {
  targetRoles: string[];
  preferredDomains: string[];
  careerInterests: string[];
  experienceLevel?: string;
  learningGoals: string[];
}

export interface INotificationPreferences {
  emailAlerts: boolean;
  careerDigest: boolean;
  roadmapReminders: boolean;
  aiTips: boolean;
}

export type ThemePreference = 'light' | 'dark' | 'system';

export interface IUser extends Document<Types.ObjectId> {
  fullName?: string;
  name?: string;
  email: string;
  phone?: string;
  passwordHash?: string;
  accountStatus?: string;
  status?: string;
  role?: string;
  primaryCareerDomain?: string;
  secondaryCareerDomains?: string[];
  targetCareerId?: Types.ObjectId | null;
  targetRole?: string;
  onboardingCompleted?: boolean;
  onboardingCompletedAt?: Date;
  profileCompleted?: boolean;
  profileSource?: ProfileSource;
  experienceLevel?: string;
  degree?: string;
  branch?: string;
  semester?: string;
  cgpa?: number | string;
  academicProjects?: unknown[];
  skills?: string[];
  education?: IProfileEducation[];
  experience?: IProfileExperience[];
  projects?: IProfileProject[];
  certifications?: IProfileCertification[];
  skillGroups?: IProfileSkillGroups;
  careerPreferences?: IProfileCareerPreferences;
  bio?: string;
  location?: string;
  avatar?: string;
  avatarUrl?: string;
  lastLogin?: Date;
  learningPreferences?: ILearningPreferences;
  notificationPreferences?: INotificationPreferences;
  lastDigestSentAt?: Date;
  themePreference?: ThemePreference;
  profileRevision?: number;
  __v?: number;
  createdAt?: Date;
  updatedAt?: Date;
}

const ProfileEducationSchema = new Schema<IProfileEducation>(
  {
    institution: { type: String, default: '', trim: true },
    degree: { type: String, default: '', trim: true },
    specialization: { type: String, default: '', trim: true },
    startYear: { type: String, default: '', trim: true },
    graduationYear: { type: String, default: '', trim: true },
    grade: { type: String, default: '', trim: true },
    gradeValue: { type: String, default: '', trim: true },
    gradeType: { type: String, default: '', trim: true },
    gradeScale: { type: String, default: '', trim: true },
    originalGradeText: { type: String, default: '', trim: true },
    source: { type: String, enum: ['manual', 'resume'], default: 'manual' }
  },
  { _id: false }
);

const ProfileExperienceSchema = new Schema<IProfileExperience>(
  {
    organization: { type: String, default: '', trim: true },
    jobTitle: { type: String, default: '', trim: true },
    employmentType: { type: String, default: '', trim: true },
    duration: { type: String, default: '', trim: true },
    responsibilities: { type: [String], default: [] },
    technologies: { type: [String], default: [] },
    achievements: { type: [String], default: [] },
    source: { type: String, enum: ['manual', 'resume'], default: 'manual' }
  },
  { _id: false }
);

const ProfileProjectSchema = new Schema<IProfileProject>(
  {
    title: { type: String, required: true, trim: true },
    description: { type: String, default: '', trim: true },
    technologies: { type: [String], default: [] },
    skillsDemonstrated: { type: [String], default: [] },
    projectUrl: { type: String, default: '', trim: true },
    duration: { type: String, default: '', trim: true },
    contributions: { type: [String], default: [] },
    outcomes: { type: [String], default: [] },
    source: { type: String, enum: ['manual', 'resume'], default: 'manual' }
  },
  { _id: false }
);

const ProfileCertificationSchema = new Schema<IProfileCertification>(
  {
    name: { type: String, required: true, trim: true },
    issuer: { type: String, default: '', trim: true },
    issueDate: { type: String, default: '', trim: true },
    credentialUrl: { type: String, default: '', trim: true },
    source: { type: String, enum: ['manual', 'resume'], default: 'manual' }
  },
  { _id: false }
);

const UserSchema = new Schema<IUser>(
  {
    fullName: { type: String },
    name: { type: String },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    phone: { type: String, default: '' },
    passwordHash: { type: String, select: false },
    accountStatus: { type: String, default: 'active' },
    status: { type: String, default: 'active' },
    role: { type: String, default: 'user' },
    primaryCareerDomain: { type: String, default: '' },
    secondaryCareerDomains: { type: [String], default: [] },
    targetCareerId: { type: Schema.Types.ObjectId, ref: 'Career' },
    targetRole: { type: String, default: '' },
    onboardingCompleted: { type: Boolean, default: false },
    onboardingCompletedAt: { type: Date },
    profileCompleted: { type: Boolean, default: false },
    profileSource: { type: String, enum: ['none', 'resume', 'manual', 'hybrid'], default: 'none' },
    experienceLevel: { type: String, default: 'entry' },
    degree: { type: String, default: '' },
    branch: { type: String, default: '' },
    semester: { type: String, default: '' },
    cgpa: { type: Schema.Types.Mixed, default: '' },
    academicProjects: { type: [Schema.Types.Mixed], default: [] },
    skills: { type: [String], default: [] },
    education: { type: [ProfileEducationSchema], default: [] },
    experience: { type: [ProfileExperienceSchema], default: [] },
    projects: { type: [ProfileProjectSchema], default: [] },
    certifications: { type: [ProfileCertificationSchema], default: [] },
    skillGroups: {
      technical: { type: [String], default: [] },
      programmingLanguages: { type: [String], default: [] },
      frameworks: { type: [String], default: [] },
      databases: { type: [String], default: [] },
      tools: { type: [String], default: [] },
      softSkills: { type: [String], default: [] }
    },
    careerPreferences: {
      targetRoles: { type: [String], default: [] },
      preferredDomains: { type: [String], default: [] },
      careerInterests: { type: [String], default: [] },
      experienceLevel: { type: String, default: 'entry' },
      learningGoals: { type: [String], default: [] }
    },
    bio: { type: String, default: '' },
    location: { type: String, default: '' },
    avatar: { type: String, default: '' },
    avatarUrl: { type: String, default: '' },
    lastLogin: { type: Date },
    learningPreferences: {
      hoursPerWeek: { type: Number, min: 1, max: 60, default: null },
      reminders: { type: Boolean, default: false },
      milestoneNotifications: { type: Boolean, default: false }
    },
    notificationPreferences: {
      emailAlerts: { type: Boolean, default: true },
      careerDigest: { type: Boolean, default: true },
      roadmapReminders: { type: Boolean, default: true },
      aiTips: { type: Boolean, default: false }
    },
    lastDigestSentAt: { type: Date },
    themePreference: { type: String, enum: ['light', 'dark', 'system'], default: 'light' },
    profileRevision: { type: Number, default: 1 }
  },
  { timestamps: true }
);

UserSchema.set('toJSON', {
  // Mongoose types the serialised object loosely; `any` is required by its transform signature
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  transform: (_doc, ret: Record<string, any>) => {
    ret.id = ret._id ? String(ret._id) : ret.id;
    delete ret.passwordHash;
    delete ret.__v;
    return ret;
  }
});

export const User: Model<IUser> =
  (mongoose.models.User as Model<IUser>) || mongoose.model<IUser>('User', UserSchema);
export default User;
