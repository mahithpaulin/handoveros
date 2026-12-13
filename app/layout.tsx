import type { Metadata } from "next";

import { ThemeProvider } from "@/components/shared/theme-provider";

import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "HandoverOS — Website ownership handover, done properly",
    template: "%s · HandoverOS",
  },
  description:
    "Hand over websites to clients with guided provider authentication, verified ownership and a complete audit trail.",
  applicationName: "HandoverOS",
  robots: { index: false, follow: false },
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="font-sans">
        <ThemeProvider>{children}</ThemeProvider>
      </body>
    </html>
  );
}
