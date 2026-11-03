import {
  createParamDecorator,
  ExecutionContext,
  SetMetadata,
} from '@nestjs/common';

// ---------- Metadata keys ----------
export const IS_PUBLIC_KEY = 'isPublic';
export const PERMISSIONS_KEY = 'requiredPermissions';
export const FEATURES_KEY = 'requiredFeatures';
export const TENANT_STATUSES_KEY = 'allowedTenantStatuses';
export const SUBSCRIPTION_STATUSES_KEY = 'allowedSubscriptionStatuses';
export const RESPONSE_MESSAGE_KEY = 'response_message';

// ---------- Decorators ----------
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);

export const RequirePermissions = (...permissions: string[]) =>
  SetMetadata(PERMISSIONS_KEY, permissions);

export const RequireFeature = (...features: string[]) =>
  SetMetadata(FEATURES_KEY, features);

export const AllowTenantStatuses = (...statuses: string[]) =>
  SetMetadata(TENANT_STATUSES_KEY, statuses);

export const AllowSubscriptionStatuses = (...statuses: string[]) =>
  SetMetadata(SUBSCRIPTION_STATUSES_KEY, statuses);

export const ResponseMessage = (message: string) =>
  SetMetadata(RESPONSE_MESSAGE_KEY, message);

// ---------- Current context ----------
export interface RequestContextUser {
  userId: string;
  tenantId: string;
  isOwner: boolean;
  email?: string | null;
  mobile?: string | null;
}

export const CurrentUser = createParamDecorator(
  (_: unknown, ctx: ExecutionContext): RequestContextUser => {
    const req = ctx.switchToHttp().getRequest();
    return req.user;
  },
);
