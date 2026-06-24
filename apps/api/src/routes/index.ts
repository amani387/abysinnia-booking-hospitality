import { Router } from 'express';
import { param } from '../lib/params.js';
import type { RegisterRequest } from '@ethiopia-booking/api-types';
import { requireAuth } from '../middleware/auth.js';
import * as bookingService from '../services/bookingService.js';
import * as merchantService from '../services/merchantService.js';

export const apiRouter = Router();

apiRouter.post('/v1/auth/register', async (req, res, next) => {
  try {
    const result = await bookingService.registerUser(req.body as RegisterRequest);
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
});

apiRouter.post('/v1/auth/login', async (req, res, next) => {
  try {
    const { email, password } = req.body as { email: string; password: string };
    const result = await bookingService.loginUser(email, password);
    res.json(result);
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
    const result = await merchantService.applyMerchant(req.user!.id, req.body);
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
});

apiRouter.get('/v1/merchant/verification', requireAuth, async (req, res, next) => {
  try {
    const result = await merchantService.getVerificationForUser(req.user!.id);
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
    const filter = req.query.filter as 'all' | 'live' | 'draft' | 'pending' | undefined;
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

apiRouter.get('/v1/admin/verifications', requireAuth, async (req, res, next) => {
  try {
    const status = (req.query.status as 'pending' | 'approved' | 'rejected') ?? 'pending';
    const result = await merchantService.listAdminVerifications(req.user!.id, status);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

apiRouter.post('/v1/admin/verifications/:verificationId/approve', requireAuth, async (req, res, next) => {
  try {
    const result = await merchantService.approveVerification(req.user!.id, param(req.params.verificationId));
    res.json(result);
  } catch (err) {
    next(err);
  }
});

apiRouter.post('/v1/admin/verifications/:verificationId/reject', requireAuth, async (req, res, next) => {
  try {
    const { reason } = req.body as { reason?: string };
    const result = await merchantService.rejectVerification(req.user!.id, param(req.params.verificationId), reason);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

apiRouter.get('/v1/admin/properties', requireAuth, async (req, res, next) => {
  try {
    const result = await merchantService.listPendingProperties(req.user!.id);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

apiRouter.post('/v1/admin/properties/:propertyId/approve', requireAuth, async (req, res, next) => {
  try {
    const result = await merchantService.approveProperty(req.user!.id, param(req.params.propertyId));
    res.json(result);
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
