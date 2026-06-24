import type {
  AdminVerificationRow,
  FloorPlanUpsertRequest,
  MeResponse,
  MerchantApplyRequest,
  MerchantBookingRow,
  MerchantDashboard,
  MerchantPropertyDetail,
  MerchantPropertyInput,
  MerchantPropertySummary,
  MerchantVerificationResponse,
  RoomStatus,
} from '@ethiopia-booking/api-types';
import { badRequest, conflict, forbidden, notFound } from '../lib/errors.js';
import { getSupabase } from '../lib/supabase.js';
import { relField, relName } from '../lib/params.js';

type ProfileRow = {
  id: string;
  email: string;
  full_name: string;
  role: string;
};

export async function getProfile(userId: string): Promise<ProfileRow> {
  const supabase = getSupabase();
  const { data, error } = await supabase.from('profiles').select('*').eq('id', userId).single();
  if (error || !data) throw notFound('Profile not found');
  return data as ProfileRow;
}

export async function requireRole(userId: string, roles: string[]): Promise<ProfileRow> {
  const profile = await getProfile(userId);
  if (!roles.includes(profile.role)) throw forbidden('Insufficient permissions');
  return profile;
}

function formatRefId(id: string): string {
  return `MER-${new Date().getFullYear()}-${id.replace(/-/g, '').slice(0, 4).toUpperCase()}`;
}

export async function getMe(userId: string): Promise<MeResponse> {
  const profile = await getProfile(userId);
  const verification = await getVerificationForUser(userId);
  return {
    id: profile.id,
    email: profile.email,
    fullName: profile.full_name,
    role: profile.role as MeResponse['role'],
    merchantVerification: verification.status === 'none' ? undefined : verification,
  };
}

export async function getVerificationForUser(userId: string): Promise<MerchantVerificationResponse> {
  const supabase = getSupabase();
  const { data } = await supabase
    .from('merchant_verifications')
    .select('*')
    .eq('user_id', userId)
    .maybeSingle();

  if (!data) {
    return { status: 'none' };
  }

  const app = (data.application ?? {}) as Record<string, string>;
  return {
    verificationId: data.id,
    refId: formatRefId(data.id),
    status: data.status as MerchantVerificationResponse['status'],
    legalName: app.legalName,
    tradeName: app.tradeName,
    submittedAt: data.created_at,
  };
}

export async function applyMerchant(userId: string, body: MerchantApplyRequest): Promise<MerchantVerificationResponse> {
  const supabase = getSupabase();
  const existing = await getVerificationForUser(userId);
  if (existing.status === 'pending') throw conflict('Application already pending');
  if (existing.status === 'approved') throw conflict('Already an approved merchant');

  const application = {
    legalName: body.legalName,
    tradeName: body.tradeName ?? body.legalName,
    category: body.category,
    roomCount: body.roomCount,
    subcity: body.subcity,
    phone: body.phone,
    documents: body.documents ?? [],
  };

  const { data, error } = await supabase
    .from('merchant_verifications')
    .upsert(
      {
        user_id: userId,
        application,
        documents: body.documents ?? [],
        status: 'pending',
      },
      { onConflict: 'user_id' },
    )
    .select('*')
    .single();

  if (error) throw badRequest(error.message);

  await supabase.from('profiles').update({ role: 'merchant', phone: body.phone }).eq('id', userId);

  return {
    verificationId: data.id,
    refId: formatRefId(data.id),
    status: 'pending',
    legalName: body.legalName,
    tradeName: body.tradeName,
    submittedAt: data.created_at,
  };
}

