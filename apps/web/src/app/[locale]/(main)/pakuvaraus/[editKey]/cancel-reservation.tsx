"use client";

import { Button } from "@tietokilta/ui";
import { useActionState, useState } from "react";
import { cancelReservationAction } from "@lib/api/external/pakuvaraus/actions";
import { useTranslations } from "@locales/client";

export function CancelReservation({ editKey }: { editKey: string }) {
  const t = useTranslations("vanreservation");
  const [confirming, setConfirming] = useState(false);
  const [state, formAction, pending] = useActionState(
    cancelReservationAction,
    null,
  );

  if (!confirming) {
    return (
      <Button
        className="self-start"
        type="button"
        variant="outline"
        onClick={() => {
          setConfirming(true);
        }}
      >
        {t("Cancel reservation")}
      </Button>
    );
  }

  return (
    <form action={formAction} className="space-y-4">
      <input type="hidden" name="editKey" value={editKey} />
      <p>{t("cancelConfirmation")}</p>
      <div className="flex flex-wrap gap-4">
        <Button type="submit" variant="destructive" disabled={pending}>
          {t("Yes, cancel the reservation")}
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={pending}
          onClick={() => {
            setConfirming(false);
          }}
        >
          {t("Keep the reservation")}
        </Button>
      </div>
      {state?.ok === false ? (
        <p aria-live="polite" className="text-danger-600">
          {t("cancelFailed")}
        </p>
      ) : null}
    </form>
  );
}
