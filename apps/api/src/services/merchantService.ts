import type {
  FloorPlanUpsertRequest,
  MeResponse,
  MerchantBookingRow,
  MerchantDashboard,
  MerchantPropertyDetail,
  MerchantPropertyInput,
  MerchantPropertySummary,
  ReviewEvent,
  RoomStatus,
} from '@ethiopia-booking/api-types';
import { HttpError, badRequest, conflict, forbidden, notFound } from '../lib/errors.js';
import { attachLayout, layoutForWrite, mapFloorPlan, readExtras, readLayout, readMeters, readScene } from '../lib/floorPlan.js';
import { getSupabase } from '../lib/supabase.js';
import { getVerificationForUser } from './reviewService.js';
import { relField, relName } from '../lib/params.js';

type ProfileRow = {
  id: string;
  email: string;
  full_name: string;
  role: string;
  phone?: string | null;
  // Present once the user-management migration has run.
  email_verified_at?: string | null;
  preferred_language?: string | null;
  business_type?: string | null;
  signup_subcity?: string | null;
  suspended_at?: string | null;
};

export async function getProfile(userId: string): Promise<ProfileRow> {
  const supabase = getSupabase();
  const { data, error } = await supabase.from('profiles').select('*').eq('id', userId).single();
  if (error || !data) throw notFound('Profile not found');
  if ((data as ProfileRow).suspended_at) {
    throw new HttpError(403, 'This account is suspended', { code: 'ACCOUNT_SUSPENDED' });
  }
  return data as ProfileRow;
}

export async function requireRole(userId: string, roles: string[]): Promise<ProfileRow> {
  const profile = await getProfile(userId);
  if (!roles.includes(profile.role)) throw forbidden('Insufficient permissions');
  return profile;
}

export async function getMe(userId: string): Promise<MeResponse> {
  const profile = await getProfile(userId);
  const verification = await getVerificationForUser(userId);
  return {
    id: profile.id,
    email: profile.email,
    fullName: profile.full_name,
    role: profile.role as MeResponse['role'],
    phone: profile.phone ?? undefined,
    preferredLanguage: profile.preferred_language === 'am' ? 'am' : 'en',
    // Rows from before the migration have no column at all: they count as verified.
    emailVerified: profile.email_verified_at !== null,
    businessType: (profile.business_type ?? undefined) as MeResponse['businessType'],
    subcity: profile.signup_subcity ?? undefined,
    merchantVerification: verification.status === 'none' ? undefined : verification,
  };
}

type ListingStatus = NonNullable<MerchantPropertySummary['listingStatus']>;

export function listingStatus(row: {
  is_approved: boolean;
  submitted_for_review: boolean;
  review_note?: string | null;
}): ListingStatus {
  if (row.is_approved) return 'live';
  if (row.submitted_for_review) return 'pending';
  // Sent back by an admin: the merchant fixes it and submits again.
  if (row.review_note) return 'changes_requested';
  return 'draft';
}

function mapPropertyTypeToCategory(propertyType?: string): 'stay' | 'dine' {
  return propertyType === 'restaurant' ? 'dine' : 'stay';
}

async function assertApprovedMerchant(userId: string): Promise<void> {
  const v = await getVerificationForUser(userId);
  if (v.status !== 'approved') throw forbidden('Merchant verification must be approved');
}

async function assertOwnsProperty(userId: string, propertyId: string) {
  const supabase = getSupabase();
  const { data } = await supabase.from('businesses').select('owner_id').eq('id', propertyId).single();
  if (!data || data.owner_id !== userId) throw forbidden('Not your property');
  return data;
}

