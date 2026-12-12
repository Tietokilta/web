"use client";

import { type SignupCreateResponse } from "@tietokilta/ilmomasiina-models";
import { useRouter } from "next/navigation";
import * as z from "zod";
import { useLocale, useTranslations } from "@locales/client";
import { baseUrl, deleteSignUp, getSignup, patchSignUp, startPayment } from ".";
import { parseSignupForm, signupUpdate } from "./signup-form";

export function useSignUp() {
  const router = useRouter();
  const locale = useLocale();

  async function signUp(formData: FormData): Promise<void> {
    const quotaId = formData.get("quotaId");
    if (!quotaId) {
      return;
    }
    const response = await fetch(`${baseUrl}/api/signups`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ quotaId }),
    });

    if (!response.ok) {
      return;
    }

    const data = (await response.json()) as SignupCreateResponse;

    if ("statusCode" in data) {
      return;
    }

    router.push(`/${locale}/signups/${data.id}/${data.editToken}`);
  }

  return {
    signUp,
  };
}

export function useSaveSignUpAction() {
  const router = useRouter();
  const locale = useLocale();
  const t = useTranslations("errors");

  async function saveSignUpAction(
    currentState: unknown,
    formData: FormData,
  ): Promise<{
    success?: true;
    errors?: Partial<Record<string, string[]>>;
  } | null> {
    const data = parseSignupForm(formData);

    if (!data.success) {
      return {
        // TODO: i18n for zod validation errors
        errors: data.error.flatten().fieldErrors,
      };
    }

    const { signupId, signupEditToken } = data.data;
    const signupResult = await getSignup(signupId, signupEditToken, locale);
    const updatedSignupResult = await patchSignUp(
      signupId,
      signupEditToken,
      signupUpdate(
        data.data.fields,
        locale,
        signupResult.data?.event.questions,
      ),
    );

    if (!updatedSignupResult.ok) {
      if (updatedSignupResult.error === "ilmomasiina-validation-failed") {
        const originalErrors = updatedSignupResult.originalError?.errors;

        const fieldErrors: Record<string, string[]> = Object.fromEntries(
          [
            originalErrors?.email
              ? ["email", [t(`ilmo.fieldError.${originalErrors.email}`)]]
              : null,
            originalErrors?.firstName
              ? [
                  "firstName",
                  [t(`ilmo.fieldError.${originalErrors.firstName}`)],
                ]
              : null,
            originalErrors?.lastName
              ? ["lastName", [t(`ilmo.fieldError.${originalErrors.lastName}`)]]
              : null,
            ...Object.entries(originalErrors?.answers ?? {}).map(
              ([questionId, error]) => [
                questionId,
                [t(`ilmo.fieldError.${error}`)],
              ],
            ),
          ].filter((entry): entry is [string, string[]] => entry !== null),
        );

        return {
          errors: {
            _form: [
              updatedSignupResult.originalError?.code
                ? t(`ilmo.code.${updatedSignupResult.originalError.code}`)
                : t(updatedSignupResult.error),
            ].filter((x): x is string => !!x),
            ...fieldErrors,
          },
        };
      }

      return {
        errors: {
          _form: [t(updatedSignupResult.error)],
        },
      };
    }

    router.refresh();
    return {
      success: true,
    };
  }

  return {
    saveSignUpAction,
  };
}

const deleteSignUpSchema = z.object({
  signupId: z.string(),
  signupEditToken: z.string(),
});

export function useDeleteSignUpAction() {
  const router = useRouter();

  const locale = useLocale();
  const tp = useTranslations("ilmomasiina.path");

  async function deleteSignUpAction(formData: FormData): Promise<void> {
    const data = deleteSignUpSchema.safeParse(
      Object.fromEntries(formData.entries()),
    );

    if (!data.success) {
      return;
    }

    const { signupId, signupEditToken } = data.data;

    const signupResult = await getSignup(signupId, signupEditToken, locale);
    const deleteResult = await deleteSignUp(signupId, signupEditToken);

    if (!deleteResult.ok) {
      return;
    }

    if (!signupResult.ok) {
      router.push(`/${locale}/${tp("events")}`);
    }

    if (signupResult.data === null) {
      return;
    }

    router.push(`/${locale}/${tp("events")}/${signupResult.data.event.slug}`);
  }

  return {
    deleteSignUpAction,
  };
}

export function useStartPaymentAction() {
  const t = useTranslations("errors");

  async function startPaymentAction(
    signupId: string,
    signupEditToken: string,
  ): Promise<{ paymentUrl: string }> {
    const result = await startPayment(signupId, signupEditToken);

    if (!result.ok) {
      const errorCode = result.originalError?.code
        ? t(`ilmo.code.${result.originalError.code}`)
        : t(result.error);
      throw new Error(errorCode);
    }

    return {
      paymentUrl: result.data.paymentUrl,
    };
  }

  return {
    startPaymentAction,
  };
}
