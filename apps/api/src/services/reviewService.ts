/**
 * Merchant onboarding and platform review.
 *
 *   merchant: upload documents → apply (pending) → [rejected → fix and resubmit] → approved
 *   merchant: create property → floor plan → submit listing (pending) → [changes requested → fix and resubmit] → live
 *
 * Every decision is written to the application's audit trail, and a rejection always carries the reason the
 * merchant sees.
 */
import type {
  AdminSummary,
  AdminVerificationDetail,
  AdminVerificationRow,
  FloorPlanDraft,
  MerchantApplication,
  MerchantApplyRequest,
  MerchantDocument,
  MerchantDocumentUpload,
  MerchantPropertyDetail,
  MerchantPropertySummary,
  MerchantVerificationResponse,
  PayoutDetails,
  ReviewEvent,
} from '@ethiopia-booking/api-types';
import { badRequest, conflict, notFound } from '../lib/errors.js';
import { getSupabase } from '../lib/supabase.js';
import {
  applyFloorPlan,
  getProfile,
  listingStatus,
  loadMerchantPropertyDetail,
  requireRole,
  updateWithHistory,
} from './merchantService.js';

export const DOCUMENT_BUCKET = 'merchant-documents';
export const REQUIRED_DOCUMENTS = ['tradeLicense', 'tinCertificate', 'ownerId'] as const;
type DocumentType = (typeof REQUIRED_DOCUMENTS)[number];

const MAX_DOCUMENT_BYTES = 5 * 1024 * 1024;
const EXTENSIONS: Record<string, string> = {
  'application/pdf': 'pdf',
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};
const SIGNED_URL_SECONDS = 10 * 60;
const MIGRATION_HINT = 'Apply supabase/migrations/20261206000000_merchant_review_flow.sql';

type VerificationRow = {
  id: string;
  user_id: string;
  status: 'pending' | 'approved' | 'rejected';
  application: Record<string, unknown> | null;
  created_at: string;
  submitted_at?: string | null;
  reviewed_at?: string | null;
  review_note?: string | null;
  history?: ReviewEvent[] | null;
  profiles?: { email?: string; full_name?: string; phone?: string } | null;
};

export function formatRefId(id: string): string {
  return `MV-${new Date().getFullYear()}-${id.replace(/-/g, '').slice(0, 4).toUpperCase()}`;
}

/** Translate "column does not exist" into the step the operator is missing. */
function dbError(message: string) {
  return /column .* does not exist|schema cache/i.test(message) ? badRequest(`${message}. ${MIGRATION_HINT}.`) : badRequest(message);
}

function text(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() ? value.trim() : undefined;
}

function readDocuments(value: unknown): MerchantDocument[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((d): d is Record<string, unknown> => !!d && typeof d === 'object' && typeof d.path === 'string')
    .map((d) => ({
      type: (REQUIRED_DOCUMENTS as readonly string[]).includes(String(d.type)) ? (d.type as DocumentType) : 'tradeLicense',
      path: String(d.path),
      fileName: text(d.fileName),
      contentType: text(d.contentType),
      size: typeof d.size === 'number' ? d.size : undefined,
      uploadedAt: text(d.uploadedAt),
    }));
}

function readPayout(value: unknown): PayoutDetails | undefined {
  if (!value || typeof value !== 'object') return undefined;
  const p = value as Record<string, unknown>;
  const bankName = text(p.bankName);
  const accountName = text(p.accountName);
  const accountNumber = text(p.accountNumber);
  const method = p.method === 'telebirr' ? 'telebirr' : 'bank';
  return bankName && accountName && accountNumber ? { bankName, accountName, accountNumber, method } : undefined;
}

function readApplication(raw: Record<string, unknown> | null): MerchantApplication {
  const app = raw ?? {};
  return {
    legalName: text(app.legalName),
    tradeName: text(app.tradeName),
    category: text(app.category),
    roomCount: typeof app.roomCount === 'number' ? app.roomCount : undefined,
    subcity: text(app.subcity),
    phone: text(app.phone),
    address: text(app.address),
    description: text(app.description),
    documents: readDocuments(app.documents),
    payout: readPayout(app.payout),
  };
}

