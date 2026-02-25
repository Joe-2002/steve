"use client";

import { getSessionToken } from "@/lib/auth-session";
import { useI18n } from "@/lib/i18n";
import { api } from "@packages/backend/convex/_generated/api";
import { useMutation, useQuery } from "convex/react";
import { Copy, RefreshCw, Share2, X } from "lucide-react";
import { useState } from "react";

interface InviteModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const JOE_PHONE = "18106289189";

export function InviteModal({ isOpen, onClose }: InviteModalProps) {
  const { t, language } = useI18n();
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [generating, setGenerating] = useState(false);

  const sessionToken = getSessionToken();
  const generateInvitationCodes = useMutation(api.invitationCodes.generateInvitationCodes);
  const me = useQuery(api.auth.me, sessionToken ? { sessionToken } : "skip");
  const getMyInvitationCodes = useQuery(
    api.invitationCodes.getMyInvitationCodes,
    sessionToken ? { sessionToken } : "skip"
  );
  const isJoe = me?.phone === JOE_PHONE;
  const hasGeneratedOnce = (getMyInvitationCodes?.length ?? 0) > 0;
  const generateDisabled = generating || (!isJoe && hasGeneratedOnce);

  async function handleGenerate() {
    if (!sessionToken || generateDisabled) return;
    setGenerating(true);
    try {
      await generateInvitationCodes({ sessionToken, count: 5 });
    } catch (error) {
      console.error("Failed to generate codes:", error);
    } finally {
      setGenerating(false);
    }
  }

  async function handleCopy(code: string) {
    const inviteUrl =
      typeof window !== "undefined"
        ? `${window.location.origin}/login?mode=register&invite=${encodeURIComponent(code)}`
        : `https://steve2026.vercel.app/login?mode=register&invite=${encodeURIComponent(code)}`;

    let content = t.invitation.copyContent.replace("{code}", code);
    if (/https?:\/\/\S+/i.test(content)) {
      content = content.replace(/https?:\/\/\S+/i, inviteUrl);
    } else {
      content = `${content} ${inviteUrl}`;
    }

    await navigator.clipboard.writeText(content);
    setCopiedCode(code);
    setTimeout(() => setCopiedCode(null), 2000);
  }

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      <div className="absolute inset-0 bg-black/50" onClick={onClose} />
      <div className="relative bg-white rounded-2xl w-full max-w-md mx-4 max-h-[80vh] overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100">
          <h2 className="text-lg font-semibold text-black">{t.invitation.inviteFriend}</h2>
          <button onClick={onClose} className="p-2 hover:bg-gray-100 rounded-full transition-colors">
            <X className="size-5 text-gray-500" />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 overflow-y-auto max-h-[60vh]">
          {/* Generate Button */}
          <button
            onClick={handleGenerate}
            disabled={generateDisabled}
            className="w-full py-3 bg-black text-white font-medium rounded-xl mb-6 flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {generating ? (
              <>
                <RefreshCw className="size-4 animate-spin" />
                {t.invitation.generating}
              </>
            ) : (
              <>
                <Share2 className="size-4" />
                {!isJoe && hasGeneratedOnce
                  ? (language === "zh" ? "已生成过邀请码" : "Invite Code Already Generated")
                  : t.invitation.generateCodes}
              </>
            )}
          </button>

          {/* Codes List */}
          <h3 className="text-sm font-medium text-gray-500 mb-3">{t.invitation.myCodes}</h3>
          <div className="space-y-2">
            {(getMyInvitationCodes ?? []).map((item) => (
              <div
                key={item._id}
                className="flex items-center justify-between p-3 bg-gray-50 rounded-xl"
              >
                <div className="flex items-center gap-3">
                  <span className="font-mono text-lg font-bold text-black tracking-wider">
                    {item.code}
                  </span>
                  <span className={`text-xs ${item.usedAt ? "text-red-500" : "text-green-500"}`}>
                    {item.usedAt ? t.invitation.used : t.invitation.unused}
                  </span>
                </div>
                {!item.usedAt && (
                  <button
                    onClick={() => handleCopy(item.code)}
                    className="p-2 hover:bg-gray-200 rounded-full transition-colors"
                  >
                    {copiedCode === item.code ? (
                      <span className="text-xs text-green-500 font-medium">{t.invitation.copied}</span>
                    ) : (
                      <Copy className="size-4 text-gray-500" />
                    )}
                  </button>
                )}
              </div>
            ))}
            {(!getMyInvitationCodes || getMyInvitationCodes.length === 0) && (
              <p className="text-center text-gray-400 text-sm py-4">
                {language === "zh" ? "点击上方按钮生成邀请码" : "Click the button above to generate codes"}
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
