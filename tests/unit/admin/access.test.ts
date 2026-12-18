import { describe, expect, it } from "vitest";
import { accessOf } from "@/lib/admin/access";

/*
 * The app's side of the firm's sign-in rule (docs/admin-v2-plan.md E2, E3): the token's
 * level and admin_me's answer give the screen. The database's side of every case is in
 * tests/db/team-settings.test.ts; here, each case's answer as the database gives it, and
 * the app's state for it.
 */

const U = crypto.randomUUID();
const allowed = (role: "owner" | "staff", hasFactor: boolean, policy: "required" | "optional") => ({
  allowed: true,
  role,
  name: role === "owner" ? "Owner One" : "Staff One",
  has_factor: hasFactor,
  policy,
});
const refused = (hasFactor: boolean) => ({ allowed: false, has_factor: hasFactor });
const staff = (role: "owner" | "staff", aal: "aal1" | "aal2", hasFactor: boolean, policy: "required" | "optional") => ({
  state: "staff",
  userId: U,
  role,
  name: role === "owner" ? "Owner One" : "Staff One",
  email: "",
  codeAt: aal === "aal2" ? 100 : null,
  aal,
  hasFactor,
  policy,
});

describe("E3: each case, the app's state", () => {
  it("1. Required, staff with an authenticator, aal1: refused by the database; the app asks for the code", () => {
    expect(accessOf(U, "aal1", refused(true), null)).toEqual({ state: "needs-code", userId: U });
  });
  it("2. Required, staff with an authenticator, aal2: in", () => {
    expect(accessOf(U, "aal2", allowed("staff", true, "required"), 100)).toEqual(
      staff("staff", "aal2", true, "required"),
    );
  });
  it("3. Required, staff without one, aal1: refused; the app shows the set-up", () => {
    expect(accessOf(U, "aal1", refused(false), null)).toEqual({ state: "needs-enrol", userId: U });
  });
  it("4. Optional, staff with an authenticator, aal1: refused; the code", () => {
    expect(accessOf(U, "aal1", refused(true), null)).toEqual({ state: "needs-code", userId: U });
  });
  it("5. Optional, staff with an authenticator, aal2: in", () => {
    expect(accessOf(U, "aal2", allowed("staff", true, "optional"), 100)).toEqual(
      staff("staff", "aal2", true, "optional"),
    );
  });
  it("6. Optional, staff without one, aal1: in on the password alone (the nudge to set one up shows)", () => {
    expect(accessOf(U, "aal1", allowed("staff", false, "optional"), 100)).toEqual(
      staff("staff", "aal1", false, "optional"),
    );
  });
  it("7. Optional, owner without one, aal1: refused; the set-up (and never in, whatever the database said)", () => {
    expect(accessOf(U, "aal1", refused(false), null)).toEqual({ state: "needs-enrol", userId: U });
    expect(accessOf(U, "aal1", allowed("owner", false, "optional"), null)).toEqual({ state: "needs-enrol", userId: U });
  });
  it("8. Optional, owner with one, aal1: refused; the code", () => {
    expect(accessOf(U, "aal1", refused(true), null)).toEqual({ state: "needs-code", userId: U });
    expect(accessOf(U, "aal1", allowed("owner", true, "optional"), null)).toEqual({ state: "needs-code", userId: U });
  });
  it("9. An owner at aal2, under either policy: in", () => {
    for (const policy of ["required", "optional"] as const) {
      expect(accessOf(U, "aal2", allowed("owner", true, policy), 100)).toEqual(staff("owner", "aal2", true, policy));
    }
  });
  it("10. Optional to Required while case 6 is signed in: the next answer is refused; the set-up", () => {
    expect(accessOf(U, "aal1", allowed("staff", false, "optional"), null).state).toBe("staff");
    expect(accessOf(U, "aal1", refused(false), null)).toEqual({ state: "needs-enrol", userId: U });
  });
  it("11. Only an unverified (half-finished) authenticator counts as none: as case 6", () => {
    // The database answers has_factor: false for an unverified factor (tests/db).
    expect(accessOf(U, "aal1", allowed("staff", false, "optional"), null).state).toBe("staff");
  });
});

describe("the password alone is accepted only in case 6, whatever the database says", () => {
  it("aal1 with an answer for staff WITH an authenticator, or under Required: the code or the set-up", () => {
    expect(accessOf(U, "aal1", allowed("staff", true, "optional"), null).state).toBe("needs-code");
    expect(accessOf(U, "aal1", allowed("staff", false, "required"), null).state).toBe("needs-enrol");
    expect(accessOf(U, "aal1", allowed("staff", true, "required"), null).state).toBe("needs-code");
  });
  it("aal2 refused by the database: no access (signed out), as before Stage 5", () => {
    expect(accessOf(U, "aal2", refused(true), 100)).toEqual({ state: "no-access", userId: U });
    expect(accessOf(U, "aal2", null, 100)).toEqual({ state: "no-access", userId: U });
  });
});
