import { NextResponse } from 'next/server';
import dbConnect from '@/lib/mongodb';
import Event from '@/models/Event';
import Counter from '@/models/Counter';
import { isAuthenticated, unauthorizedResponse } from '@/lib/auth';

export async function GET(req: Request) {
  if (!(await isAuthenticated(req))) return unauthorizedResponse();
  try {
    await dbConnect();
    const events = await Event.find({}).sort({ date: 1, startTime: 1 });
    return NextResponse.json(events);
  } catch (error: any) {
    return NextResponse.json({ error: 'Failed to fetch events: ' + error.message }, { status: 500 });
  }
}

export async function POST(req: Request) {
  if (!(await isAuthenticated(req))) return unauthorizedResponse();

  try {
    await dbConnect();
    const body = await req.json();
    if (body.endDate !== undefined && body.endDate !== null && (typeof body.endDate !== 'string' || !/^\d{4}-\d{2}-\d{2}(?:T.*)?$/.test(body.endDate) || Number.isNaN(Date.parse(body.endDate)))) {
      return NextResponse.json({ error: 'End date must be a valid calendar date' }, { status: 400 });
    }
    if (body.arrivalLeadMinutes !== undefined && body.arrivalLeadMinutes !== null && (!Number.isInteger(body.arrivalLeadMinutes) || body.arrivalLeadMinutes < 0 || body.arrivalLeadMinutes > 1440)) {
      return NextResponse.json({ error: 'Arrival lead must be a whole number from 0 to 1440 minutes' }, { status: 400 });
    }

    if (body.endDate && `${new Date(body.endDate).toISOString().slice(0, 10)}T${body.endTime}` <= `${new Date(body.date).toISOString().slice(0, 10)}T${body.startTime}`) {
      return NextResponse.json({ error: 'Explicit end date/time must be after the start' }, { status: 400 });
    }

    if (body.linkedId) {
      const parentEvent = await Event.findById(body.linkedId);
      if (parentEvent) {
        body.eventNumber = parentEvent.eventNumber;
        body.clientName = parentEvent.clientName;
        body.companyName = parentEvent.companyName;
        body.clientPhone = parentEvent.clientPhone;
        body.clientEmail = parentEvent.clientEmail;
        body.totalPrice = parentEvent.totalPrice;
        body.salesAssoc = parentEvent.salesAssoc;
        body.billingAddress = parentEvent.billingAddress;
        body.billingName = parentEvent.billingName;
        body.billingPhone = parentEvent.billingPhone;
        body.surcharges = parentEvent.surcharges;
      }
    } else {
      // Auto-increment eventNumber
      const counter = await Counter.findByIdAndUpdate(
        { _id: 'eventNumber' },
        { $inc: { seq: 1 }, $setOnInsert: { type: 'counter' } },
        { new: true, upsert: true }
      );
      body.eventNumber = counter.seq;
    }

    const newEvent = await Event.create(body);
    return NextResponse.json(newEvent, { status: 201 });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }
}
