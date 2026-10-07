import { describe, expect, it } from "vitest";
import {
  decryptSensitiveValue,
  encryptSensitiveValue,
} from "../src/utils/crypto.js";
import {
  MockCallingService,
  MockMapService,
  MockPaymentService,
  UnconfiguredMapService,
  MockVerificationService,
} from "../src/services/providers.js";

describe("sensitive data and development adapters", () => {
  it("encrypts and decrypts sensitive values without retaining plaintext", () => {
    const phone = "+15551234567";
    const ciphertext = encryptSensitiveValue(phone);
    expect(ciphertext).not.toContain(phone);
    expect(decryptSensitiveValue(ciphertext)).toBe(phone);
  });

  it("labels mock verification as simulated development behavior", async () => {
    const result = await new MockVerificationService(
      true,
    ).verifyDevelopmentIdentity("sample-user");
    expect(result.status).toBe("VERIFIED");
    expect(result.providerRef).toContain("mock-result");
    expect(() => new MockVerificationService(false)).toThrow(
      /outside production/i,
    );
  });

  it("does not claim that mock payments or calls were processed", async () => {
    const payment = await new MockPaymentService(true).authorize(
      500,
      "INR",
      "test-key",
    );
    const call = await new MockCallingService(true).createActivityCall(
      "sample-match",
    );
    expect(payment.status).toBe("NOT_PROCESSED");
    expect(call.status).toBe("NOT_PROCESSED");
  });

  it("labels approximate map behavior as development-only and fails when unconfigured", () => {
    expect(
      new MockMapService(true).approximateArea("Central district").mode,
    ).toBe("DEVELOPMENT_ONLY");
    expect(() =>
      new UnconfiguredMapService().approximateArea("Central district"),
    ).toThrow(/not configured/i);
  });
});
