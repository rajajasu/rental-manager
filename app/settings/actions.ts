"use server";

import { redirect } from "next/navigation";
import { friendlyDbError } from "@/lib/db/errors";
import { saveSettings } from "@/lib/db/settings";
import { Checker, toValues, type FormState } from "@/lib/validation/common";

export async function saveSettingsAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const values = toValues(fd);
  const c = new Checker(values);
  const data = {
    business_name: c.text("business_name", "Name"),
    phone: c.text("phone", "Phone", true),
    mailing_address: c.text("mailing_address", "Mailing address"),
  };
  if (!c.ok) return { errors: c.errors, values };
  try {
    await saveSettings(data);
  } catch (err) {
    return { errors: [friendlyDbError(err)], values };
  }
  redirect("/settings?saved=1");
}
