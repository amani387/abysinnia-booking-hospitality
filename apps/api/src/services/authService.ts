import { createHash, randomBytes, randomInt } from 'node:crypto';
import type {
  LoginResponse,
  RegisterRequest,
  RegisterResponse,
  TokenResponse,
  VerificationChallenge,
} from '@ethiopia-booking/api-types';
import { config } from '../config.js';
import { HttpError, badRequest } from '../lib/errors.js';
import { mailConfigured, maskEmail, sendMail } from '../lib/mailer.js';
import { createAuthClient, getSupabase } from '../lib/supabase.js';
import { verifyTotp } from '../lib/totp.js';

const CODE_TTL_S = 10 * 60;
const RESEND_AFTER_S = 45;
const CODE_MAX_ATTEMPTS = 5;
const RESET_TTL_S = 30 * 60;
const LOCK_AFTER = 5;
const LOCK_MINUTES = 15;
const MFA_TTL_S = 5 * 60;

type Session = { access_token: string; refresh_token: string; expires_in?: number };

const sha = (value: string) => createHash('sha256').update(value).digest('hex');
const norm = (email: string) => email.trim().toLowerCase();
const tokens = (s: Session): TokenResponse => ({
  accessToken: s.access_token,
  refreshToken: s.refresh_token,
  expiresIn: s.expires_in ?? 3600,
});

function fail(status: number, code: string, message: string, extra: Record<string, unknown> = {}): HttpError {
  return new HttpError(status, message, { code, ...extra });
}

/** Missing user-management columns or tables (migration not run yet) must not break sign-in. */
function missingSchema(error: { message?: string; code?: string } | null): boolean {
  if (!error) return false;
  return error.code === '42703' || error.code === '42P01' || /column|relation|schema cache/i.test(error.message ?? '');
}

type AuthProfile = {
  id: string;
  email: string;
  full_name: string;
  role: string;
  email_verified_at: string | null;
  suspended_at: string | null;
  preferred_language: string;
};

async function profileByEmail(email: string): Promise<AuthProfile | null> {
  const sb = getSupabase();
  const full = await sb
    .from('profiles')
    .select('id, email, full_name, role, email_verified_at, suspended_at, preferred_language')
    .ilike('email', norm(email))
    .maybeSingle();
  if (!full.error) return (full.data as AuthProfile | null) ?? null;
  if (!missingSchema(full.error)) throw full.error;
  const base = await sb.from('profiles').select('id, email, full_name, role').ilike('email', norm(email)).maybeSingle();
  if (base.error) throw base.error;
  return base.data
    ? { ...(base.data as AuthProfile), email_verified_at: 'legacy', suspended_at: null, preferred_language: 'en' }
    : null;
}

async function profileById(userId: string): Promise<AuthProfile | null> {
  const sb = getSupabase();
  const full = await sb
    .from('profiles')
    .select('id, email, full_name, role, email_verified_at, suspended_at, preferred_language')
    .eq('id', userId)
    .maybeSingle();
  if (!full.error) return (full.data as AuthProfile | null) ?? null;
  if (!missingSchema(full.error)) throw full.error;
  return null;
}

// ---------------------------------------------------------------- one-time codes

async function issueCode(userId: string, purpose: 'verify_email' | 'reset_password', codeHash: string, ttl: number) {
  const sb = getSupabase();
  // Only the newest code of a kind works.
  await sb
    .from('auth_codes')
    .update({ consumed_at: new Date().toISOString() })
    .eq('user_id', userId)
    .eq('purpose', purpose)
    .is('consumed_at', null);
  const { error } = await sb.from('auth_codes').insert({
    user_id: userId,
    purpose,
    code_hash: codeHash,
    expires_at: new Date(Date.now() + ttl * 1000).toISOString(),
  });
  if (error) throw error;
}

async function lastCodeAt(userId: string, purpose: string): Promise<number | null> {
  const { data } = await getSupabase()
    .from('auth_codes')
    .select('created_at')
    .eq('user_id', userId)
    .eq('purpose', purpose)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  return data?.created_at ? Date.parse(data.created_at as string) : null;
}

function verificationMail(name: string, code: string, lang: string) {
  const am = lang === 'am';
  return {
    subject: am ? `የአቢሲኒያ ቡኪንግ ማረጋገጫ ኮድ፡ ${code}` : `Your Abyssinia Booking code: ${code}`,
    text: am
      ? `ሰላም ${name}፣\n\nየኢሜል ማረጋገጫ ኮድዎ ${code} ነው። ኮዱ ለ10 ደቂቃ ያገለግላል።\n\nይህን ያልጠየቁ ከሆነ ይህን መልእክት ችላ ይበሉ።`
      : `Hi ${name},\n\nYour email verification code is ${code}. It expires in 10 minutes.\n\nIf you didn't create an Abyssinia Booking account, you can ignore this email.`,
  };
}

