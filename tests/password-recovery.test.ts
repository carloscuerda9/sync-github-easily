import { describe, expect, test } from "bun:test";
import { validateRecoveryPassword } from "../src/lib/password-recovery";

describe("recovery password validation", () => {
  test("rejects passwords below the existing six-character minimum", () => {
    expect(validateRecoveryPassword("abcde", "abcde")).not.toBeNull();
    expect(validateRecoveryPassword("abcdef", "abcdef")).toBeNull();
  });
  test("rejects mismatched confirmation", () => {
    expect(validateRecoveryPassword("abcdef", "abcdeg")).not.toBeNull();
  });
});