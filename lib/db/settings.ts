import "server-only";
import { sql } from "./client";

export type Settings = {
  business_name: string | null;
  phone: string | null;
  mailing_address: string | null;
};

export async function getSettings(): Promise<Settings> {
  const [row] = await sql<Settings[]>`select business_name, phone, mailing_address from settings`;
  return row ?? { business_name: null, phone: null, mailing_address: null };
}

export async function saveSettings(s: Settings): Promise<void> {
  await sql`
    insert into settings (id, business_name, phone, mailing_address)
    values (true, ${s.business_name}, ${s.phone}, ${s.mailing_address})
    on conflict (id) do update
      set business_name = excluded.business_name, phone = excluded.phone,
          mailing_address = excluded.mailing_address`;
}