async function sendVerification(profile: AuthProfile): Promise<VerificationChallenge> {
  const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
  await issueCode(profile.id, 'verify_email', sha(`${profile.id}:${code}`), CODE_TTL_S);
  const mail = verificationMail(profile.full_name.split(' ')[0] || profile.full_name, code, profile.preferred_language);
  await sendMail({ to: profile.email, ...mail });
  return {
    email: maskEmail(profile.email),
    expiresIn: CODE_TTL_S,
    resendAfter: RESEND_AFTER_S,
    // Local development without a mail provider: hand the code to the app so the flow can be tested.
    ...(!mailConfigured() && config.nodeEnv !== 'production' ? { devCode: code } : {}),
  };
}

/** A session for a user without their password (after they proved control of the email). */
async function sessionFor(email: string): Promise<TokenResponse> {
  const { data, error } = await getSupabase().auth.admin.generateLink({ type: 'magiclink', email });
  const hash = data?.properties?.hashed_token;
  if (error || !hash) throw badRequest('Could not start a session. Sign in with your password.');
  const verified = await createAuthClient().auth.verifyOtp({ token_hash: hash, type: 'magiclink' });
  if (verified.error || !verified.data.session) throw badRequest('Could not start a session. Sign in with your password.');
  return tokens(verified.data.session);
}

// ---------------------------------------------------------------- register

const CATEGORY_FOR: Record<string, string> = { hotel: 'hotel', pension: 'guesthouse', both: 'hotel', restaurant: 'restaurant', cafe: 'restaurant' };
export const businessCategoryFor = (type?: string | null) => (type ? CATEGORY_FOR[type] : undefined);

export async function register(body: RegisterRequest): Promise<RegisterResponse> {
  if (body.role === 'merchant' && !body.phone) throw fail(400, 'PHONE_REQUIRED', 'A phone number is required for merchant accounts');
  if (body.role === 'merchant' && !body.businessType) throw fail(400, 'BUSINESS_TYPE_REQUIRED', 'Choose your business type');
  const email = norm(body.email);
  const fullName = body.fullName.trim();
  const sb = getSupabase();
  const { data, error } = await sb.auth.admin.createUser({
    email,
    password: body.password,
    // Supabase's own confirmation is skipped; the app verifies with its own 6-digit code.
    email_confirm: true,
    user_metadata: { full_name: fullName, role: body.role },
  });
  if (error) {
    if (/already|registered|exists/i.test(error.message)) {
      throw fail(409, 'EMAIL_TAKEN', 'This email is already registered');
    }
    if (/password/i.test(error.message)) throw fail(400, 'WEAK_PASSWORD', error.message);
    throw badRequest(error.message);
  }

  const userId = data.user!.id;
  const base = { id: userId, email, full_name: fullName, phone: body.phone ?? null, role: body.role };
  const extended = {
    ...base,
    email_verified_at: null,
    preferred_language: body.preferredLanguage ?? 'en',
    business_type: body.role === 'merchant' ? body.businessType ?? null : null,
    signup_subcity: body.role === 'merchant' ? body.subcity ?? null : null,
  };
  const saved = await sb.from('profiles').upsert(extended);
  if (saved.error) {
    if (!missingSchema(saved.error)) {
      await sb.auth.admin.deleteUser(userId).catch(() => undefined);
      throw saved.error;
    }
    await sb.from('profiles').upsert(base);
  }

  const user = { id: userId, email, fullName, role: body.role };
  if (saved.error) return { user }; // Before the migration: no verification step.
  const verification = await sendVerification({
    id: userId,
    email,
    full_name: fullName,
    role: body.role,
    email_verified_at: null,
    suspended_at: null,
    preferred_language: extended.preferred_language,
  });
  return { user, verification };
}

// ---------------------------------------------------------------- sign in

async function lockState(email: string): Promise<{ failed: number; lockedUntil: number | null } | null> {
  const { data, error } = await getSupabase()
    .from('auth_lockouts')
    .select('failed_count, locked_until')
    .eq('email', email)
    .maybeSingle();
  if (error) return null;
  return {
    failed: (data?.failed_count as number | undefined) ?? 0,
    lockedUntil: data?.locked_until ? Date.parse(data.locked_until as string) : null,
  };
}

