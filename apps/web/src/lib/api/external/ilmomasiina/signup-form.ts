import {
  QuestionType,
  type SignupUpdateBody,
} from "@tietokilta/ilmomasiina-models";
import * as z from "zod";

const saveSignUpSchema = z
  .object({
    signupId: z.string(),
    signupEditToken: z.string(),
    firstName: z.string().optional(),
    lastName: z.string().optional(),
    namePublic: z.literal("on").optional(),
    email: z.email().optional(),
  })
  .and(z.record(z.string(), z.string().or(z.string().array())))
  .transform(({ signupId, signupEditToken, ...fields }) => ({
    signupId,
    signupEditToken,
    fields,
  }));

export function parseSignupForm(formData: FormData) {
  const fields: Record<string, string | string[]> = Object.create(null);
  for (const [key, value] of formData) {
    if (typeof value !== "string" || key.startsWith("$ACTION_")) continue;
    const previous = fields[key];
    fields[key] = previous === undefined ? value : [value].concat(previous);
  }
  return saveSignUpSchema.safeParse(fields);
}

export function signupUpdate(
  fields: z.infer<typeof saveSignUpSchema>["fields"],
  language: SignupUpdateBody["language"],
  questions: readonly { id: string; type: `${QuestionType}` }[] = [],
): SignupUpdateBody {
  const { firstName, lastName, email, namePublic, ...answers } = fields;
  const checkboxes = new Set(
    questions.filter((q) => q.type === "checkbox").map((q) => q.id),
  );
  return {
    answers: Object.entries(answers).map(([questionId, answer]) => ({
      questionId,
      answer:
        checkboxes.has(questionId) && !Array.isArray(answer)
          ? [answer]
          : answer,
    })),
    language,
    firstName,
    lastName,
    email,
    namePublic: namePublic === "on",
  };
}
