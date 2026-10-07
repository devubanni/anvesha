import { env } from "../config/env.js";
import { ApiError } from "../utils/errors.js";

export function assertParticipantEligible(input: {
  status: string;
  dateOfBirth: Date | null;
  identityStatus: string | undefined;
  identityVerifiedAt?: Date | null;
  identityExpiresAt?: Date | null;
}) {
  assertAccountEligibleToCreateActivity(input);
  if (
    input.identityStatus !== "VERIFIED" ||
    input.identityVerifiedAt == null ||
    input.identityVerifiedAt > new Date() ||
    (input.identityExpiresAt != null &&
      input.identityExpiresAt <= new Date()) ||
    !["IDENTITY_VERIFIED", "ACTIVE"].includes(input.status)
  ) {
    throw new ApiError(
      403,
      "IDENTITY_VERIFICATION_REQUIRED",
      "Complete identity verification before participating in real-world activities.",
    );
  }
}

export function assertAccountEligibleToCreateActivity(input: {
  status: string;
  dateOfBirth: Date | null;
}) {
  const latestEligibleBirth = new Date();
  latestEligibleBirth.setFullYear(
    latestEligibleBirth.getFullYear() - env.AGE_OF_MAJORITY,
  );
  if (!input.dateOfBirth || input.dateOfBirth > latestEligibleBirth) {
    throw new ApiError(
      403,
      "AGE_REQUIREMENT_NOT_MET",
      "This account is not eligible under the configured age policy.",
    );
  }
  if (input.status === "SUSPENDED") {
    throw new ApiError(
      403,
      "ACCOUNT_SUSPENDED",
      "This account cannot participate.",
    );
  }
}

export function assertActivityCapacity(current: number, maximum: number) {
  if (current >= maximum) {
    throw new ApiError(
      409,
      "ACTIVITY_FULL",
      "This activity is no longer accepting participants.",
    );
  }
}

const prohibitedActivityPattern =
  /\b(escort(?:ing)?|prostitut(?:ion|e)|sexual services?|sex work|human trafficking|controlled substances?|weapon sales?|drug sales?|dangerous challenge|minor(?:s)? for hire)\b/i;

export function assertActivityDescriptionAllowed(
  title: string,
  description: string,
) {
  if (prohibitedActivityPattern.test(`${title}\n${description}`)) {
    throw new ApiError(
      422,
      "PROHIBITED_ACTIVITY",
      "This activity may violate the Activity Policy and cannot be published.",
    );
  }
}
