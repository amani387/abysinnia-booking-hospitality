import type {
  BookingDetail,
  BookingResponse,
  BookingSummary,
  CancellationResponse,
  LockRequest,
  LockResponse,
  PaymentInitiateRequest,
  PaymentInitiateResponse,
  PropertyDetail,
  PropertySummary,
  RegisterRequest,
  RoomStatus,
  TokenResponse,
  UserResponse,
} from '@ethiopia-booking/api-types';
import { config } from '../config.js';
import { relField, relName } from '../lib/params.js';
import { badRequest, conflict, forbidden, notFound } from '../lib/errors.js';
import { getSupabase } from '../lib/supabase.js';

const LOCK_TTL_MS = config.lockTtlMinutes * 60 * 1000;

export async function registerUser(body: RegisterRequest): Promise<UserResponse> {
  const supabase = getSupabase();
  const { data, error } = await supabase.auth.admin.createUser({
    email: body.email,
    password: body.password,
    email_confirm: true,
    user_metadata: { full_name: body.fullName, role: body.role },
  });

  if (error) {
    if (error.message.toLowerCase().includes('already')) {
      throw conflict('Email already exists');
    }
    throw badRequest(error.message);
  }

  const userId = data.user!.id;
  await supabase.from('profiles').upsert({
    id: userId,
    email: body.email,
    full_name: body.fullName,
    phone: body.phone ?? null,
    role: body.role,
  });

  return {
    id: userId,
    email: body.email,
    fullName: body.fullName,
    role: body.role,
  };
}

export async function loginUser(email: string, password: string): Promise<TokenResponse> {
  const supabase = getSupabase();
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error || !data.session) {
    throw badRequest('Invalid email or password');
  }

  return {
    accessToken: data.session.access_token,
    refreshToken: data.session.refresh_token,
    expiresIn: data.session.expires_in ?? 3600,
  };
}

export async function searchProperties(params: {
  subcity?: string;
  category?: string;
  checkIn?: string;
  checkOut?: string;
}): Promise<PropertySummary[]> {
  const supabase = getSupabase();
  let query = supabase
    .from('businesses')
    .select('id, name, category, subcity, thumbnail_url, rating, price_from, is_approved')
    .eq('is_approved', true);

  if (params.subcity) query = query.ilike('subcity', `%${params.subcity}%`);
  if (params.category) query = query.eq('category', params.category);

  const { data, error } = await query;
  if (error) throw badRequest(error.message);

  const mapRow = (row: {
    id: string;
    name: string;
    category: string;
    subcity: string;
    thumbnail_url: string | null;
    rating: number | null;
    price_from: number | null;
  }) => ({
    id: row.id,
    name: row.name,
    category: row.category,
    subcity: row.subcity,
    thumbnailUrl: row.thumbnail_url ?? undefined,
    rating: row.rating ?? undefined,
    priceFrom: row.price_from ?? undefined,
    isLive: true,
  });

  const businesses = data ?? [];
  if (!params.checkIn || !params.checkOut) {
    return businesses.map(mapRow);
  }

  const windowStart = toStayStart(params.checkIn);
  const windowEnd = toStayEnd(params.checkOut);

  const available: PropertySummary[] = [];
  for (const row of businesses) {
    const { data: rooms } = await supabase
      .from('rooms')
      .select('id')
      .eq('business_id', row.id)
      .eq('is_active', true);

    if (!rooms?.length) continue;

    const roomIds = rooms.map((r) => r.id);
    const { booked, pending } = await getOccupiedRoomIds(row.id, roomIds, windowStart, windowEnd);
    const hasAvailable = rooms.some((r) => !booked.has(r.id) && !pending.has(r.id));
    if (hasAvailable) available.push(mapRow(row));
  }

  return available;
}

