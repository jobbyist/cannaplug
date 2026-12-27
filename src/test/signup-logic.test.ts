import { describe, expect, it } from "vitest";
import {
  idNumberProblem,
  normaliseIdNumber,
  phoneProblem,
  referralProblem,
  saIdChecksumOk,
  signupMetadata,
  signupProblem,
  storeFromSearch,
  type SignupFields,
} from "@/lib/signup-logic";

const good: SignupFields = {
  firstName: "Rae",
  lastName: "Hearsal",
  email: "rae@example.com",
  phone: "082 123 4567",
  dob: "1990-01-01",
  idNumber: "AB123456",
  referral: "",
  username: "rae_h",
};

describe("sign-up rules", () => {
  it("accepts a complete form", () => expect(signupProblem(good, null)).toBeNull());

  it.each([
    ["firstName", ""],
    ["lastName", " "],
    ["email", "nope"],
    ["phone", ""],
    ["idNumber", ""],
    ["username", "ab"],
    ["username", "has space"],
    ["username", "admin"],
  ] as const)("requires %s", (key, value) => {
    expect(signupProblem({ ...good, [key]: value }, null)).not.toBeNull();
  });

  it("the username is optional, but a bad one is still refused", () => {
    expect(signupProblem({ ...good, username: "" }, null)).toBeNull();
    expect(signupProblem({ ...good, username: "   " }, null)).toBeNull();
    expect("username" in signupMetadata({ ...good, username: "" })).toBe(false);
    expect(signupMetadata({ ...good, username: " Rae_H " })).toMatchObject({ username: "rae_h" });
  });

  it("passes on a date-of-birth problem", () => {
    expect(signupProblem(good, "You must be 18 or older.")).toBe("You must be 18 or older.");
  });

  it("checks SA ID checksum and birth date", () => {
    expect(saIdChecksumOk("8001015009087")).toBe(true);
    expect(idNumberProblem("8001015009087", "1980-01-01")).toBeNull();
    expect(idNumberProblem("8001015009087", "1981-01-01")).toMatch(/don't match/);
    expect(idNumberProblem("8001015009088", "1980-01-01")).toMatch(/doesn't look right/);
  });

  it("accepts passports and rejects junk", () => {
    expect(idNumberProblem("ab 123-456", "1990-01-01")).toBeNull();
    expect(idNumberProblem("12", "1990-01-01")).not.toBeNull();
    expect(normaliseIdNumber(" ab-12 3456 ")).toBe("AB123456");
  });

  it("validates phone and optional referral", () => {
    expect(phoneProblem("+27 82 123 4567")).toBeNull();
    expect(phoneProblem("abc")).not.toBeNull();
    expect(referralProblem("")).toBeNull();
    expect(referralProblem("friend-1")).toBeNull();
    expect(referralProblem("friend_1")).toBeNull(); // a username can contain an underscore
    expect(referralProblem("a!")).not.toBeNull();
  });

  it("builds metadata with a normalised ID and optional referral", () => {
    const m = signupMetadata({
      ...good,
      idNumber: "ab 123456",
      referral: " friend1 ",
      username: " Rae_H ",
    });
    expect(m).toMatchObject({
      full_name: "Rae Hearsal",
      first_name: "Rae",
      last_name: "Hearsal",
      id_number: "AB123456",
      referral_code: "FRIEND1",
      username: "rae_h",
    });
    expect("referral_code" in signupMetadata(good)).toBe(false);
  });
});

describe("the store a member joins at", () => {
  it("goes into the sign-up data only when one was chosen", () => {
    expect(signupMetadata({ ...good, store: "mamelodi" }).signup_store).toBe("mamelodi");
    expect(signupMetadata(good)).not.toHaveProperty("signup_store");
    expect(signupMetadata({ ...good, store: "" })).not.toHaveProperty("signup_store");
  });
  it.each([
    ["?store=Mamelodi", "mamelodi"],
    ["?mode=signup&store=pta-central", "pta-central"],
    ["?store=<script>", ""],
    ["", ""],
  ])("reads %s as %s", (search, code) => expect(storeFromSearch(search)).toBe(code));
});
