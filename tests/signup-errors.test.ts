import { describe, expect, it } from "vitest";
import { signupErrorMessage } from "../src/lib/signup-errors";

const ctx = { creatingClub: false, clubCode: "0D233C" };

describe("signupErrorMessage", () => {
  it("explains a common password instead of blaming its length", () => {
    const msg = signupErrorMessage("Password is known to be weak and easy to guess, please choose a different one.", ctx);
    expect(msg).toContain("fácil de adivinar");
    expect(msg).not.toContain("6 caracteres");
  });

  it("asks for six characters when the password is too short", () => {
    expect(signupErrorMessage("Password should be at least 6 characters.", ctx)).toContain("al menos 6 caracteres");
  });

  it("sends an already registered email to sign in", () => {
    expect(signupErrorMessage("User already registered", ctx)).toContain("ya está registrado");
  });

  it("names the club code when the account cannot be saved", () => {
    expect(signupErrorMessage("Database error saving new user", ctx)).toContain("0D233C");
  });
});
