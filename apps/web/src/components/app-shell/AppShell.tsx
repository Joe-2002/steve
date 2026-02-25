"use client";

import BottomNav from "@/components/app-nav/BottomNav";
import { cn } from "@/lib/utils";
import type { ReactNode } from "react";

type AppShellProps = {
  children: ReactNode;
  withBottomNav?: boolean;
  contentClassName?: string;
};

export default function AppShell({
  children,
  withBottomNav = true,
  contentClassName,
}: AppShellProps) {
  return (
    <main className="min-h-screen bg-[#EEF2F7] p-3 sm:p-4">
      <div className="mx-auto h-[calc(100vh-1.5rem)] sm:h-[calc(100vh-2rem)] max-w-6xl overflow-hidden rounded-3xl border border-gray-200 bg-white shadow-[0_20px_60px_rgba(15,23,42,0.08)]">
        <div className={cn("flex h-full min-h-0 flex-col", contentClassName)}>
          <div className="min-h-0 flex-1">{children}</div>
          {withBottomNav ? (
            <div className="border-t border-gray-100 bg-white">
              <BottomNav />
            </div>
          ) : null}
        </div>
      </div>
    </main>
  );
}
