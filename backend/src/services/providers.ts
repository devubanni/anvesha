import { env } from "../config/env.js";
import { ApiError } from "../utils/errors.js";

export type IdentityResult =
  | { status: "VERIFIED"; providerRef: string }
  | { status: "REVIEW_REQUIRED"; providerRef: string }
  | { status: "FAILED"; providerRef: string };

export interface VerificationService {
  startIdentityCheck(
    userId: string,
  ): Promise<{ providerRef: string; mode: "MOCK" | "EXTERNAL" }>;
  verifyDevelopmentIdentity(userId: string): Promise<IdentityResult>;
}

export interface PaymentService {
  authorize(
    amountMinor: number,
    currency: string,
    idempotencyKey: string,
  ): Promise<ProviderOperationResult>;
  refund(
    providerRef: string,
    amountMinor: number,
  ): Promise<ProviderOperationResult>;
}

export interface CallingService {
  createActivityCall(matchId: string): Promise<ProviderOperationResult>;
}

export interface MapService {
  approximateArea(areaLabel: string): {
    areaLabel: string;
    mode: "DEVELOPMENT_ONLY" | "EXTERNAL";
  };
}

export interface NotificationService {
  sendInAppNotice(
    userId: string,
    type: string,
  ): Promise<ProviderOperationResult>;
}

export interface AbuseDetectionService {
  reviewSignals(signals: Record<string, boolean | number>): {
    needsReview: boolean;
    signals: string[];
  };
}

export type ProviderOperationResult = {
  providerRef: string;
  status: "NOT_PROCESSED";
  mode: "DEVELOPMENT_ONLY";
  message: string;
};

export class MockVerificationService implements VerificationService {
  constructor(development: boolean) {
    if (!development) {
      throw new Error(
        "MockVerificationService may only be used outside production.",
      );
    }
  }

  async startIdentityCheck(userId: string) {
    return {
      providerRef: `mock-verification-${userId}`,
      mode: "MOCK" as const,
    };
  }

  async verifyDevelopmentIdentity(userId: string): Promise<IdentityResult> {
    return { status: "VERIFIED", providerRef: `mock-result-${userId}` };
  }
}

export class UnconfiguredVerificationService implements VerificationService {
  async startIdentityCheck(): Promise<never> {
    throw new ApiError(
      503,
      "VERIFICATION_PROVIDER_UNAVAILABLE",
      "An identity verification provider is not configured.",
    );
  }

  async verifyDevelopmentIdentity(): Promise<never> {
    throw new ApiError(
      404,
      "NOT_FOUND",
      "The development mock verification endpoint is not available.",
    );
  }
}

export class UnconfiguredPaymentService implements PaymentService {
  async authorize(): Promise<never> {
    throw new ApiError(
      503,
      "PAYMENT_PROVIDER_UNAVAILABLE",
      "A payment provider is not configured; no payment was created.",
    );
  }

  async refund(): Promise<never> {
    throw new ApiError(
      503,
      "PAYMENT_PROVIDER_UNAVAILABLE",
      "A payment provider is not configured; no refund was created.",
    );
  }
}

export class UnconfiguredCallingService implements CallingService {
  async createActivityCall(): Promise<never> {
    throw new ApiError(
      503,
      "CALLING_PROVIDER_UNAVAILABLE",
      "A calling provider is not configured; no call was started.",
    );
  }
}

export class UnconfiguredMapService implements MapService {
  approximateArea(): never {
    throw new ApiError(
      503,
      "MAP_PROVIDER_UNAVAILABLE",
      "A map provider is not configured; no geocoding was performed.",
    );
  }
}

export class MockPaymentService implements PaymentService {
  constructor(development: boolean) {
    if (!development)
      throw new Error("MockPaymentService may only be used in development.");
  }

  async authorize(
    _amountMinor: number,
    _currency: string,
    idempotencyKey: string,
  ): Promise<ProviderOperationResult> {
    return {
      providerRef: `mock-payment-${idempotencyKey}`,
      status: "NOT_PROCESSED",
      mode: "DEVELOPMENT_ONLY",
      message:
        "No money was authorized or moved by the development payment mock.",
    };
  }

  async refund(
    providerRef: string,
    _amountMinor: number,
  ): Promise<ProviderOperationResult> {
    return {
      providerRef: `mock-refund-${providerRef}`,
      status: "NOT_PROCESSED",
      mode: "DEVELOPMENT_ONLY",
      message: "No money was refunded by the development payment mock.",
    };
  }
}

export class MockCallingService implements CallingService {
  constructor(development: boolean) {
    if (!development)
      throw new Error("MockCallingService may only be used in development.");
  }

  async createActivityCall(matchId: string): Promise<ProviderOperationResult> {
    return {
      providerRef: `mock-call-${matchId}`,
      status: "NOT_PROCESSED",
      mode: "DEVELOPMENT_ONLY",
      message:
        "No voice or video call was started by the development calling mock.",
    };
  }
}

export class MockMapService implements MapService {
  constructor(private readonly development: boolean) {
    if (!development)
      throw new Error("MockMapService may only be used in development.");
  }

  approximateArea(areaLabel: string) {
    return {
      areaLabel,
      mode: this.development
        ? ("DEVELOPMENT_ONLY" as const)
        : ("EXTERNAL" as const),
    };
  }
}

export class MockNotificationService implements NotificationService {
  constructor(development: boolean) {
    if (!development)
      throw new Error(
        "MockNotificationService may only be used in development.",
      );
  }

  async sendInAppNotice(
    userId: string,
    type: string,
  ): Promise<ProviderOperationResult> {
    return {
      providerRef: `mock-notice-${userId}-${type}`,
      status: "NOT_PROCESSED",
      mode: "DEVELOPMENT_ONLY",
      message:
        "No email, SMS, or push notification was delivered by the development mock.",
    };
  }
}

export class SignalAbuseDetectionService implements AbuseDetectionService {
  reviewSignals(signals: Record<string, boolean | number>) {
    const flagged = Object.entries(signals)
      .filter(
        ([, value]) =>
          value === true || (typeof value === "number" && value >= 3),
      )
      .map(([name]) => name);
    return { needsReview: flagged.length > 0, signals: flagged };
  }
}

export const verificationService: VerificationService =
  env.VERIFICATION_PROVIDER === "mock" && env.NODE_ENV === "development"
    ? new MockVerificationService(true)
    : new UnconfiguredVerificationService();
export const paymentService: PaymentService =
  env.PAYMENT_PROVIDER === "mock" && env.NODE_ENV === "development"
    ? new MockPaymentService(true)
    : new UnconfiguredPaymentService();
export const callingService: CallingService =
  env.CALLING_PROVIDER === "mock" && env.NODE_ENV === "development"
    ? new MockCallingService(true)
    : new UnconfiguredCallingService();
export const mapService: MapService =
  env.MAP_PROVIDER === "mock" && env.NODE_ENV === "development"
    ? new MockMapService(true)
    : new UnconfiguredMapService();
export const notificationService: NotificationService =
  env.NODE_ENV === "development"
    ? new MockNotificationService(true)
    : {
        async sendInAppNotice(): Promise<never> {
          throw new ApiError(
            503,
            "NOTIFICATION_PROVIDER_UNAVAILABLE",
            "A notification provider is not configured.",
          );
        },
      };
export const abuseDetectionService: AbuseDetectionService =
  new SignalAbuseDetectionService();
