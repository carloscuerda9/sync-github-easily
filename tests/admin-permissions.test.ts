import { describe, expect, it } from "vitest";
import { canDeleteAccount } from "../src/lib/admin-permissions";

describe("protección de cuentas con administración compartida", () => {
  it("ningún administrador puede eliminar a otra cuenta propietaria", () => {
    expect(canDeleteAccount("carlos", "wefixyouftp", true)).toBe(false);
    expect(canDeleteAccount("wefixyouftp", "carlos", true)).toBe(false);
  });
  it("nadie puede eliminar su propia cuenta", () => {
    expect(canDeleteAccount("wefixyouftp", "wefixyouftp", false)).toBe(false);
  });
  it("permite eliminar otra cuenta que no sea propietaria", () => {
    expect(canDeleteAccount("wefixyouftp", "jugador", false)).toBe(true);
  });
});