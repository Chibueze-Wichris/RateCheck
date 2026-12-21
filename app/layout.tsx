import type { Metadata } from "next";
import Link from "next/link";
import "@fontsource-variable/archivo";
import "@fontsource-variable/geist";
import "./globals.css";
import { MODE } from "@/lib/config";

export const metadata: Metadata = {
  title: "RateCheck · The Surprise-Fee Catcher",
  description:
    "Check every truck bill against the signed RateCon and POD. Catch fake detention and surprise fees before you pay them.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <header className="topbar">
          <Link href="/" className="logo">
            <span className="logo-mark">R</span>
            RateCheck
          </Link>
          <div className="topbar-right">
            <span className={`mode-chip ${MODE === "mock" ? "mode-mock" : "mode-live"}`}>
              {MODE === "mock" ? "Mock · fixtures" : "Live · Gmail"}
            </span>
            <Link href="/slack" className="btn btn-ghost" style={{ padding: "7px 14px", fontSize: 13.5 }}>
              # ratecheck
            </Link>
            <Link href="/dashboard" className="btn btn-ghost" style={{ padding: "7px 14px", fontSize: 13.5 }}>
              Dashboard
            </Link>
          </div>
        </header>
        {children}
      </body>
    </html>
  );
}