function readHistory(row: VerificationRow): ReviewEvent[] {
  const history = Array.isArray(row.history) ? row.history : [];
  // Applications from before the audit trail still show when they were sent in.
  return history.length ? history : [{ at: row.submitted_at ?? row.created_at, action: 'submitted' }];
}

function readFlagged(value: unknown): DocumentType[] {
  if (!Array.isArray(value)) return [];
  return REQUIRED_DOCUMENTS.filter((type) => value.includes(type));
}

/** Documents the last rejection asked the merchant to replace (kept on that history event). */
function lastFlagged(row: VerificationRow): DocumentType[] {
  if (row.status !== 'rejected') return [];
  const history = Array.isArray(row.history) ? row.history : [];
  const last = [...history].reverse().find((e) => e.action === 'rejected');
  return readFlagged(last?.flaggedDocuments);
}

function mapVerification(row: VerificationRow): MerchantVerificationResponse {
  const application = readApplication(row.application);
  return {
    verificationId: row.id,
    refId: formatRefId(row.id),
    status: row.status,
    legalName: application.legalName,
    tradeName: application.tradeName,
    submittedAt: row.submitted_at ?? row.created_at,
    reviewedAt: row.reviewed_at ?? undefined,
    reviewNote: row.review_note ?? undefined,
    flaggedDocuments: lastFlagged(row),
    application,
    history: readHistory(row),
  };
}

function mapAdminRow(row: VerificationRow): AdminVerificationRow {
  const application = readApplication(row.application);
  const documentCount = new Set(application.documents?.map((d) => d.type)).size;
  return {
    verificationId: row.id,
    refId: formatRefId(row.id),
    userId: row.user_id,
    legalName: application.legalName ?? row.profiles?.full_name,
    tradeName: application.tradeName,
    subcity: application.subcity,
    category: application.category,
    status: row.status,
    submittedAt: row.submitted_at ?? row.created_at,
    reviewedAt: row.reviewed_at ?? undefined,
    reviewNote: row.review_note ?? undefined,
    email: row.profiles?.email,
    fullName: row.profiles?.full_name,
    phone: application.phone ?? row.profiles?.phone,
    roomCount: application.roomCount,
    documentCount,
    // Missing paperwork is the one risk signal we can compute today.
    riskLevel: documentCount < REQUIRED_DOCUMENTS.length ? 'flagged' : 'low',
  };
}

async function loadVerification(verificationId: string): Promise<VerificationRow> {
  const { data, error } = await getSupabase()
    .from('merchant_verifications')
    .select('*, profiles!user_id(email, full_name, phone)')
    .eq('id', verificationId)
    .maybeSingle();
  if (error) throw dbError(error.message);
  if (!data) throw notFound('Application not found');
  return data as VerificationRow;
}

function withEvent(row: VerificationRow, event: ReviewEvent): ReviewEvent[] {
  return [...readHistory(row), event];
}

// ─── Merchant side ───────────────────────────────────────────────────────────

export async function getVerificationForUser(userId: string): Promise<MerchantVerificationResponse> {
  const { data } = await getSupabase().from('merchant_verifications').select('*').eq('user_id', userId).maybeSingle();
  return data ? mapVerification(data as VerificationRow) : { status: 'none' };
}

export async function uploadMerchantDocument(userId: string, body: MerchantDocumentUpload): Promise<MerchantDocument> {
  const ext = EXTENSIONS[body.contentType];
  if (!ext) throw badRequest('Upload a PDF, JPEG, PNG or WebP file');

  const buffer = Buffer.from(body.dataBase64, 'base64');
  if (buffer.length === 0) throw badRequest('The file is empty');
  if (buffer.length > MAX_DOCUMENT_BYTES) throw badRequest('Files must be 5 MB or smaller');

  const path = `${userId}/${body.type}-${Date.now()}.${ext}`;
  const { error } = await getSupabase()
    .storage.from(DOCUMENT_BUCKET)
    .upload(path, buffer, { contentType: body.contentType, upsert: false });
  if (error) {
    throw badRequest(/bucket not found/i.test(error.message) ? `Document storage is not set up. ${MIGRATION_HINT}.` : error.message);
  }

  return {
    type: body.type,
    fileName: body.fileName,
    path,
    contentType: body.contentType,
    size: buffer.length,
    uploadedAt: new Date().toISOString(),
  };
}

