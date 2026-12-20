import { describe, expect, test } from "bun:test";
import { recoveryErrorMessage, validateRecoveryPassword } from "../src/lib/password-recovery";

describe("recovery password validation", () => {
  test("rejects passwords below the existing six-character minimum", () => {
    expect(validateRecoveryPassword("abcde", "abcde")).not.toBeNull();
    expect(validateRecoveryPassword("abcdef", "abcdef")).toBeNull();
  });
  test("rejects mismatched confirmation", () => {
    expect(validateRecoveryPassword("abcdef", "abcdeg")).not.toBeNull();
  });
  test("explains a common password and a repeated one differently", () => {
    expect(recoveryErrorMessage("Password is known to be weak and easy to guess, please choose a different one.")).toContain("fácil de adivinar");
    expect(recoveryErrorMessage("New password should be different from the old password.")).toContain("distinta de la anterior");
  });
});
