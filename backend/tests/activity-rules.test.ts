import { describe, expect, it } from "vitest";
import {
  assertAccountEligibleToCreateActivity,
  assertActivityCapacity,
  assertActivityDescriptionAllowed,
  assertParticipantEligible,
} from "../src/services/activity-rules.js";

describe("activity rules", () => {
  it("allows age-eligible accounts to create activities before identity review", () => {
    expect(() =>
      assertAccountEligibleToCreateActivity({
        status: "EMAIL_VERIFIED",
        dateOfBirth: new Date("1990-01-01"),
      }),
    ).not.toThrow();
  });

  it("rejects participants who have not completed identity verification", () => {
    expect(() =>
      assertParticipantEligible({
        status: "EMAIL_VERIFIED",
        dateOfBirth: new Date("1990-01-01"),
        identityStatus: "PENDING",
      }),
    ).toThrowError(/identity verification/i);
  });

  it("applies the configured age-of-majority rule", () => {
    const birthDate = new Date();
    birthDate.setFullYear(birthDate.getFullYear() - 17);
    expect(() =>
      assertParticipantEligible({
        status: "IDENTITY_VERIFIED",
        dateOfBirth: birthDate,
        identityStatus: "VERIFIED",
      }),
    ).toThrowError(/age policy/i);
  });

  it("stops requests when capacity is reached", () => {
    expect(() => assertActivityCapacity(8, 8)).toThrowError(
      /no longer accepting/i,
    );
    expect(() => assertActivityCapacity(7, 8)).not.toThrow();
  });

  it("rejects prohibited activity descriptions", () => {
    expect(() =>
      assertActivityDescriptionAllowed(
        "Weekend walk",
        "Offering escort services",
      ),
    ).toThrowError(/Activity Policy/i);
    expect(() =>
      assertActivityDescriptionAllowed(
        "Community walk",
        "An accessible neighborhood walk and coffee stop",
      ),
    ).not.toThrow();
  });
});
