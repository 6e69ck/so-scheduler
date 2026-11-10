import mongoose from 'mongoose';

export interface IEvent extends mongoose.Document {
  show: string;
  clientName: string;
  companyName: string;
  date: Date;
  endDate?: Date | null;
  startTime: string; // 24h format like 10:00
  endTime: string;   // 24h format like 10:15
  arrivalLeadMinutes?: number | null;
  location: string;
  billingAddress?: string;
  notes: string;
  status: 'None' | 'Planning' | 'Confirmed' | 'Completed';
  salesAssoc: string;
  clientPhone: string;
  clientEmail: string;
  totalPrice: number;
  gear: string[];
  staff: string[];
  neededPeople: number;
  eventNumber?: number;
  linkedId?: string;
  surcharges?: { name: string, value: string }[];
  billingName?: string;
  billingPhone?: string;
  isPublished?: boolean;
  publishedAt?: Date;
}

const EventSchema = new mongoose.Schema<IEvent>({
  show: { type: String, required: true },
  clientName: { type: String, default: '' },
  companyName: { type: String, default: '' },
  date: { type: Date, required: true },
  endDate: { type: Date, default: null },
  startTime: { type: String, required: true },
  endTime: { type: String, required: true },
  arrivalLeadMinutes: { type: Number, default: null, min: 0, max: 1440, validate: { validator: (value: number | null) => value === null || Number.isInteger(value), message: 'Arrival lead must be a whole number' } },
  billingAddress: { type: String, default: '' },
  billingName: { type: String, default: '' },
  billingPhone: { type: String, default: '' },
  location: { type: String, default: '' },
  notes: { type: String, default: '' },
  status: { type: String, enum: ['None', 'Planning', 'Confirmed', 'Completed'], default: 'None' },
  salesAssoc: { type: String, default: '' },
  clientPhone: { type: String, default: '' },
  clientEmail: { type: String, default: '' },
  totalPrice: { type: Number, default: 0 },
  gear: { type: [String], default: [] },
  staff: { type: [String], default: [] },
  neededPeople: { type: Number, default: 0 },
  eventNumber: { type: Number },
  linkedId: { type: String, default: null },
  surcharges: { type: [{ name: String, value: String }], default: [] },
  isPublished: { type: Boolean, default: false },
  publishedAt: { type: Date },
}, {
  timestamps: true,
  toJSON: { virtuals: true },
  toObject: { virtuals: true },
});

if (mongoose.models.Event) {
  delete mongoose.models.Event;
}

export default mongoose.model<IEvent>('Event', EventSchema);
