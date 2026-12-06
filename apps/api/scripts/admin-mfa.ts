/**
 * Turn the authenticator step on or off for an admin account.
 *   npm run admin:mfa -w apps/api -- admin@example.com          → prints a QR link + secret, enables it
 *   npm run admin:mfa -w apps/api -- admin@example.com --off    → removes it
 * Add the secret to Google Authenticator / Authy / 1Password before signing in again.
 */
import { getSupabase } from '../src/lib/supabase.js';
import { newTotpSecret, otpauthUri } from '../src/lib/totp.js';

const [email, flag] = process.argv.slice(2);
if (!email) {
  console.error('Usage: npm run admin:mfa -- <admin email> [--off]');
  process.exit(1);
}
const sb = getSupabase();
const { data: profile, error } = await sb.from('profiles').select('id, role, email').ilike('email', email.trim()).maybeSingle();
if (error || !profile) {
  console.error('No account with that email.');
  process.exit(1);
}
if (profile.role !== 'admin') {
  console.error('That account is not an admin.');
  process.exit(1);
}
if (flag === '--off') {
  await sb.from('admin_mfa').delete().eq('user_id', profile.id);
  console.log('Authenticator step removed.');
  process.exit(0);
}
const secret = newTotpSecret();
const saved = await sb.from('admin_mfa').upsert({ user_id: profile.id, secret, enabled_at: new Date().toISOString() });
if (saved.error) {
  console.error(saved.error.message);
  process.exit(1);
}
const uri = otpauthUri(secret, profile.email as string);
console.log(`Secret: ${secret}`);
console.log(`Setup link (open or turn into a QR code): ${uri}`);
console.log(`QR: https://api.qrserver.com/v1/create-qr-code/?size=240x240&data=${encodeURIComponent(uri)}`);
