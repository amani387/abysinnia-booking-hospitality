import { Router } from 'express';
import { param } from '../lib/params.js';
import type { RegisterRequest } from '@ethiopia-booking/api-types';
import { requireAuth } from '../middleware/auth.js';
import { rateLimit } from '../middleware/rateLimit.js';
import * as authService from '../services/authService.js';
import * as bookingService from '../services/bookingService.js';
import * as merchantService from '../services/merchantService.js';
import * as reviewService from '../services/reviewService.js';

export const apiRouter = Router();

const authLimit = rateLimit({ windowMs: 15 * 60 * 1000, max: 30, message: 'Too many attempts. Try again in a few minutes.' });

apiRouter.post('/v1/auth/register', authLimit, async (req, res, next) => {
  try {
    const result = await authService.register(req.body as RegisterRequest);
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
});

apiRouter.post('/v1/auth/refresh', authLimit, async (req, res, next) => {
  try {
    const { refreshToken } = req.body as { refreshToken: string };
    res.json(await bookingService.refreshSession(refreshToken));
  } catch (err) {
    next(err);
  }
});

apiRouter.post('/v1/auth/login', authLimit, async (req, res, next) => {
  try {
    const { email, password, portal } = req.body as { email: string; password: string; portal?: string };
    res.json(await authService.login(email, password, portal));
  } catch (err) {
    next(err);
  }
});

apiRouter.post('/v1/auth/mfa/verify', authLimit, async (req, res, next) => {
  try {
    const { challengeId, code } = req.body as { challengeId: string; code: string };
    res.json(await authService.verifyMfa(challengeId, code));
  } catch (err) {
    next(err);
  }
});

apiRouter.post('/v1/auth/verify-email', authLimit, async (req, res, next) => {
  try {
    const { email, code } = req.body as { email: string; code: string };
    res.json(await authService.verifyEmail(email, code));
  } catch (err) {
    next(err);
  }
});

apiRouter.post('/v1/auth/verify-email/resend', authLimit, async (req, res, next) => {
  try {
    res.json(await authService.resendVerification((req.body as { email: string }).email));
  } catch (err) {
    next(err);
  }
});

apiRouter.post('/v1/auth/password/forgot', authLimit, async (req, res, next) => {
  try {
    const { email, locale } = req.body as { email: string; locale?: string };
    res.status(202).json(await authService.forgotPassword(email, locale));
  } catch (err) {
    next(err);
  }
});

apiRouter.post('/v1/auth/password/reset', authLimit, async (req, res, next) => {
  try {
    const { token, password } = req.body as { token: string; password: string };
    await authService.resetPassword(token, password);
    res.status(204).end();
  } catch (err) {
    next(err);
  }
});

apiRouter.get('/v1/auth/me', requireAuth, async (req, res, next) => {
  try {
    const result = await merchantService.getMe(req.user!.id);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

apiRouter.post('/v1/merchant/apply', requireAuth, async (req, res, next) => {
  try {
    await authService.assertEmailVerified(req.user!.id);
    const result = await reviewService.applyMerchant(req.user!.id, req.body);
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
});

apiRouter.post('/v1/merchant/documents', requireAuth, async (req, res, next) => {
  try {
    const result = await reviewService.uploadMerchantDocument(req.user!.id, req.body);
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
});

apiRouter.get('/v1/merchant/verification', requireAuth, async (req, res, next) => {
  try {
    const result = await reviewService.getVerificationForUser(req.user!.id);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

apiRouter.get('/v1/merchant/dashboard', requireAuth, async (req, res, next) => {
  try {
    const result = await merchantService.getMerchantDashboard(req.user!.id);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

apiRouter.get('/v1/merchant/properties', requireAuth, async (req, res, next) => {
  try {
    const filter = req.query.filter as Parameters<typeof merchantService.listMerchantProperties>[1];
    const result = await merchantService.listMerchantProperties(req.user!.id, filter);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

apiRouter.post('/v1/merchant/properties', requireAuth, async (req, res, next) => {
  try {
    const result = await merchantService.createMerchantProperty(req.user!.id, req.body);
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
});

apiRouter.get('/v1/merchant/properties/:propertyId', requireAuth, async (req, res, next) => {
  try {
    const result = await merchantService.getMerchantProperty(req.user!.id, param(req.params.propertyId));
    res.json(result);
  } catch (err) {
    next(err);
  }
});

apiRouter.patch('/v1/merchant/properties/:propertyId', requireAuth, async (req, res, next) => {
  try {
    const result = await merchantService.updateMerchantProperty(
      req.user!.id,
      param(req.params.propertyId),
      req.body,
    );
    res.json(result);
  } catch (err) {
    next(err);
  }
});

apiRouter.post('/v1/merchant/properties/:propertyId/submit', requireAuth, async (req, res, next) => {
  try {
    const result = await merchantService.submitPropertyForReview(req.user!.id, param(req.params.propertyId));
    res.json(result);
  } catch (err) {
    next(err);
  }
});

apiRouter.put('/v1/merchant/properties/:propertyId/floor-plan', requireAuth, async (req, res, next) => {
  try {
    const result = await merchantService.upsertFloorPlan(req.user!.id, param(req.params.propertyId), req.body);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

apiRouter.delete('/v1/merchant/properties/:propertyId/floor-plan/draft', requireAuth, async (req, res, next) => {
  try {
    res.json(await merchantService.discardFloorPlanDraft(req.user!.id, param(req.params.propertyId)));
  } catch (err) {
    next(err);
  }
});

apiRouter.get('/v1/merchant/bookings', requireAuth, async (req, res, next) => {
  try {
    const status = req.query.status as 'upcoming' | 'today' | 'past' | 'cancelled' | undefined;
    const q = req.query.q as string | undefined;
    const result = await merchantService.listMerchantBookings(req.user!.id, status, q);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

apiRouter.get('/v1/admin/summary', requireAuth, async (req, res, next) => {
  try {
    res.json(await reviewService.getAdminSummary(req.user!.id));
  } catch (err) {
    next(err);
  }
});

apiRouter.get('/v1/admin/verifications', requireAuth, async (req, res, next) => {
  try {
    const status = (req.query.status as Parameters<typeof reviewService.listAdminVerifications>[1]) ?? 'pending';
    res.json(await reviewService.listAdminVerifications(req.user!.id, status));
  } catch (err) {
    next(err);
  }
});

apiRouter.get('/v1/admin/verifications/:verificationId', requireAuth, async (req, res, next) => {
  try {
    res.json(await reviewService.getAdminVerification(req.user!.id, param(req.params.verificationId)));
  } catch (err) {
    next(err);
  }
});

apiRouter.post('/v1/admin/verifications/:verificationId/approve', requireAuth, async (req, res, next) => {
  try {
    const { note } = (req.body ?? {}) as { note?: string };
    res.json(await reviewService.approveVerification(req.user!.id, param(req.params.verificationId), note));
  } catch (err) {
    next(err);
  }
});

apiRouter.post('/v1/admin/verifications/:verificationId/reject', requireAuth, async (req, res, next) => {
  try {
    const { reason, flaggedDocuments } = req.body as { reason: string; flaggedDocuments?: unknown };
    res.json(
      await reviewService.rejectVerification(req.user!.id, param(req.params.verificationId), reason, flaggedDocuments),
    );
  } catch (err) {
    next(err);
  }
});

apiRouter.get('/v1/admin/properties', requireAuth, async (req, res, next) => {
  try {
    const status = (req.query.status as Parameters<typeof reviewService.listAdminProperties>[1]) ?? 'pending';
    res.json(await reviewService.listAdminProperties(req.user!.id, status));
  } catch (err) {
    next(err);
  }
});

apiRouter.get('/v1/admin/properties/:propertyId', requireAuth, async (req, res, next) => {
  try {
    res.json(await reviewService.getAdminProperty(req.user!.id, param(req.params.propertyId)));
  } catch (err) {
    next(err);
  }
});

apiRouter.post('/v1/admin/properties/:propertyId/approve', requireAuth, async (req, res, next) => {
  try {
    const { note } = (req.body ?? {}) as { note?: string };
    res.json(await reviewService.approveProperty(req.user!.id, param(req.params.propertyId), note));
  } catch (err) {
    next(err);
  }
});

apiRouter.post('/v1/admin/properties/:propertyId/reject', requireAuth, async (req, res, next) => {
  try {
    const { reason } = req.body as { reason: string };
    res.json(await reviewService.rejectProperty(req.user!.id, param(req.params.propertyId), reason));
  } catch (err) {
    next(err);
  }
});

apiRouter.get('/v1/properties/search', async (req, res, next) => {
  try {
    const result = await bookingService.searchProperties({
      subcity: req.query.subcity as string | undefined,
      category: req.query.category as string | undefined,
      checkIn: req.query.checkIn as string | undefined,
      checkOut: req.query.checkOut as string | undefined,
    });
    res.json(result);
  } catch (err) {
    next(err);
  }
});

apiRouter.get('/v1/properties/:propertyId', async (req, res, next) => {
  try {
    const result = await bookingService.getPropertyDetail(
      param(req.params.propertyId),
      req.query.checkIn as string | undefined,
      req.query.checkOut as string | undefined,
    );
    res.json(result);
  } catch (err) {
    next(err);
  }
});

apiRouter.post('/v1/bookings/lock', requireAuth, async (req, res, next) => {
  try {
    await authService.assertEmailVerified(req.user!.id);
    const result = await bookingService.createLock(req.user!.id, req.body);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

apiRouter.get('/v1/bookings/locks/:lockId', requireAuth, async (req, res, next) => {
  try {
    const result = await bookingService.getLock(param(req.params.lockId), req.user!.id);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

apiRouter.delete('/v1/bookings/locks/:lockId', requireAuth, async (req, res, next) => {
  try {
    await bookingService.releaseLock(param(req.params.lockId), req.user!.id);
    res.status(204).send();
  } catch (err) {
    next(err);
  }
});

apiRouter.post('/v1/bookings', requireAuth, async (req, res, next) => {
  try {
    const { lockId, paymentId } = req.body as { lockId: string; paymentId: string };
    const result = await bookingService.confirmBooking(req.user!.id, lockId, paymentId);
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
});

apiRouter.get('/v1/bookings', requireAuth, async (req, res, next) => {
  try {
    const status = req.query.status as 'upcoming' | 'past' | 'cancelled' | undefined;
    const result = await bookingService.listBookings(req.user!.id, status);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

apiRouter.get('/v1/bookings/:bookingId', requireAuth, async (req, res, next) => {
  try {
    const result = await bookingService.getBookingDetail(req.user!.id, param(req.params.bookingId));
    res.json(result);
  } catch (err) {
    next(err);
  }
});

apiRouter.post('/v1/bookings/:bookingId/cancel', requireAuth, async (req, res, next) => {
  try {
    const result = await bookingService.cancelBooking(req.user!.id, param(req.params.bookingId));
    res.json(result);
  } catch (err) {
    next(err);
  }
});

apiRouter.post('/v1/payments/initiate', requireAuth, async (req, res, next) => {
  try {
    const result = await bookingService.initiatePayment(req.user!.id, req.body);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

apiRouter.post('/v1/payments/mock/confirm', requireAuth, async (req, res, next) => {
  try {
    const { paymentId, outcome = 'success' } = req.body as {
      paymentId: string;
      outcome?: 'success' | 'failed';
    };
    const result = await bookingService.mockConfirmPayment(req.user!.id, paymentId, outcome);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

apiRouter.post('/v1/payments/callback/:gateway', async (req, res, next) => {
  try {
    await bookingService.paymentCallback(req.params.gateway, req.body);
    res.json({ acknowledged: true });
  } catch (err) {
    next(err);
  }
});