export async function getPropertyDetail(
  propertyId: string,
  checkIn?: string,
  checkOut?: string,
): Promise<PropertyDetail> {
  const supabase = getSupabase();
  const { data: business, error } = await supabase
    .from('businesses')
    .select('*')
    .eq('id', propertyId)
    .single();

  if (error || !business) throw notFound('Property not found');

  const { data: floorPlans } = await supabase
    .from('floor_plans')
    .select('id, svg_content')
    .eq('business_id', propertyId);

  const { data: allRooms } = await supabase.from('rooms').select('*').eq('business_id', propertyId);

  const windowStart = checkIn ? toStayStart(checkIn) : undefined;
  const windowEnd = checkOut ? toStayEnd(checkOut) : undefined;
  const roomStatuses = await resolveRoomStatuses(propertyId, allRooms ?? [], windowStart, windowEnd);
  const plans = (floorPlans ?? []).map((plan) => ({
    planId: plan.id,
    svgContent: plan.svg_content,
    rooms: roomStatuses,
  }));

  return {
    id: business.id,
    name: business.name,
    description: business.description ?? '',
    images: business.images ?? [],
    floorPlans: plans,
    cancellationPolicy: business.cancellation_policy ?? 'flexible',
  };
}

async function getOccupiedRoomIds(
  propertyId: string,
  roomIds: string[],
  windowStart: string,
  windowEnd: string,
): Promise<{ booked: Set<string>; pending: Set<string> }> {
  const supabase = getSupabase();
  const now = new Date().toISOString();

  const [{ data: bookings }, { data: locks }] = await Promise.all([
    supabase
      .from('bookings')
      .select('room_id')
      .eq('business_id', propertyId)
      .in('room_id', roomIds)
      .eq('status', 'confirmed')
      .lt('check_in', windowEnd)
      .gt('check_out', windowStart),
    supabase
      .from('reservation_locks')
      .select('room_id')
      .eq('business_id', propertyId)
      .in('room_id', roomIds)
      .eq('status', 'active')
      .gt('expires_at', now)
      .lt('check_in', windowEnd)
      .gt('check_out', windowStart),
  ]);

  return {
    booked: new Set((bookings ?? []).map((b) => b.room_id)),
    pending: new Set((locks ?? []).map((l) => l.room_id)),
  };
}

function toStayStart(date: string): string {
  return new Date(`${date}T14:00:00.000Z`).toISOString();
}

function toStayEnd(date: string): string {
  return new Date(`${date}T11:00:00.000Z`).toISOString();
}

async function resolveRoomStatuses(
  propertyId: string,
  rooms: Array<{
    id: string;
    zone_id: string;
    name: string;
    capacity: number;
    price: number;
    amenities: string[] | null;
    is_active: boolean;
  }>,
  windowStart?: string,
  windowEnd?: string,
): Promise<RoomStatus[]> {
  const supabase = getSupabase();
  const roomIds = rooms.map((r) => r.id);
  if (roomIds.length === 0) return [];

  const now = new Date().toISOString();
  const start = windowStart ?? now;
  const end = windowEnd ?? now;

  const { booked, pending } = await getOccupiedRoomIds(propertyId, roomIds, start, end);

  return rooms.map((room) => ({
    roomId: room.id,
    zoneId: room.zone_id,
    name: room.name,
    capacity: room.capacity,
    price: Number(room.price),
    amenities: room.amenities ?? [],
    status: !room.is_active
      ? 'offline'
      : booked.has(room.id)
        ? 'booked'
        : pending.has(room.id)
          ? 'pending'
          : 'available',
  }));
}

export async function createLock(userId: string, body: LockRequest): Promise<LockResponse> {
  const supabase = getSupabase();
  const expiresAt = new Date(Date.now() + LOCK_TTL_MS).toISOString();
  const now = new Date().toISOString();

  const { data: conflicts } = await supabase
    .from('bookings')
    .select('id')
    .eq('room_id', body.roomId)
    .eq('status', 'confirmed')
    .lte('check_in', body.checkOut)
    .gte('check_out', body.checkIn)
    .limit(1);

  if (conflicts && conflicts.length > 0) {
    throw conflict('Room is already booked for the selected dates');
  }

  const { data: activeLocks } = await supabase
    .from('reservation_locks')
    .select('id, user_id')
    .eq('room_id', body.roomId)
    .eq('status', 'active')
    .gt('expires_at', now)
    .limit(1);

  if (activeLocks && activeLocks.length > 0 && activeLocks[0].user_id !== userId) {
    throw conflict('Room is locked by another user');
  }

  const { data, error } = await supabase
    .from('reservation_locks')
    .insert({
      business_id: body.propertyId,
      room_id: body.roomId,
      user_id: userId,
      check_in: body.checkIn,
      check_out: body.checkOut,
      guests: body.guests ?? 1,
      expires_at: expiresAt,
      status: 'active',
    })
    .select('id, expires_at, status')
    .single();

  if (error) throw badRequest(error.message);

  return {
    lockId: data.id,
    expiresAt: data.expires_at,
    status: data.status,
  };
}