function listingStatus(row: { is_approved: boolean; submitted_for_review: boolean }): 'draft' | 'pending' | 'live' {
  if (row.is_approved) return 'live';
  if (row.submitted_for_review) return 'pending';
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
  filter?: 'all' | 'live' | 'draft' | 'pending',
): Promise<MerchantPropertySummary[]> {
  await requireRole(userId, ['merchant', 'admin']);
  const supabase = getSupabase();
  const { data, error } = await supabase.from('businesses').select('*').eq('owner_id', userId).order('created_at', {
    ascending: false,
  });
  if (error) throw badRequest(error.message);

  const summaries: MerchantPropertySummary[] = [];

  for (const row of data ?? []) {
    const status = listingStatus(row);
    if (filter === 'live' && status !== 'live') continue;
    if (filter === 'draft' && status !== 'draft') continue;
    if (filter === 'pending' && status !== 'pending') continue;

    const { count } = await supabase
      .from('rooms')
      .select('id', { count: 'exact', head: true })
      .eq('business_id', row.id);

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

export async function submitPropertyForReview(userId: string, propertyId: string): Promise<MerchantPropertyDetail> {
  await assertOwnsProperty(userId, propertyId);
  const supabase = getSupabase();

  const { data: rooms } = await supabase.from('rooms').select('id').eq('business_id', propertyId);
  if (!rooms?.length) throw badRequest('Add at least one room before submitting');

  const { data: plan } = await supabase.from('floor_plans').select('id').eq('business_id', propertyId).maybeSingle();
  if (!plan) throw badRequest('Upload a floor plan before submitting');

  const { error } = await supabase
    .from('businesses')
    .update({ submitted_for_review: true, is_approved: false })
    .eq('id', propertyId);

  if (error) throw badRequest(error.message);
  return loadMerchantPropertyDetail(propertyId);
}

export async function upsertFloorPlan(
  userId: string,
  propertyId: string,
  body: FloorPlanUpsertRequest,
): Promise<MerchantPropertyDetail> {
  await assertOwnsProperty(userId, propertyId);
  const supabase = getSupabase();

  const { data: existingPlan } = await supabase
    .from('floor_plans')
    .select('id')
    .eq('business_id', propertyId)
    .maybeSingle();

  if (existingPlan) {
    await supabase
      .from('floor_plans')
      .update({ svg_content: body.svgContent, name: body.planName ?? 'Main Floor' })
      .eq('id', existingPlan.id);
  } else {
    await supabase.from('floor_plans').insert({
      business_id: propertyId,
      name: body.planName ?? 'Main Floor',
      svg_content: body.svgContent,
    });
  }

  await supabase.from('rooms').delete().eq('business_id', propertyId);

  if (body.rooms.length > 0) {
    const { error } = await supabase.from('rooms').insert(
      body.rooms.map((r) => ({
        business_id: propertyId,
        zone_id: r.zoneId,
        name: r.name,
        capacity: r.capacity ?? 2,
        price: r.price,
        amenities: r.amenities ?? [],
        is_active: r.isActive ?? true,
      })),
    );
    if (error) throw badRequest(error.message);
  }

  return loadMerchantPropertyDetail(propertyId);
}

async function loadMerchantPropertyDetail(propertyId: string): Promise<MerchantPropertyDetail> {
  const supabase = getSupabase();
  const { data: business, error } = await supabase.from('businesses').select('*').eq('id', propertyId).single();
  if (error || !business) throw notFound('Property not found');

  const [{ data: floorPlans }, { data: rooms }] = await Promise.all([
    supabase.from('floor_plans').select('id, svg_content, name').eq('business_id', propertyId),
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
  }));

  const plans = (floorPlans ?? []).map((p) => ({
    planId: p.id,
    svgContent: p.svg_content,
    rooms: roomStatuses,
  }));

  return mapMerchantPropertyDetail(business, plans, roomStatuses, business.images ?? []);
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
    description: business.description ?? '',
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
    return { totalBookings: 0, revenueMtd: 0, occupancyRate: 0, pendingActions: 0 };
  }

  const monthStart = new Date();
  monthStart.setDate(1);
  monthStart.setHours(0, 0, 0, 0);

  const { data: bookings } = await supabase
    .from('bookings')
    .select('id, status, check_in, check_out, payments(amount)')
    .in('business_id', businessIds);

  const all = bookings ?? [];
  const confirmed = all.filter((b) => b.status === 'confirmed');
  const mtd = confirmed.filter((b) => new Date(b.check_in) >= monthStart);
  const revenueMtd = mtd.reduce((sum, b) => sum + Number(relField(b.payments, 'amount') || 0), 0);

  const { data: pendingProps } = await supabase
    .from('businesses')
    .select('id')
    .eq('owner_id', userId)
    .eq('submitted_for_review', true)
    .eq('is_approved', false);

  return {
    totalBookings: confirmed.length,
    revenueMtd,
    occupancyRate: confirmed.length > 0 ? 68 : 0,
    pendingActions: pendingProps?.length ?? 0,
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

export async function listAdminVerifications(
  userId: string,
  status: 'pending' | 'approved' | 'rejected' = 'pending',
): Promise<AdminVerificationRow[]> {
  await requireRole(userId, ['admin']);
  const supabase = getSupabase();
  const { data, error } = await supabase
    .from('merchant_verifications')
    .select('*, profiles(email, full_name)')
    .eq('status', status)
    .order('created_at', { ascending: false });

  if (error) throw badRequest(error.message);

  return (data ?? []).map((row) => {
    const app = (row.application ?? {}) as Record<string, string>;
    return {
      verificationId: row.id,
      refId: formatRefId(row.id),
      userId: row.user_id,
      legalName: app.legalName ?? relName(row.profiles),
      tradeName: app.tradeName,
      subcity: app.subcity,
      category: app.category,
      status: row.status,
      submittedAt: row.created_at,
      riskLevel: 'low' as const,
    };
  });
}

export async function approveVerification(userId: string, verificationId: string): Promise<MerchantVerificationResponse> {
  await requireRole(userId, ['admin']);
  const supabase = getSupabase();
  const { data, error } = await supabase
    .from('merchant_verifications')
    .update({ status: 'approved', reviewed_by: userId, reviewed_at: new Date().toISOString() })
    .eq('id', verificationId)
    .select('*')
    .single();

  if (error || !data) throw notFound('Verification not found');
  await supabase.from('profiles').update({ role: 'merchant' }).eq('id', data.user_id);

  const app = (data.application ?? {}) as Record<string, string>;
  return {
    verificationId: data.id,
    refId: formatRefId(data.id),
    status: 'approved',
    legalName: app.legalName,
    tradeName: app.tradeName,
    submittedAt: data.created_at,
  };
}

export async function rejectVerification(
  userId: string,
  verificationId: string,
  _reason?: string,
): Promise<MerchantVerificationResponse> {
  await requireRole(userId, ['admin']);
  const supabase = getSupabase();
  const { data, error } = await supabase
    .from('merchant_verifications')
    .update({ status: 'rejected', reviewed_by: userId, reviewed_at: new Date().toISOString() })
    .eq('id', verificationId)
    .select('*')
    .single();

  if (error || !data) throw notFound('Verification not found');
  const app = (data.application ?? {}) as Record<string, string>;
  return {
    verificationId: data.id,
    refId: formatRefId(data.id),
    status: 'rejected',
    legalName: app.legalName,
    tradeName: app.tradeName,
    submittedAt: data.created_at,
  };
}

export async function listPendingProperties(userId: string): Promise<MerchantPropertySummary[]> {
  await requireRole(userId, ['admin']);
  const supabase = getSupabase();
  const { data, error } = await supabase
    .from('businesses')
    .select('*')
    .eq('submitted_for_review', true)
    .eq('is_approved', false);

  if (error) throw badRequest(error.message);

  return Promise.all(
    (data ?? []).map(async (row) => {
      const { count } = await supabase
        .from('rooms')
        .select('id', { count: 'exact', head: true })
        .eq('business_id', row.id);
      return {
        id: row.id,
        name: row.name,
        category: row.category,
        subcity: row.subcity,
        priceFrom: row.price_from ? Number(row.price_from) : undefined,
        listingStatus: 'pending' as const,
        roomCount: count ?? 0,
        submittedForReview: true,
        isApproved: false,
      };
    }),
  );
}

export async function approveProperty(userId: string, propertyId: string): Promise<MerchantPropertyDetail> {
  await requireRole(userId, ['admin']);
  const supabase = getSupabase();
  const { error } = await supabase
    .from('businesses')
    .update({ is_approved: true, submitted_for_review: false })
    .eq('id', propertyId);

  if (error) throw badRequest(error.message);
  return loadMerchantPropertyDetail(propertyId);
}