export async function listMerchantProperties(
  userId: string,
  filter?: 'all' | ListingStatus,
): Promise<MerchantPropertySummary[]> {
  await requireRole(userId, ['merchant', 'admin']);
  const supabase = getSupabase();
  const { data, error } = await supabase.from('businesses').select('*').eq('owner_id', userId).order('created_at', {
    ascending: false,
  });
  if (error) throw badRequest(error.message);

  const summaries: MerchantPropertySummary[] = [];
  const ids = (data ?? []).map((row) => row.id);
  const roomCounts = new Map<string, number>();
  if (ids.length) {
    const { data: rooms } = await supabase.from('rooms').select('business_id').in('business_id', ids);
    for (const room of rooms ?? []) roomCounts.set(room.business_id, (roomCounts.get(room.business_id) ?? 0) + 1);
  }

  for (const row of data ?? []) {
    const status = listingStatus(row);
    if (filter && filter !== 'all' && status !== filter) continue;
    const count = roomCounts.get(row.id);

    summaries.push({
      id: row.id,
      name: row.name,
      category: row.category,
      subcity: row.subcity,
      priceFrom: row.price_from ? Number(row.price_from) : undefined,
      listingStatus: status,
      roomCount: count ?? 0,
      submittedForReview: row.submitted_for_review,
      isApproved: row.is_approved,
      submittedAt: row.submitted_at ?? undefined,
      reviewNote: row.review_note ?? undefined,
    });
  }

  return summaries;
}

export async function createMerchantProperty(
  userId: string,
  body: MerchantPropertyInput,
): Promise<MerchantPropertyDetail> {
  await requireRole(userId, ['merchant', 'admin']);
  await assertApprovedMerchant(userId);

  const supabase = getSupabase();
  const category = body.category ?? mapPropertyTypeToCategory(body.propertyType);

  const { data, error } = await supabase
    .from('businesses')
    .insert({
      owner_id: userId,
      name: body.name,
      description: body.description ?? '',
      category,
      subcity: body.subcity,
      specific_area: body.specificArea ?? null,
      price_from: body.priceFrom ?? null,
      cancellation_policy: body.cancellationPolicy ?? 'flexible',
      thumbnail_url: body.thumbnailUrl ?? null,
      images: body.images ?? [],
      is_approved: false,
      submitted_for_review: false,
    })
    .select('*')
    .single();

  if (error) throw badRequest(error.message);
  return mapMerchantPropertyDetail(data, [], [], []);
}

export async function getMerchantProperty(userId: string, propertyId: string): Promise<MerchantPropertyDetail> {
  await assertOwnsProperty(userId, propertyId);
  return loadMerchantPropertyDetail(propertyId);
}

export async function updateMerchantProperty(
  userId: string,
  propertyId: string,
  body: MerchantPropertyInput,
): Promise<MerchantPropertyDetail> {
  await assertOwnsProperty(userId, propertyId);
  const supabase = getSupabase();
  const { data: existing } = await supabase.from('businesses').select('is_approved').eq('id', propertyId).single();
  if (existing?.is_approved) throw conflict('Cannot edit a live property in this version');

  const category = body.category ?? (body.propertyType ? mapPropertyTypeToCategory(body.propertyType) : undefined);

  const { error } = await supabase
    .from('businesses')
    .update({
      name: body.name,
      description: body.description,
      category,
      subcity: body.subcity,
      specific_area: body.specificArea,
      price_from: body.priceFrom,
      cancellation_policy: body.cancellationPolicy,
      thumbnail_url: body.thumbnailUrl,
      images: body.images,
    })
    .eq('id', propertyId);

  if (error) throw badRequest(error.message);
  return loadMerchantPropertyDetail(propertyId);
}

/** Listing review trail, oldest first (empty for listings created before it existed). */
export function readListingHistory(value: unknown): ReviewEvent[] {
  return Array.isArray(value) ? (value.filter((e) => e && typeof e === 'object' && typeof e.at === 'string') as ReviewEvent[]) : [];
}

/**
 * Updates a listing and appends an event to its review trail. Databases that have not run the
 * floor-builder migration yet get the update without the trail.
 */
export async function updateWithHistory(
  propertyId: string,
  update: Record<string, unknown>,
  history: unknown,
  event: ReviewEvent,
): Promise<void> {
  const supabase = getSupabase();
  const { error } = await supabase
    .from('businesses')
    .update({ ...update, review_history: [...readListingHistory(history), event].slice(-50) })
    .eq('id', propertyId);
  if (!error) return;
  if (!/review_history/.test(error.message)) throw badRequest(error.message);
  const retry = await supabase.from('businesses').update(update).eq('id', propertyId);
  if (retry.error) throw badRequest(retry.error.message);
}