export async function getLock(lockId: string, userId?: string): Promise<LockResponse> {
  const supabase = getSupabase();
  const { data, error } = await supabase
    .from('reservation_locks')
    .select('id, expires_at, status, user_id')
    .eq('id', lockId)
    .single();

  if (error || !data) throw notFound('Lock not found');
  if (userId && data.user_id !== userId) throw forbidden('Not your lock');

  return { lockId: data.id, expiresAt: data.expires_at, status: data.status };
}

export async function releaseLock(lockId: string, userId: string): Promise<void> {
  const supabase = getSupabase();
  const lock = await getLock(lockId, userId);
  if (lock.status !== 'active') return;

  const { error } = await supabase
    .from('reservation_locks')
    .update({ status: 'released' })
    .eq('id', lockId);

  if (error) throw badRequest(error.message);
}

export async function initiatePayment(
  userId: string,
  body: PaymentInitiateRequest,
): Promise<PaymentInitiateResponse> {
  const supabase = getSupabase();
  await getLock(body.lockId, userId);

  const instructions: Record<string, string> = {
    telebirr: 'Placeholder: Telebirr push notification would appear on your phone.',
    mpesa: 'Placeholder: M-Pesa STK push would be sent to your number.',
    ethiopay: 'Placeholder: EthioPay bank transfer instructions would display here.',
    card: 'Placeholder: You would be redirected to a secure card checkout page.',
  };

  const { data, error } = await supabase
    .from('payments')
    .insert({
      lock_id: body.lockId,
      user_id: userId,
      payment_method: body.paymentMethod,
      amount: body.amount,
      currency: body.currency ?? 'ETB',
      status: 'pending',
      mode: config.paymentMockEnabled ? 'mock' : 'live',
    })
    .select('id')
    .single();

  if (error) throw badRequest(error.message);

  return {
    paymentId: data.id,
    instructions: instructions[body.paymentMethod],
    mode: config.paymentMockEnabled ? 'mock' : 'live',
    redirectUrl: body.paymentMethod === 'card' ? undefined : undefined,
  };
}

export async function mockConfirmPayment(
  userId: string,
  paymentId: string,
  outcome: 'success' | 'failed',
): Promise<{ paymentId: string; status: 'completed' | 'failed' }> {
  if (!config.paymentMockEnabled) {
    throw forbidden('Mock payments are disabled');
  }

  const supabase = getSupabase();
  const { data: payment, error } = await supabase
    .from('payments')
    .select('*')
    .eq('id', paymentId)
    .eq('user_id', userId)
    .single();

  if (error || !payment) throw notFound('Payment not found');

  const status = outcome === 'success' ? 'completed' : 'failed';
  await supabase.from('payments').update({ status }).eq('id', paymentId);

  if (outcome === 'success') {
    await confirmBookingFromLock(userId, payment.lock_id, paymentId);
  }

  return { paymentId, status };
}

export async function confirmBooking(
  userId: string,
  lockId: string,
  paymentId: string,
): Promise<BookingResponse> {
  const supabase = getSupabase();
  const { data: payment } = await supabase
    .from('payments')
    .select('status')
    .eq('id', paymentId)
    .eq('user_id', userId)
    .single();

  if (!payment || payment.status !== 'completed') {
    throw badRequest('Payment is not completed');
  }

  return confirmBookingFromLock(userId, lockId, paymentId);
}