async function recordFailure(email: string, previous: number) {
  const failed = previous + 1;
  const lockedUntil = failed >= LOCK_AFTER ? new Date(Date.now() + LOCK_MINUTES * 60_000).toISOString() : null;
  await getSupabase()
    .from('auth_lockouts')
    .upsert({ email, failed_count: lockedUntil ? 0 : failed, locked_until: lockedUntil, updated_at: new Date().toISOString() });
  return { failed, lockedUntil };
}

export async function login(rawEmail: string, password: string, portal?: string): Promise<LoginResponse> {
  const email = norm(rawEmail);
  const lock = await lockState(email);
  if (lock?.lockedUntil && lock.lockedUntil > Date.now()) {
    throw fail(423, 'ACCOUNT_LOCKED', 'Too many failed attempts. Try again later.', {
      lockedUntil: new Date(lock.lockedUntil).toISOString(),
    });
  }

  const { data, error } = await createAuthClient().auth.signInWithPassword({ email, password });
  if (error || !data.session) {
    if (lock) {
      const after = await recordFailure(email, lock.lockedUntil && lock.lockedUntil <= Date.now() ? 0 : lock.failed);
      if (after.lockedUntil) {
        throw fail(423, 'ACCOUNT_LOCKED', 'Too many failed attempts. Try again later.', { lockedUntil: after.lockedUntil });
      }
      throw fail(401, 'INVALID_CREDENTIALS', 'Wrong email or password', { attemptsLeft: LOCK_AFTER - after.failed });
    }
    throw fail(401, 'INVALID_CREDENTIALS', 'Wrong email or password');
  }
  if (lock && (lock.failed || lock.lockedUntil)) {
    await getSupabase().from('auth_lockouts').delete().eq('email', email);
  }

  const profile = await profileById(data.user.id);
  if (profile?.suspended_at) throw fail(403, 'ACCOUNT_SUSPENDED', 'This account is suspended');
  if (portal === 'admin' && profile && profile.role !== 'admin') {
    throw fail(403, 'NOT_ADMIN', 'This account does not have admin privileges');
  }
  if (profile && !profile.email_verified_at) {
    throw fail(403, 'EMAIL_NOT_VERIFIED', 'Verify your email before signing in', { email: maskEmail(profile.email) });
  }

  if (profile?.role === 'admin') {
    const mfa = await getSupabase().from('admin_mfa').select('secret, enabled_at').eq('user_id', profile.id).maybeSingle();
    if (!mfa.error && mfa.data?.enabled_at) {
      const challenge = await getSupabase()
        .from('mfa_challenges')
        .insert({
          user_id: profile.id,
          refresh_token: data.session.refresh_token,
          expires_at: new Date(Date.now() + MFA_TTL_S * 1000).toISOString(),
        })
        .select('id')
        .single();
      if (challenge.error) throw challenge.error;
      return { mfaRequired: true, challengeId: challenge.data.id as string };
    }
  }
  return tokens(data.session);
}

export async function verifyMfa(challengeId: string, code: string): Promise<TokenResponse> {
  const sb = getSupabase();
  const { data } = await sb.from('mfa_challenges').select('*').eq('id', challengeId).maybeSingle();
  if (!data || Date.parse(data.expires_at as string) < Date.now() || (data.attempts as number) >= CODE_MAX_ATTEMPTS) {
    throw fail(400, 'MFA_EXPIRED', 'This sign-in has expired. Start again.');
  }
  const mfa = await sb.from('admin_mfa').select('secret').eq('user_id', data.user_id).maybeSingle();
  if (!mfa.data || !verifyTotp(mfa.data.secret as string, code)) {
    await sb.from('mfa_challenges').update({ attempts: (data.attempts as number) + 1 }).eq('id', challengeId);
    throw fail(400, 'MFA_INVALID', 'The authenticator code is incorrect');
  }
  await sb.from('mfa_challenges').delete().eq('id', challengeId);
  const refreshed = await createAuthClient().auth.refreshSession({ refresh_token: data.refresh_token as string });
  if (refreshed.error || !refreshed.data.session) throw fail(400, 'MFA_EXPIRED', 'This sign-in has expired. Start again.');
  return tokens(refreshed.data.session);
}

// ---------------------------------------------------------------- email verification