export async function submitPropertyForReview(userId: string, propertyId: string): Promise<MerchantPropertyDetail> {
  await assertOwnsProperty(userId, propertyId);
  const supabase = getSupabase();

  const { data: current } = await supabase.from('businesses').select('*').eq('id', propertyId).single();
  if (current?.submitted_for_review) throw conflict('This listing is already waiting for review');
  const { data: owner } = await supabase.from('profiles').select('full_name, email').eq('id', userId).maybeSingle();
  const by = owner?.full_name || owner?.email || undefined;
  const now = new Date().toISOString();

  // A live listing sends its draft floor map for review and stays bookable meanwhile.
  if (current?.is_approved) {
    const { data: livePlan } = await supabase.from('floor_plans').select('*').eq('business_id', propertyId).maybeSingle();
    if (!livePlan?.draft) throw conflict('This listing is already live. Edit the floor map to create a new version first.');
    const version = (livePlan.draft as { version?: number }).version ?? (Number(livePlan.version) || 1) + 1;
    await updateWithHistory(
      propertyId,
      { submitted_for_review: true, submitted_at: now, review_note: null },
      current.review_history,
      { at: now, action: 'submitted', by, version },
    );
    return loadMerchantPropertyDetail(propertyId);
  }

  const { data: rooms } = await supabase.from('rooms').select('id').eq('business_id', propertyId);
  if (!rooms?.length) throw badRequest('Add at least one bookable spot before submitting');

  const { data: plan } = await supabase.from('floor_plans').select('*').eq('business_id', propertyId).maybeSingle();
  if (!plan) throw badRequest('Upload a floor plan before submitting');

  const history = readListingHistory(current?.review_history);
  await updateWithHistory(
    propertyId,
    { submitted_for_review: true, is_approved: false, submitted_at: now, review_note: null },
    history,
    { at: now, action: history.some((e) => e.action === 'submitted') ? 'resubmitted' : 'submitted', by, version: Number(plan.version) || 1 },
  );
  return loadMerchantPropertyDetail(propertyId);
}

export async function upsertFloorPlan(
  userId: string,
  propertyId: string,
  body: FloorPlanUpsertRequest,
): Promise<MerchantPropertyDetail> {
  await assertOwnsProperty(userId, propertyId);
  const supabase = getSupabase();
  const { data: business } = await supabase
    .from('businesses')
    .select('is_approved, submitted_for_review')
    .eq('id', propertyId)
    .single();

  if (business?.is_approved) {
    // Live: keep serving guests from the published map and store this as the next version.
    if (business.submitted_for_review) throw conflict('This version is waiting for review. Wait for the decision before editing again.');
    const { data: plan } = await supabase.from('floor_plans').select('*').eq('business_id', propertyId).maybeSingle();
    if (!plan) return applyFloorPlan(propertyId, body);
    if (!('draft' in plan)) throw badRequest(`Live floor maps are edited as drafts. ${BUILDER_MIGRATION}`);
    buildRoomRows(propertyId, body, body.scene ?? readScene(plan.scene)); // validate now, not at approval
    const draft = { ...cleanUpsert(body), version: (readMeters(plan.version) ?? 1) + 1, savedAt: new Date().toISOString() };
    const { error } = await supabase.from('floor_plans').update({ draft }).eq('id', plan.id);
    if (error) throw badRequest(error.message);
    // Editing after a send-back clears the old reviewer note from the banner.
    await supabase.from('businesses').update({ review_note: null }).eq('id', propertyId);
    return loadMerchantPropertyDetail(propertyId);
  }

  return applyFloorPlan(propertyId, body);
}

const BUILDER_MIGRATION = 'Apply supabase/migrations/20261207000000_floor_builder.sql';

/** The parts of an upsert worth keeping in a draft (drops anything the schema does not know). */
function cleanUpsert(body: FloorPlanUpsertRequest): FloorPlanUpsertRequest {
  const extras = readExtras(body);
  return {
    planName: body.planName,
    scene: body.scene,
    width: body.width,
    depth: body.depth,
    svgContent: body.svgContent,
    floors: extras.floors,
    areas: extras.areas,
    features: extras.features,
    rooms: body.rooms.map((room) => ({
      zoneId: room.zoneId,
      name: room.name,
      capacity: room.capacity,
      price: room.price,
      amenities: room.amenities ?? [],
      isActive: room.isActive ?? true,
      layout: room.layout,
    })),
  };
}

