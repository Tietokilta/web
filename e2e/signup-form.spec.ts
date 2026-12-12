import { expect, test } from "@playwright/test";
import * as fc from "fast-check";
import {
  parseSignupForm,
  signupUpdate,
} from "../apps/web/src/lib/api/external/ilmomasiina/signup-form";

function signupForm() {
  const form = new FormData();
  form.set("signupId", "signup");
  form.set("signupEditToken", "edit-token");
  return form;
}

function update(form: FormData, language: "fi" | "en" = "fi") {
  const parsed = parseSignupForm(form);
  if (!parsed.success) throw parsed.error;
  return signupUpdate(parsed.data.fields, language, [
    { id: "snacks", type: "checkbox" },
    { id: "allergies", type: "checkbox" },
    { id: "drink", type: "select" },
    { id: "note", type: "textarea" },
    { id: "guests", type: "number" },
  ]);
}

test("checkbox answers use arrays and omit cleared selections", () => {
  const choices = [[], ["Omena"], ["Päärynä"], ["Omena", "Päärynä"]];
  for (const initial of choices) {
    for (const edited of choices) {
      const form = signupForm();
      for (const selection of [initial, edited]) {
        form.delete("snacks");
        for (const value of selection) form.append("snacks", value);
        const { answers } = update(form);
        if (selection.length === 0) {
          expect(answers).toEqual([]);
        } else {
          expect(answers).toEqual([
            { questionId: "snacks", answer: expect.arrayContaining(selection) },
          ]);
          expect(answers?.[0].answer).toHaveLength(selection.length);
        }
      }
    }
  }
});

test("signup updates preserve answers and exclude credentials, files and React metadata", () => {
  const text = fc.string({
    unit: fc.constantFrom("ä", "あ", "🦊", "&", "'", "+", "a", " ", "\n"),
    maxLength: 40,
  });
  fc.assert(
    fc.property(
      fc.record({
        language: fc.constantFrom("fi" as const, "en" as const),
        namePublic: fc.boolean(),
        note: fc.oneof(
          text,
          text.map((value) => "$ACTION_" + value),
        ),
        drink: fc.constantFrom("Kahvi", "Tea", "$ACTION_ID_test"),
        guests: fc.integer({ min: 0, max: 9999 }).map(String),
      }),
      ({ language, namePublic, note, drink, guests }) => {
        const form = signupForm();
        form.set("firstName", "Test");
        form.set("lastName", "User");
        form.set("email", "test@example.com");
        if (namePublic) form.set("namePublic", "on");
        form.set("$ACTION_ID_test", "metadata");
        form.set("file", new Blob(["ignored"]));
        form.set("note", note);
        form.set("drink", drink);
        form.set("guests", guests);
        expect(update(form, language)).toEqual({
          language,
          namePublic,
          firstName: "Test",
          lastName: "User",
          email: "test@example.com",
          answers: [
            { questionId: "note", answer: note },
            { questionId: "drink", answer: drink },
            { questionId: "guests", answer: guests },
          ],
        });
      },
    ),
    { seed: 1066, numRuns: 250 },
  );
});

test("repeated fields stay grouped by question ID", () => {
  const form = signupForm();
  form.append("snacks", "Omena");
  form.append("allergies", "Pähkinät");
  form.append("snacks", "Päärynä");
  expect(update(form).answers).toEqual([
    {
      questionId: "snacks",
      answer: expect.arrayContaining(["Omena", "Päärynä"]),
    },
    { questionId: "allergies", answer: ["Pähkinät"] },
  ]);
});

test("invalid email and missing edit token remain field errors", () => {
  const form = signupForm();
  form.delete("signupEditToken");
  form.set("email", "invalid");
  const parsed = parseSignupForm(form);
  expect(parsed.error?.flatten().fieldErrors).toMatchObject({
    email: expect.any(Array),
    signupEditToken: expect.any(Array),
  });
});
