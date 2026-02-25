"use client";

import AppShell from "@/components/app-shell/AppShell";
import { useI18n } from "@/lib/i18n";
import { Heart, X } from "lucide-react";
import { useState } from "react";

export default function DiscoveryPage() {
  const { t } = useI18n();
  const [index, setIndex] = useState(0);
  const [exitDirection, setExitDirection] = useState<"left" | "right">("right");
  const [isAnimating, setIsAnimating] = useState(false);

  const questions = t.discovery.questions;

  function handleSwipe(direction: "left" | "right") {
    if (isAnimating) return;
    setExitDirection(direction);
    setIsAnimating(true);

    window.setTimeout(() => {
      setIndex((prev) => (prev + 1) % questions.length);
      setIsAnimating(false);
    }, 150);
  }

  return (
    <AppShell>
      <div className="flex h-full flex-col items-center justify-center px-6 pt-6">
        <div
          className="relative mb-8 w-full max-w-sm aspect-[3/4]"
          style={{ perspective: "1000px" }}
        >
          <div
            className="absolute inset-0 transition-all duration-400 ease-in-out"
            style={{
              transformStyle: "preserve-3d",
              transform: isAnimating
                ? `rotateY(${exitDirection === "right" ? 180 : -180}deg) scale(0.8)`
                : "rotateY(0deg) scale(1)",
              opacity: isAnimating ? 0 : 1,
            }}
          >
            <div
              className="relative flex h-full w-full items-center justify-center overflow-hidden rounded-3xl p-8"
              style={{
                backgroundColor: "#3D3E4B",
                boxShadow:
                  "0 20px 50px rgba(0, 0, 0, 0.2), 0 5px 15px rgba(0, 0, 0, 0.15)",
              }}
            >
              <div
                className="pointer-events-none absolute inset-0"
                style={{
                  background:
                    "radial-gradient(ellipse 80% 50% at 50% 100%, rgba(255, 255, 255, 0.3) 0%, rgba(255, 255, 255, 0.15) 30%, transparent 70%)",
                }}
              />
              <div
                className="pointer-events-none absolute inset-0"
                style={{
                  background:
                    "linear-gradient(180deg, rgba(255,255,255,0.03) 0%, transparent 30%, transparent 70%, rgba(0,0,0,0.1) 100%)",
                }}
              />
              <h2 className="relative z-10 px-4 text-center text-2xl font-bold leading-relaxed text-white">
                {questions[index]}
              </h2>
            </div>
          </div>
        </div>

        <div className="flex gap-8 items-center">
          <button
            onClick={() => handleSwipe("left")}
            className="size-16 rounded-full bg-black flex items-center justify-center transition-transform hover:scale-105 active:scale-95"
          >
            <X className="size-8 text-white" strokeWidth={3} />
          </button>
          <button
            onClick={() => handleSwipe("right")}
            className="size-16 rounded-full bg-black flex items-center justify-center transition-transform hover:scale-105 active:scale-95"
          >
            <Heart className="size-8 text-white" fill="white" />
          </button>
        </div>
      </div>
    </AppShell>
  );
}