function buildRoomRows(propertyId: string, body: FloorPlanUpsertRequest, scene: 'svg' | 'isometric'): RoomRow[] {
  return body.rooms.map((room) => {
    const layout = scene === 'isometric' ? layoutForWrite(room.layout, room.name) : readLayout(room.layout);
    return {
      business_id: propertyId,
      zone_id: room.zoneId,
      name: room.name,
      capacity: layout?.seats ?? room.capacity ?? 2,
      price: room.price,
      amenities: room.amenities ?? [],
      is_active: room.isActive ?? true,
      layout: layout ?? null,
    };
  });
}

/**
 * Writes a floor map straight to the live tables: the plan row, its builder data, and the rooms.
 * Used for listings that are not live yet, and by an administrator approving a draft version.
 */
export async function applyFloorPlan(
  propertyId: string,
  body: FloorPlanUpsertRequest,
  publish?: { version: number },
): Promise<MerchantPropertyDetail> {
  const supabase = getSupabase();
  const { data: existingPlan } = await supabase.from('floor_plans').select('*').eq('business_id', propertyId).maybeSingle();

  const scene = body.scene ?? readScene(existingPlan?.scene);
  const width = body.width ?? readMeters(existingPlan?.width_m) ?? null;
  const depth = body.depth ?? readMeters(existingPlan?.depth_m) ?? null;
  const rooms = buildRoomRows(propertyId, body, scene);
  const extras = readExtras(body);

  const planRow: Record<string, unknown> = {
    svg_content: body.svgContent,
    name: body.planName ?? existingPlan?.name ?? 'Main Floor',
    scene,
    width_m: width,
    depth_m: depth,
  };
  // Builder columns exist once the floor-builder migration ran; older databases still save the basics.
  const hasBuilderColumns = !existingPlan || 'extras' in existingPlan;
  const withBuilder = { ...planRow, extras, ...(publish ? { draft: null, version: publish.version } : {}) };

  const write = async (row: Record<string, unknown>) =>
    existingPlan
      ? supabase.from('floor_plans').update(row).eq('id', existingPlan.id)
      : supabase.from('floor_plans').insert({ business_id: propertyId, ...row });

  let { error } = await write(hasBuilderColumns ? withBuilder : planRow);
  if (error && /extras|draft|version/.test(error.message)) ({ error } = await write(planRow));
  if (error) throw badRequest(error.message);

  await syncRooms(propertyId, rooms);

  return loadMerchantPropertyDetail(propertyId);
}

/** Throw away the draft version of a live floor map. */
export async function discardFloorPlanDraft(userId: string, propertyId: string): Promise<MerchantPropertyDetail> {
  await assertOwnsProperty(userId, propertyId);
  const supabase = getSupabase();
  const { data: business } = await supabase.from('businesses').select('submitted_for_review').eq('id', propertyId).single();
  if (business?.submitted_for_review) throw conflict('This version is waiting for review');
  const { error } = await supabase.from('floor_plans').update({ draft: null }).eq('business_id', propertyId);
  if (error) throw badRequest(error.message);
  await supabase.from('businesses').update({ review_note: null }).eq('id', propertyId);
  return loadMerchantPropertyDetail(propertyId);
}

type RoomRow = {
  business_id: string;
  zone_id: string;
  name: string;
  capacity: number;
  price: number;
  amenities: string[];
  is_active: boolean;
  layout: unknown;
};

/**
 * Brings the property's rooms in line with `rooms`, matching by zone_id. A matched room is updated
 * in place, so it keeps its id and every booking and lock that points at it. Deleting a room
 * cascades to its bookings, so a room that still has an active lock or an upcoming confirmed
 * booking is never removed: the save is refused instead.
 */
