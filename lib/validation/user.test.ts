import { describe, expect, it } from "vitest";
import { fieldErrors } from "@/lib/validation/form";
import { editUserSchema, newUserSchema, usernameText } from "@/lib/validation/user";

const input = {
  name: " Teszt Elek ",
  username: " Teszt.Elek ",
  password: "titkos123",
  active: "on",
  teamId: "",
};

describe("user form validation", () => {
  it("normalises the name and username", () => {
    expect(newUserSchema.parse(input)).toMatchObject({ name: "Teszt Elek", username: "teszt.elek", active: true });
  });

  it("reads an unticked checkbox as inactive", () => {
    expect(newUserSchema.parse({ ...input, active: "" }).active).toBe(false);
  });

  it("reads an empty team as no team", () => {
    expect(newUserSchema.parse(input).teamId).toBeNull();
    expect(newUserSchema.parse({ ...input, teamId: "team-1" }).teamId).toBe("team-1");
  });

  it("rejects bad usernames and short passwords", () => {
    const result = newUserSchema.safeParse({ ...input, username: "a b", password: "short" });
    expect(result.success).toBe(false);
    if (!result.success) expect(Object.keys(fieldErrors(result.error)).sort()).toEqual(["password", "username"]);
  });

  it("keeps the password when it is left empty on edit", () => {
    expect(editUserSchema.parse({ ...input, password: "" }).password).toBeNull();
    expect(editUserSchema.parse(input).password).toBe("titkos123");
    expect(editUserSchema.safeParse({ ...input, password: "short" }).success).toBe(false);
  });
});

describe("the user name at sign-in", () => {
  it("is read as it is stored, whatever letters it is typed with", () => {
    const stored = newUserSchema.shape.username.parse("Bela.Teszt");
    for (const typed of ["bela.teszt", "Bela.Teszt", " BELA.TESZT "]) expect(usernameText.parse(typed)).toBe(stored);
  });
});
