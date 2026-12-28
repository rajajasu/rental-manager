import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { NavBar } from "@/components/nav-bar";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Rental Manager",
  description: "Manage properties, tenants, leases, repairs and expenses.",
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col md:flex-row print:block">
        <NavBar dev={process.env.NODE_ENV !== "production"} />
        <main className="mx-auto w-full min-w-0 max-w-6xl flex-1 px-4 py-7 print:max-w-none print:p-0 md:px-7">{children}</main>
      </body>
    </html>
  );
}
