/** @jest-environment node */

import { loginFormSchema, registerFormSchema } from "../lib/auth-schemas";

describe("loginFormSchema", () => {
  it("accepts valid email and password", () => {
    const r = loginFormSchema.safeParse({ email: "a@b.co", password: "secret" });
    expect(r.success).toBe(true);
  });

  it("rejects empty email", () => {
    const r = loginFormSchema.safeParse({ email: "", password: "x" });
    expect(r.success).toBe(false);
  });

  it("rejects invalid email shape", () => {
    const r = loginFormSchema.safeParse({ email: "not-an-email", password: "x" });
    expect(r.success).toBe(false);
  });
});

describe("registerFormSchema", () => {
  it("requires password length >= 8", () => {
    const r = registerFormSchema.safeParse({
      email: "u@example.com",
      password: "short",
      full_name: "",
    });
    expect(r.success).toBe(false);
  });

  it("accepts 8+ char password", () => {
    const r = registerFormSchema.safeParse({
      email: "u@example.com",
      password: "12345678",
      full_name: "User",
    });
    expect(r.success).toBe(true);
  });
});
