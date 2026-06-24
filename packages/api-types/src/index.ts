export type { paths, components, operations } from './generated.js';

export type ApiSchemas = import('./generated.js').components['schemas'];

export type RegisterRequest = ApiSchemas['RegisterRequest'];
export type UserResponse = ApiSchemas['UserResponse'];
export type TokenResponse = ApiSchemas['TokenResponse'];
export type PropertySummary = ApiSchemas['PropertySummary'];
export type PropertyDetail = ApiSchemas['PropertyDetail'];
export type FloorPlan = ApiSchemas['FloorPlan'];
export type RoomStatus = ApiSchemas['RoomStatus'];
export type LockRequest = ApiSchemas['LockRequest'];
export type LockResponse = ApiSchemas['LockResponse'];
export type PaymentInitiateRequest = ApiSchemas['PaymentInitiateRequest'];
export type PaymentInitiateResponse = ApiSchemas['PaymentInitiateResponse'];
export type BookingResponse = ApiSchemas['BookingResponse'];
export type BookingSummary = ApiSchemas['BookingSummary'];
export type BookingDetail = ApiSchemas['BookingDetail'];
export type CancellationResponse = ApiSchemas['CancellationResponse'];
export type MeResponse = ApiSchemas['MeResponse'];
export type MerchantApplyRequest = ApiSchemas['MerchantApplyRequest'];
export type MerchantVerificationResponse = ApiSchemas['MerchantVerificationResponse'];
export type MerchantDashboard = ApiSchemas['MerchantDashboard'];
export type MerchantPropertySummary = ApiSchemas['MerchantPropertySummary'];
export type MerchantPropertyDetail = ApiSchemas['MerchantPropertyDetail'];
export type MerchantPropertyInput = ApiSchemas['MerchantPropertyInput'];
export type FloorPlanUpsertRequest = ApiSchemas['FloorPlanUpsertRequest'];
export type MerchantBookingRow = ApiSchemas['MerchantBookingRow'];
export type AdminVerificationRow = ApiSchemas['AdminVerificationRow'];
