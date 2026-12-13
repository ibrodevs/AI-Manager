export type IdentityChannels = { email: boolean; sms: boolean; google: boolean; unavailable?: boolean };
export type IdentityProfile = {
  name: string;
  email: string;
  phone: string;
  emailVerified: boolean;
  phoneVerified: boolean;
  locale: string;
  notifications: boolean;
  hasPhoto: boolean;
  mfaRequired?: boolean;
  mfaEnabled: boolean;
};