async function syncRooms(propertyId: string, rooms: RoomRow[]): Promise<void> {
  const supabase = getSupabase();

  const seen = new Set<string>();
  for (const room of rooms) {
    if (!room.zone_id) throw badRequest(`${room.name || 'A room'} has no zoneId`);
    if (seen.has(room.zone_id)) throw badRequest(`Two rooms share zoneId ${room.zone_id}`);
    seen.add(room.zone_id);
  }

  const { data: existing, error: readError } = await supabase
    .from('rooms')
    .select('id, zone_id, name')
    .eq('business_id', propertyId);
  if (readError) throw badRequest(readError.message);

  const existingByZone = new Map((existing ?? []).map((row) => [row.zone_id as string, row]));
  const removed = (existing ?? []).filter((row) => !seen.has(row.zone_id));

  if (removed.length > 0) {
    const removedIds = removed.map((row) => row.id as string);
    const now = new Date().toISOString();
    const [{ data: locks, error: lockError }, { data: bookings, error: bookingError }] = await Promise.all([
      supabase
        .from('reservation_locks')
        .select('room_id')
        .in('room_id', removedIds)
        .eq('status', 'active')
        .gt('expires_at', now),
      supabase
        .from('bookings')
        .select('room_id')
        .in('room_id', removedIds)
        .eq('status', 'confirmed')
        .gt('check_out', now),
    ]);
    if (lockError) throw badRequest(lockError.message);
    if (bookingError) throw badRequest(bookingError.message);

    const busy = new Set([...(locks ?? []), ...(bookings ?? [])].map((row) => row.room_id as string));
    const blocked = removed.filter((row) => busy.has(row.id));
    if (blocked.length > 0) {
      const names = blocked.map((row) => row.name).join(', ');
      throw conflict(`Cannot remove ${names}: it has upcoming bookings. Mark it offline instead.`);
    }

    const { error } = await supabase.from('rooms').delete().in('id', removedIds);
    if (error) throw badRequest(error.message);
  }

  const updates = rooms.filter((room) => existingByZone.has(room.zone_id));
  const inserts = rooms.filter((room) => !existingByZone.has(room.zone_id));

  const results = await Promise.all(
    updates.map((room) => {
      const { business_id: _business, zone_id: _zone, ...fields } = room;
      return supabase.from('rooms').update(fields).eq('id', existingByZone.get(room.zone_id)!.id);
    }),
  );
  const failed = results.find((result) => result.error);
  if (failed?.error) throw badRequest(failed.error.message);

  if (inserts.length > 0) {
    const { error } = await supabase.from('rooms').insert(inserts);
    if (error) throw badRequest(error.message);
  }
}

export async function loadMerchantPropertyDetail(propertyId: string): Promise<MerchantPropertyDetail> {
  const supabase = getSupabase();
  const { data: business, error } = await supabase.from('businesses').select('*').eq('id', propertyId).single();
  if (error || !business) throw notFound('Property not found');

  const [{ data: floorPlans }, { data: rooms }] = await Promise.all([
    supabase.from('floor_plans').select('*').eq('business_id', propertyId),
    supabase.from('rooms').select('*').eq('business_id', propertyId),
  ]);

  const roomStatuses: RoomStatus[] = (rooms ?? []).map((r) => ({
    roomId: r.id,
    zoneId: r.zone_id,
    name: r.name,
    capacity: r.capacity,
    price: Number(r.price),
    amenities: r.amenities ?? [],
    status: r.is_active ? 'available' : 'offline',
    ...attachLayout(r.layout),
  }));

  const plans = (floorPlans ?? []).map((p) => mapFloorPlan(p, roomStatuses));
  const detail = mapMerchantPropertyDetail(business, plans, roomStatuses, business.images ?? []);
  detail.history = readListingHistory(business.review_history);
  if (business.reviewed_at) detail.reviewedAt = business.reviewed_at;
  if (business.owner_id) {
    const { data: owner } = await supabase.from('profiles').select('full_name, email').eq('id', business.owner_id).maybeSingle();
    detail.ownerName = owner?.full_name ?? undefined;
    detail.ownerEmail = owner?.email ?? undefined;
  }

  const draft = floorPlans?.[0]?.draft as MerchantPropertyDetail['draft'] | null | undefined;
  if (draft && business.is_approved) {
    detail.draft = { ...draft, ...readExtras(draft) };
    detail.draftStatus = business.submitted_for_review ? 'pending' : business.review_note ? 'changes_requested' : 'editing';
  } else {
    detail.draftStatus = 'none';
  }
  return detail;
}

