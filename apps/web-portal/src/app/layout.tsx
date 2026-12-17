import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Smart Workshop Enterprise | المرحلة الثانية",
  description: "منصة إدارة ورش السيارات الذكية - الفروع والصلاحيات والأمان",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ar" dir="rtl">
      <body className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 antialiased">
        {children}
      </body>
    </html>
  );
}