export async function verifyEmail(rawEmail: string, code: string): Promise<TokenResponse> {
  const profile = await profileByEmail(rawEmail);
  if (!profile) throw fail(400, 'CODE_INVALID', 'Incorrect code');
  if (profile.suspended_at) throw fail(403, 'ACCOUNT_SUSPENDED', 'This account is suspended');
  if (profile.email_verified_at) return sessionFor(profile.email);

  const sb = getSupabase();
  const { data: row } = await sb
    .from('auth_codes')
    .select('id, code_hash, attempts, expires_at')
    .eq('user_id', profile.id)
    .eq('purpose', 'verify_email')
    .is('consumed_at', null)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!row || Date.parse(row.expires_at as string) < Date.now() || (row.attempts as number) >= CODE_MAX_ATTEMPTS) {
    throw fail(400, 'CODE_EXPIRED', 'This verification code has expired');
  }
  if (row.code_hash !== sha(`${profile.id}:${code}`)) {
    await sb.from('auth_codes').update({ attempts: (row.attempts as number) + 1 }).eq('id', row.id);
    throw fail(400, 'CODE_INVALID', 'Incorrect code', { attemptsLeft: CODE_MAX_ATTEMPTS - (row.attempts as number) - 1 });
  }
  const now = new Date().toISOString();
  await sb.from('auth_codes').update({ consumed_at: now }).eq('id', row.id);
  await sb.from('profiles').update({ email_verified_at: now }).eq('id', profile.id);
  return sessionFor(profile.email);
}

export async function resendVerification(rawEmail: string): Promise<VerificationChallenge> {
  const neutral: VerificationChallenge = { email: maskEmail(norm(rawEmail)), expiresIn: CODE_TTL_S, resendAfter: RESEND_AFTER_S };
  const profile = await profileByEmail(rawEmail);
  if (!profile || profile.email_verified_at || profile.suspended_at) return neutral;
  const last = await lastCodeAt(profile.id, 'verify_email');
  if (last && Date.now() - last < RESEND_AFTER_S * 1000) {
    return { ...neutral, resendAfter: Math.ceil((RESEND_AFTER_S * 1000 - (Date.now() - last)) / 1000) };
  }
  return sendVerification(profile);
}

/** Bookings and merchant applications need a confirmed email. */
export async function assertEmailVerified(userId: string): Promise<void> {
  const profile = await profileById(userId);
  if (profile && !profile.email_verified_at) {
    throw fail(403, 'EMAIL_NOT_VERIFIED', 'Verify your email to continue', { email: maskEmail(profile.email) });
  }
}

// ---------------------------------------------------------------- password reset

export async function forgotPassword(rawEmail: string, locale = 'en'): Promise<{ message: string }> {
  const answer = { message: 'If an account exists for this email, a reset link is on its way.' };
  const profile = await profileByEmail(rawEmail);
  if (!profile || profile.suspended_at) return answer;
  const last = await lastCodeAt(profile.id, 'reset_password');
  if (last && Date.now() - last < RESEND_AFTER_S * 1000) return answer;

  const token = randomBytes(32).toString('base64url');
  await issueCode(profile.id, 'reset_password', sha(token), RESET_TTL_S);
  const lang = locale === 'am' ? 'am' : 'en';
  const link = `${config.webUrl}/${lang}/reset-password?token=${token}`;
  await sendMail({
    to: profile.email,
    subject: lang === 'am' ? 'የይለፍ ቃልዎን ይቀይሩ' : 'Reset your Abyssinia Booking password',
    text:
      lang === 'am'
        ? `ሰላም ${profile.full_name}፣\n\nአዲስ የይለፍ ቃል ለማዘጋጀት ይህን ማገናኛ ይክፈቱ (ለ30 ደቂቃ ያገለግላል)፡\n${link}\n\nይህን ያልጠየቁ ከሆነ ችላ ይበሉ።`
        : `Hi ${profile.full_name},\n\nOpen this link to choose a new password (valid for 30 minutes):\n${link}\n\nIf you didn't ask for this, you can ignore this email.`,
  });
  return answer;
}

export async function resetPassword(token: string, password: string): Promise<void> {
  const sb = getSupabase();
  const { data: row } = await sb
    .from('auth_codes')
    .select('id, user_id')
    .eq('purpose', 'reset_password')
    .eq('code_hash', sha(token))
    .is('consumed_at', null)
    .gt('expires_at', new Date().toISOString())
    .maybeSingle();
  if (!row) throw fail(400, 'RESET_INVALID', 'This reset link is invalid or has expired');

  const { error } = await sb.auth.admin.updateUserById(row.user_id as string, { password });
  if (error) throw fail(400, 'WEAK_PASSWORD', error.message);
  const now = new Date().toISOString();
  await sb.from('auth_codes').update({ consumed_at: now }).eq('id', row.id);
  // Following the link proves the inbox, and a fresh password ends any lockout.
  await sb.from('profiles').update({ email_verified_at: now }).eq('id', row.user_id).is('email_verified_at', null);
  const profile = await profileById(row.user_id as string);
  if (profile) await sb.from('auth_lockouts').delete().eq('email', norm(profile.email));
}