function mapMerchantPropertyDetail(
  business: {
    id: string;
    name: string;
    category: string;
    subcity: string;
    price_from: number | null;
    is_approved: boolean;
    submitted_for_review: boolean;
    description?: string | null;
    submitted_at?: string | null;
    review_note?: string | null;
    cancellation_policy?: string | null;
  },
  floorPlans: MerchantPropertyDetail['floorPlans'],
  rooms: RoomStatus[],
  images: string[],
): MerchantPropertyDetail {
  return {
    id: business.id,
    name: business.name,
    category: business.category,
    subcity: business.subcity,
    priceFrom: business.price_from ? Number(business.price_from) : undefined,
    listingStatus: listingStatus(business),
    roomCount: rooms.length,
    submittedForReview: business.submitted_for_review,
    isApproved: business.is_approved,
    submittedAt: business.submitted_at ?? undefined,
    reviewNote: business.review_note ?? undefined,
    description: business.description ?? '',
    cancellationPolicy: (business.cancellation_policy ?? 'flexible') as MerchantPropertyDetail['cancellationPolicy'],
    images,
    floorPlans,
    rooms,
  };
}

export async function getMerchantDashboard(userId: string): Promise<MerchantDashboard> {
  await requireRole(userId, ['merchant', 'admin']);
  await assertApprovedMerchant(userId);
  const supabase = getSupabase();

  const { data: businesses } = await supabase.from('businesses').select('id').eq('owner_id', userId);
  const businessIds = (businesses ?? []).map((b) => b.id);
  if (businessIds.length === 0) {
    return {
      totalBookings: 0,
      revenueMtd: 0,
      occupancyRate: 0,
      pendingActions: 0,
      revenueLastMonth: 0,
      todayArrivals: [],
      floorNow: { free: 0, held: 0, booked: 0, offline: 0 },
      weeklyRevenue: [],
    };
  }

  const monthStart = new Date();
  monthStart.setDate(1);
  monthStart.setHours(0, 0, 0, 0);

  const { data: bookings } = await supabase
    .from('bookings')
    .select('id, room_id, status, check_in, check_out, payments(amount)')
    .in('business_id', businessIds);

  const all = bookings ?? [];
  const confirmed = all.filter((b) => b.status === 'confirmed');
  const mtd = confirmed.filter((b) => new Date(b.check_in) >= monthStart);
  const revenueMtd = mtd.reduce((sum, b) => sum + Number(relField(b.payments, 'amount') || 0), 0);

  const { data: pendingProps } = await supabase
    .from('businesses')
    .select('id')
    .eq('owner_id', userId)
    .eq('submitted_for_review', true);

  // Occupancy this month so far: booked room-nights ÷ (active rooms × days elapsed).
  const { count: activeRooms } = await supabase
    .from('rooms')
    .select('id', { count: 'exact', head: true })
    .in('business_id', businessIds)
    .eq('is_active', true);
  const now = Date.now();
  const daysElapsed = Math.max(1, Math.ceil((now - monthStart.getTime()) / 86_400_000));
  const bookedNights = confirmed.reduce((sum, b) => {
    const start = Math.max(new Date(b.check_in).getTime(), monthStart.getTime());
    const end = Math.min(new Date(b.check_out).getTime(), now);
    return sum + Math.max(0, Math.ceil((end - start) / 86_400_000));
  }, 0);
  const capacity = (activeRooms ?? 0) * daysElapsed;

  // Same days of last month, so the comparison is fair mid-month.
  const lastMonthStart = new Date(monthStart);
  lastMonthStart.setMonth(lastMonthStart.getMonth() - 1);
  const lastMonthSameDay = new Date(lastMonthStart.getTime() + (now - monthStart.getTime()));
  const revenueLastMonth = confirmed
    .filter((b) => {
      const t = new Date(b.check_in).getTime();
      return t >= lastMonthStart.getTime() && t < lastMonthSameDay.getTime();
    })
    .reduce((sum, b) => sum + Number(relField(b.payments, 'amount') || 0), 0);

  // Six weeks of confirmed revenue by check-in week (weeks start on Monday).
  const weekStart = new Date();
  weekStart.setHours(0, 0, 0, 0);
  weekStart.setDate(weekStart.getDate() - ((weekStart.getDay() + 6) % 7));
  const weeklyRevenue = Array.from({ length: 6 }, (_, i) => {
    const start = new Date(weekStart);
    start.setDate(start.getDate() - (5 - i) * 7);
    const end = new Date(start);
    end.setDate(end.getDate() + 7);
    const amount = confirmed
      .filter((b) => {
        const t = new Date(b.check_in).getTime();
        return t >= start.getTime() && t < end.getTime();
      })
      .reduce((sum, b) => sum + Number(relField(b.payments, 'amount') || 0), 0);
    const ymd = `${start.getFullYear()}-${String(start.getMonth() + 1).padStart(2, '0')}-${String(start.getDate()).padStart(2, '0')}`;
    return { weekStart: ymd, amount };
  });

  // Every spot right now: booked if a confirmed stay covers this moment, held if someone is paying.
  const nowIso = new Date(now).toISOString();
  const [{ data: allRooms }, { data: liveLocks }] = await Promise.all([
    supabase.from('rooms').select('id, is_active').in('business_id', businessIds),
    supabase
      .from('reservation_locks')
      .select('room_id')
      .in('business_id', businessIds)
      .eq('status', 'active')
      .gt('expires_at', nowIso),
  ]);
  const bookedNow = new Set(
    confirmed
      .filter((b) => new Date(b.check_in).getTime() <= now && new Date(b.check_out).getTime() > now)
      .map((b) => (b as { room_id?: string }).room_id),
  );
  const heldNow = new Set((liveLocks ?? []).map((l) => l.room_id));
  const floorNow = { free: 0, held: 0, booked: 0, offline: 0 };
  for (const room of allRooms ?? []) {
    if (!room.is_active) floorNow.offline += 1;
    else if (bookedNow.has(room.id)) floorNow.booked += 1;
    else if (heldNow.has(room.id)) floorNow.held += 1;
    else floorNow.free += 1;
  }

  const todayArrivals = await listMerchantBookings(userId, 'today');

  return {
    totalBookings: confirmed.length,
    revenueMtd,
    occupancyRate: capacity ? Math.min(100, Math.round((bookedNights / capacity) * 100)) : 0,
    pendingActions: pendingProps?.length ?? 0,
    revenueLastMonth,
    todayArrivals: todayArrivals.filter((b) => b.status === 'confirmed'),
    floorNow,
    weeklyRevenue,
  };
}

