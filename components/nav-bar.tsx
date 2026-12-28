"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  { href: "/", label: "Dashboard" },
  { href: "/properties", label: "Properties" },
  { href: "/tenants", label: "Tenants" },
  { href: "/vendors", label: "Vendors" },
  { href: "/leases", label: "Leases" },
  { href: "/rent", label: "Rent" },
  { href: "/billing", label: "Billing" },
  { href: "/maintenance", label: "Maintenance" },
  { href: "/expenses", label: "Expenses" },
  { href: "/settings", label: "Settings" },
];

export function NavBar({ dev = false }: { dev?: boolean }) {
  const pathname = usePathname();
  return (
    <header className="border-b border-violet-950/10 bg-[#342b50] text-white shadow-sm print:hidden md:w-56 md:shrink-0 md:border-b-0 md:border-r md:border-violet-950/10">
      <div className="flex flex-col gap-1 px-4 py-2 md:sticky md:top-0 md:max-h-screen md:gap-4 md:overflow-y-auto md:py-4">
        <Link href="/" className="flex items-center gap-2 text-lg font-semibold text-white">
          Rental Manager
          {dev && (
            <span
              title="Development copy: sample data, not the live app"
              className="rounded bg-amber-400 px-1.5 py-0.5 text-xs font-bold text-violet-950"
            >
              DEV
            </span>
          )}
        </Link>
        <nav aria-label="Main" className="-mx-1 flex gap-1 overflow-x-auto pb-1 md:mx-0 md:flex-col md:overflow-visible md:pb-0">
          {LINKS.map((l) => {
            const active = l.href === "/" ? pathname === "/" : pathname.startsWith(l.href);
            return (
              <Link
                key={l.href}
                href={l.href}
                aria-current={active ? "page" : undefined}
                className={`whitespace-nowrap rounded-md px-3 py-1.5 text-sm ${
                  active
                    ? "bg-gradient-to-r from-violet-500 to-indigo-500 text-white shadow-md shadow-violet-950/20"
                    : "text-violet-100 hover:bg-white/10 hover:text-white"
                }`}
              >
                {l.label}
              </Link>
            );
          })}
        </nav>
      </div>
    </header>
  );
}