export async function applyMerchant(userId: string, body: MerchantApplyRequest): Promise<MerchantVerificationResponse> {
  const supabase = getSupabase();
  const profile = await getProfile(userId);
  const { data: existing } = await supabase.from('merchant_verifications').select('*').eq('user_id', userId).maybeSingle();
  const current = existing as VerificationRow | null;
  if (current?.status === 'pending') throw conflict('Your application is already waiting for review');
  if (current?.status === 'approved') throw conflict('You are already an approved merchant');

  // Only this user's own uploads count, one per required type (the latest wins).
  const byType = new Map<string, MerchantDocument>();
  for (const doc of readDocuments(body.documents)) {
    if (doc.path.startsWith(`${userId}/`)) byType.set(doc.type, doc);
  }
  const missing = REQUIRED_DOCUMENTS.filter((type) => !byType.has(type));
  if (missing.length) throw badRequest(`Upload all required documents (missing: ${missing.join(', ')})`);

  const payout = readPayout(body.payout);
  if (!payout) throw badRequest('Add the bank account for payouts');

  const application: MerchantApplication = {
    legalName: body.legalName.trim(),
    tradeName: text(body.tradeName) ?? body.legalName.trim(),
    category: body.category,
    roomCount: body.roomCount,
    subcity: body.subcity,
    phone: body.phone.trim(),
    address: text(body.address),
    description: text(body.description),
    documents: [...byType.values()],
    payout,
  };
  const now = new Date().toISOString();
  const history = current
    ? withEvent(current, { at: now, action: 'resubmitted', by: profile.full_name })
    : [{ at: now, action: 'submitted' as const, by: profile.full_name }];

  const { data, error } = await supabase
    .from('merchant_verifications')
    .upsert(
      {
        user_id: userId,
        application,
        documents: application.documents,
        status: 'pending',
        submitted_at: now,
        review_note: null,
        reviewed_at: null,
        reviewed_by: null,
        history,
      },
      { onConflict: 'user_id' },
    )
    .select('*')
    .single();
  if (error) throw dbError(error.message);

  // A guest becomes a merchant account; an admin who applies keeps admin rights.
  const profileUpdate: Record<string, string> = { phone: application.phone ?? '' };
  if (profile.role === 'guest') profileUpdate.role = 'merchant';
  await supabase.from('profiles').update(profileUpdate).eq('id', userId);

  return mapVerification(data as VerificationRow);
}

// ─── Admin: merchant applications ────────────────────────────────────────────

export async function listAdminVerifications(
  adminId: string,
  status: 'pending' | 'approved' | 'rejected' | 'all' = 'pending',
): Promise<AdminVerificationRow[]> {
  await requireRole(adminId, ['admin']);
  // user_id and reviewed_by both reference profiles, so the applicant's key is named explicitly.
  let query = getSupabase().from('merchant_verifications').select('*, profiles!user_id(email, full_name, phone)');
  if (status !== 'all') query = query.eq('status', status);
  const { data, error } = await query.order('created_at', { ascending: false });
  if (error) throw dbError(error.message);

  return (data as VerificationRow[])
    .map(mapAdminRow)
    .sort((a, b) => String(b.submittedAt).localeCompare(String(a.submittedAt)));
}