async function confirmBookingFromLock(
  userId: string,
  lockId: string,
  paymentId: string,
): Promise<BookingResponse> {
  const supabase = getSupabase();
  const { data: lock, error: lockError } = await supabase
    .from('reservation_locks')
    .select('*, rooms(*)')
    .eq('id', lockId)
    .eq('user_id', userId)
    .single();

  if (lockError || !lock) throw notFound('Lock not found');
  if (lock.status !== 'active') throw conflict('Lock is not active');
  if (new Date(lock.expires_at) < new Date()) throw conflict('Lock has expired');

  const { data: booking, error } = await supabase
    .from('bookings')
    .insert({
      business_id: lock.business_id,
      room_id: lock.room_id,
      user_id: userId,
      check_in: lock.check_in,
      check_out: lock.check_out,
      guests: lock.guests,
      status: 'confirmed',
      payment_id: paymentId,
    })
    .select('id, check_in, check_out, status')
    .single();

  if (error) throw badRequest(error.message);

  await supabase.from('reservation_locks').update({ status: 'used' }).eq('id', lockId);

  const room = lock.rooms;
  return {
    bookingId: booking.id,
    status: booking.status,
    checkIn: booking.check_in,
    checkOut: booking.check_out,
    room: {
      roomId: room.id,
      zoneId: room.zone_id,
      name: room.name,
      capacity: room.capacity,
      price: Number(room.price),
      status: 'booked',
      amenities: room.amenities ?? [],
    },
  };
}

export async function listBookings(
  userId: string,
  status?: 'upcoming' | 'past' | 'cancelled',
): Promise<BookingSummary[]> {
  const supabase = getSupabase();
  let query = supabase
    .from('bookings')
    .select('id, check_in, status, businesses(name), rooms(name)')
    .eq('user_id', userId)
    .order('check_in', { ascending: false });

  if (status === 'cancelled') query = query.eq('status', 'cancelled');
  if (status === 'upcoming') query = query.eq('status', 'confirmed').gte('check_in', new Date().toISOString());
  if (status === 'past') query = query.lt('check_out', new Date().toISOString());

  const { data, error } = await query;
  if (error) throw badRequest(error.message);

  return (data ?? []).map((row) => ({
    bookingId: row.id,
    propertyName: relName(row.businesses),
    roomName: relName(row.rooms),
    checkIn: row.check_in,
    status: row.status,
  }));
}

export async function getBookingDetail(userId: string, bookingId: string): Promise<BookingDetail> {
  const supabase = getSupabase();
  const { data, error } = await supabase
    .from('bookings')
    .select('id, check_in, check_out, status, businesses(name), rooms(name), payments(status)')
    .eq('id', bookingId)
    .eq('user_id', userId)
    .single();

  if (error || !data) throw notFound('Booking not found');

  return {
    bookingId: data.id,
    propertyName: relName(data.businesses),
    roomName: relName(data.rooms),
    checkIn: data.check_in,
    checkOut: data.check_out,
    status: data.status,
    paymentStatus: relField(data.payments, 'status') || 'unknown',
    refundStatus: data.status === 'cancelled' ? 'processed' : 'none',
  };
}

export async function cancelBooking(userId: string, bookingId: string): Promise<CancellationResponse> {
  const supabase = getSupabase();
  const { data: booking, error } = await supabase
    .from('bookings')
    .select('*, businesses(cancellation_policy), payments(amount, payment_method)')
    .eq('id', bookingId)
    .eq('user_id', userId)
    .single();

  if (error || !booking) throw notFound('Booking not found');
  if (booking.status === 'cancelled') throw conflict('Booking already cancelled');

  const policy = relField(booking.businesses, 'cancellation_policy') || 'flexible';
  const amount = Number(relField(booking.payments, 'amount') || 0);
  const hoursUntilCheckIn = (new Date(booking.check_in).getTime() - Date.now()) / (1000 * 60 * 60);

  let refundAmount = 0;
  if (policy === 'flexible' && hoursUntilCheckIn >= 24) refundAmount = Math.max(amount - 10, 0);
  else if (policy === 'moderate' && hoursUntilCheckIn >= 24) refundAmount = amount * 0.5;

  await supabase.from('bookings').update({ status: 'cancelled' }).eq('id', bookingId);

  return {
    bookingId,
    refundAmount,
    refundMethod: 'wallet_placeholder',
  };
}

export async function expireStaleLocks(): Promise<number> {
  const supabase = getSupabase();
  const now = new Date().toISOString();
  const { data, error } = await supabase
    .from('reservation_locks')
    .update({ status: 'expired' })
    .eq('status', 'active')
    .lt('expires_at', now)
    .select('id');

  if (error) {
    console.error('[lock-expiry]', error.message);
    return 0;
  }

  return data?.length ?? 0;
}

export async function paymentCallback(_gateway: string, _body: unknown): Promise<void> {
  // Placeholder until real gateway webhooks are integrated
}