export async function listMerchantBookings(
  userId: string,
  status?: 'upcoming' | 'today' | 'past' | 'cancelled',
  q?: string,
): Promise<MerchantBookingRow[]> {
  await requireRole(userId, ['merchant', 'admin']);
  await assertApprovedMerchant(userId);
  const supabase = getSupabase();

  const { data: businesses } = await supabase.from('businesses').select('id, name').eq('owner_id', userId);
  const businessIds = (businesses ?? []).map((b) => b.id);
  if (businessIds.length === 0) return [];

  let query = supabase
    .from('bookings')
    .select(
      'id, check_in, check_out, status, business_id, businesses(name), rooms(name), profiles(full_name), payments(amount, payment_method)',
    )
    .in('business_id', businessIds)
    .order('check_in', { ascending: false });

  const now = new Date();
  const todayStart = new Date(now);
  todayStart.setHours(0, 0, 0, 0);
  const todayEnd = new Date(now);
  todayEnd.setHours(23, 59, 59, 999);

  if (status === 'cancelled') query = query.eq('status', 'cancelled');
  if (status === 'upcoming') query = query.eq('status', 'confirmed').gte('check_in', now.toISOString());
  if (status === 'past') query = query.lt('check_out', now.toISOString());
  if (status === 'today') {
    query = query.gte('check_in', todayStart.toISOString()).lte('check_in', todayEnd.toISOString());
  }

  const { data, error } = await query;
  if (error) throw badRequest(error.message);

  let rows = (data ?? []).map((row) => ({
    bookingId: row.id,
    refNumber: `BK-${row.id.slice(0, 8).toUpperCase()}`,
    guestName: relName(row.profiles) || 'Guest',
    propertyId: row.business_id,
    propertyName: relName(row.businesses),
    roomName: relName(row.rooms),
    checkIn: row.check_in,
    checkOut: row.check_out,
    status: row.status,
    amount: Number(relField(row.payments, 'amount') || 0),
    paymentMethod: relField(row.payments, 'payment_method') || 'mock',
  }));

  if (q) {
    const lower = q.toLowerCase();
    rows = rows.filter(
      (r) =>
        r.guestName.toLowerCase().includes(lower) ||
        r.propertyName.toLowerCase().includes(lower) ||
        r.refNumber.toLowerCase().includes(lower),
    );
  }

  return rows;
}
