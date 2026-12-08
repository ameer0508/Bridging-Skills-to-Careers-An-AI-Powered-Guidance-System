import mongoose, { Schema, Document, Model, Types } from 'mongoose';

export interface ICareerDomain extends Document<Types.ObjectId> {
  slug: string;
  name: string;
  description: string;
  specializations: string[];
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const CareerDomainSchema = new Schema<ICareerDomain>(
  {
    slug: { type: String, required: true, unique: true, trim: true },
    name: { type: String, required: true, unique: true, trim: true },
    description: { type: String, default: '' },
    specializations: { type: [String], default: [] },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

export const CareerDomain: Model<ICareerDomain> =
  (mongoose.models.CareerDomain as Model<ICareerDomain>) ||
  mongoose.model<ICareerDomain>('CareerDomain', CareerDomainSchema);

export default CareerDomain;