export async function getAdminVerification(adminId: string, verificationId: string): Promise<AdminVerificationDetail> {
  await requireRole(adminId, ['admin']);
  const row = await loadVerification(verificationId);
  const application = readApplication(row.application);
  const documents = application.documents ?? [];

  if (documents.length) {
    const { data: signed } = await getSupabase()
      .storage.from(DOCUMENT_BUCKET)
      .createSignedUrls(
        documents.map((d) => d.path),
        SIGNED_URL_SECONDS,
      );
    const urls = new Map((signed ?? []).map((s) => [s.path, s.signedUrl]));
    application.documents = documents.map((d) => ({ ...d, url: urls.get(d.path) ?? undefined }));
  }

  return { ...mapAdminRow(row), application, history: readHistory(row) };
}

async function decide(
  adminId: string,
  verificationId: string,
  decision: 'approved' | 'rejected',
  reason?: string,
  flagged: DocumentType[] = [],
): Promise<MerchantVerificationResponse> {
  const admin = await requireRole(adminId, ['admin']);
  const row = await loadVerification(verificationId);
  if (row.status !== 'pending') throw conflict(`This application was already ${row.status}`);

  const note = reason?.trim() || undefined;
  if (decision === 'rejected' && (!note || note.length < 3)) throw badRequest('Give the merchant a reason');

  const now = new Date().toISOString();
  const supabase = getSupabase();
  const { data, error } = await supabase
    .from('merchant_verifications')
    .update({
      status: decision,
      reviewed_by: adminId,
      reviewed_at: now,
      review_note: decision === 'rejected' ? note : null,
      history: withEvent(row, {
        at: now,
        action: decision,
        by: admin.full_name || admin.email,
        note,
        ...(decision === 'rejected' && flagged.length ? { flaggedDocuments: flagged } : {}),
      }),
    })
    .eq('id', verificationId)
    .eq('status', 'pending')
    .select('*')
    .maybeSingle();
  if (error) throw dbError(error.message);
  if (!data) throw conflict('Someone else reviewed this application first');

  if (decision === 'approved') {
    const applicant = await getProfile(row.user_id);
    if (applicant.role === 'guest') await supabase.from('profiles').update({ role: 'merchant' }).eq('id', row.user_id);
  }
  return mapVerification(data as VerificationRow);
}

export const approveVerification = (adminId: string, verificationId: string, note?: string) =>
  decide(adminId, verificationId, 'approved', note);

export const rejectVerification = (adminId: string, verificationId: string, reason: string, flaggedDocuments?: unknown) =>
  decide(adminId, verificationId, 'rejected', reason, readFlagged(flaggedDocuments));

// ─── Admin: listings ─────────────────────────────────────────────────────────

type BusinessRow = {
  id: string;
  name: string;
  category: string;
  subcity: string;
  price_from: number | null;
  is_approved: boolean;
  submitted_for_review: boolean;
  submitted_at?: string | null;
  review_note?: string | null;
  created_at: string;
  profiles?: { email?: string; full_name?: string } | null;
};

export async function listAdminProperties(
  adminId: string,
  status: 'pending' | 'live' | 'changes_requested' = 'pending',
): Promise<MerchantPropertySummary[]> {
  await requireRole(adminId, ['admin']);
  const supabase = getSupabase();
  let query = supabase.from('businesses').select('*, profiles(email, full_name)');
  // Pending includes new versions of live listings: they stay bookable while the draft is reviewed.
  if (status === 'pending') query = query.eq('submitted_for_review', true);
  else if (status === 'live') query = query.eq('is_approved', true);
  else query = query.eq('submitted_for_review', false).eq('is_approved', false).not('review_note', 'is', null);

  const { data, error } = await query.order('created_at', { ascending: false });
  if (error) throw dbError(error.message);
  const rows = (data ?? []) as BusinessRow[];

  const counts = new Map<string, number>();
  if (rows.length) {
    const { data: rooms } = await supabase.from('rooms').select('business_id').in('business_id', rows.map((r) => r.id));
    for (const room of rooms ?? []) counts.set(room.business_id, (counts.get(room.business_id) ?? 0) + 1);
  }

  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    category: row.category,
    subcity: row.subcity,
    priceFrom: row.price_from ? Number(row.price_from) : undefined,
    listingStatus: listingStatus(row),
    roomCount: counts.get(row.id) ?? 0,
    submittedForReview: row.submitted_for_review,
    isApproved: row.is_approved,
    submittedAt: row.submitted_at ?? undefined,
    reviewNote: row.review_note ?? undefined,
    ownerName: row.profiles?.full_name,
    ownerEmail: row.profiles?.email,
  }));
}

export async function getAdminProperty(adminId: string, propertyId: string): Promise<MerchantPropertyDetail> {
  await requireRole(adminId, ['admin']);
  return loadMerchantPropertyDetail(propertyId);
}

async function decideListing(
  adminId: string,
  propertyId: string,
  decision: 'approve' | 'reject',
  reason?: string,
): Promise<MerchantPropertyDetail> {
  const admin = await requireRole(adminId, ['admin']);
  const note = reason?.trim() || undefined;
  if (decision === 'reject' && (!note || note.length < 3)) throw badRequest('Tell the merchant what to change');

  const supabase = getSupabase();
  const { data: row } = await supabase.from('businesses').select('*').eq('id', propertyId).maybeSingle();
  if (!row) throw notFound('Listing not found');
  if (!row.submitted_for_review) throw conflict('This listing is not waiting for review');

  // A live listing under review is a new floor-map version: approval publishes the draft, and a
  // send-back keeps the published map live and the draft with the merchant.
  const { data: plan } = await supabase.from('floor_plans').select('*').eq('business_id', propertyId).maybeSingle();
  const draft = row.is_approved ? (plan?.draft as FloorPlanDraft | null | undefined) : null;
  if (decision === 'approve' && draft) {
    const { version: next, savedAt: _savedAt, ...body } = draft;
    await applyFloorPlan(propertyId, body, { version: next ?? (Number(plan?.version) || 1) + 1 });
  }

  const now = new Date().toISOString();
  const version = draft?.version ?? (Number(plan?.version) || 1);
  const update =
    decision === 'approve'
      ? { is_approved: true, submitted_for_review: false, review_note: null, reviewed_at: now, reviewed_by: adminId }
      : { is_approved: row.is_approved, submitted_for_review: false, review_note: note, reviewed_at: now, reviewed_by: adminId };
  const event: ReviewEvent = {
    at: now,
    action: decision === 'approve' ? 'approved' : 'rejected',
    by: admin.full_name || admin.email,
    version,
    ...(note ? { note } : {}),
  };
  await updateWithHistory(propertyId, update, row.review_history, event);
  return loadMerchantPropertyDetail(propertyId);
}

export const approveProperty = (adminId: string, propertyId: string, note?: string) =>
  decideListing(adminId, propertyId, 'approve', note);

export const rejectProperty = (adminId: string, propertyId: string, reason: string) =>
  decideListing(adminId, propertyId, 'reject', reason);

// ─── Admin: console summary ──────────────────────────────────────────────────

export async function getAdminSummary(adminId: string): Promise<AdminSummary> {
  await requireRole(adminId, ['admin']);
  const supabase = getSupabase();
  const countVerifications = async (status: string) =>
    (await supabase.from('merchant_verifications').select('id', { count: 'exact', head: true }).eq('status', status)).count ?? 0;

  const [pending, approved, rejected, listingsPending, live, changes] = await Promise.all([
    countVerifications('pending'),
    countVerifications('approved'),
    countVerifications('rejected'),
    supabase.from('businesses').select('id', { count: 'exact', head: true }).eq('submitted_for_review', true),
    supabase.from('businesses').select('id', { count: 'exact', head: true }).eq('is_approved', true),
    supabase
      .from('businesses')
      .select('id', { count: 'exact', head: true })
      .eq('submitted_for_review', false)
      .eq('is_approved', false)
      .not('review_note', 'is', null),
  ]);

  return {
    verifications: { pending, approved, rejected },
    properties: { pending: listingsPending.count ?? 0, live: live.count ?? 0, changesRequested: changes.count ?? 0 },
  };
}
