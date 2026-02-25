"use client";

import { clearSessionToken, getSessionToken } from "@/lib/auth-session";
import { useI18n } from "@/lib/i18n";
import { api } from "@packages/backend/convex/_generated/api";
import type { Id } from "@packages/backend/convex/_generated/dataModel";
import { useMutation, useQuery } from "convex/react";
import { ChevronLeft, Send } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";

type ConversationItem = {
  id: Id<"conversations">;
  type: "direct" | "group" | "assistant";
  name: string;
  subtitle: string;
  unread: number;
  online: boolean;
  updatedAt: number;
};

type MessageItem = {
  id: Id<"messages">;
  senderType: "user" | "assistant" | "system";
  content: string;
  createdAt: number;
  senderUserId?: Id<"users">;
};

function formatTime(timestamp: number) {
  return new Intl.DateTimeFormat("en-US", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date(timestamp));
}

function avatarLabel(name: string) {
  return name.slice(0, 1).toUpperCase();
}

export default function ChatWorkspace() {
  const { t, language } = useI18n();
  const router = useRouter();
  const searchParams = useSearchParams();

  const [sessionToken, setSessionToken] = useState<string | null>(null);
  const [activeConversationId, setActiveConversationId] =
    useState<Id<"conversations"> | null>(null);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [creatingConversation, setCreatingConversation] = useState(false);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const [authError, setAuthError] = useState(false);

  const listMyConversations = useQuery(
    api.chatConversations.listMyConversations,
    sessionToken ? { sessionToken } : "skip",
  ) as ConversationItem[] | undefined;

  const me = useQuery(api.auth.me, sessionToken ? { sessionToken } : "skip");

  const activeMessages = useQuery(
    api.chatMessages.listMessages,
    sessionToken && activeConversationId
      ? {
          sessionToken,
          conversationId: activeConversationId,
          limit: 200,
        }
      : "skip",
  ) as MessageItem[] | undefined;

  // Check for query errors and handle authentication failures
  useEffect(() => {
    // If we have a sessionToken but queries are failing, it might be invalid
    if (sessionToken && me === undefined && listMyConversations === undefined) {
      const timer = setTimeout(() => {
        // After 3 seconds, if still no data, assume auth error
        clearSessionToken();
        router.replace("/login");
      }, 3000);
      return () => clearTimeout(timer);
    }
  }, [sessionToken, me, listMyConversations, router]);

  const getOrCreateAssistantConversation = useMutation(
    api.chatConversations.getOrCreateAssistantConversation,
  );
  const sendMessage = useMutation(api.chatMessages.sendMessage);
  const markRead = useMutation(api.chatMessages.markRead);

  useEffect(() => {
    const token = getSessionToken();
    if (!token) {
      router.replace("/login");
      return;
    }
    setSessionToken(token);
  }, [router]);

  // Handle authentication errors
  useEffect(() => {
    if (authError) {
      clearSessionToken();
      router.replace("/login");
    }
  }, [authError, router]);

  useEffect(() => {
    if (!me) return;
    if (!me.hasProfile) {
      router.replace("/profile");
    }
  }, [me, router]);

  useEffect(() => {
    if (!sessionToken || listMyConversations === undefined) return;

    if (listMyConversations.length === 0 && !creatingConversation) {
      setCreatingConversation(true);
      void getOrCreateAssistantConversation({ sessionToken }).finally(() =>
        setCreatingConversation(false),
      );
      return;
    }

    const requestedConversationId = searchParams.get("conversationId");
    if (requestedConversationId) {
      const requested = listMyConversations.find(
        (item) => String(item.id) === requestedConversationId,
      );
      if (requested && requested.id !== activeConversationId) {
        setActiveConversationId(requested.id);
        return;
      }
    }

    if (!activeConversationId && listMyConversations[0]) {
      setActiveConversationId(listMyConversations[0].id);
    }
  }, [
    activeConversationId,
    creatingConversation,
    getOrCreateAssistantConversation,
    listMyConversations,
    searchParams,
    sessionToken,
  ]);

  useEffect(() => {
    if (!sessionToken || !activeConversationId || !activeMessages) return;
    void markRead({ sessionToken, conversationId: activeConversationId });
  }, [activeConversationId, activeMessages, markRead, sessionToken]);

  useEffect(() => {
    const container = scrollRef.current;
    if (!container) return;
    container.scrollTop = container.scrollHeight;
  }, [activeConversationId, activeMessages?.length]);

  const activeConversation = useMemo(() => {
    if (!activeConversationId || !listMyConversations) return null;
    return (
      listMyConversations.find((item) => item.id === activeConversationId) ?? null
    );
  }, [activeConversationId, listMyConversations]);

  async function handleSend() {
    if (!sessionToken || !activeConversationId) return;
    const content = draft.trim();
    if (!content || sending) return;

    setSending(true);
    setDraft("");

    try {
      await sendMessage({
        sessionToken,
        conversationId: activeConversationId,
        content,
      });
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : language === "zh"
            ? "发送消息失败"
            : "Failed to send message";
      alert(message);
      setDraft(content);
    } finally {
      setSending(false);
    }
  }

  async function handleCallSteve() {
    if (!sessionToken || !activeConversationId || sending) return;

    setSending(true);
    try {
      await sendMessage({
        sessionToken,
        conversationId: activeConversationId,
        content: "__CALL_STEVE__",
      });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : language === "zh" ? "喊 Steve 失败" : "Failed to call Steve";
      alert(message);
    } finally {
      setSending(false);
    }
  }

  // Show loading state while checking authentication
  if (!sessionToken) {
    return (
      <main className="min-h-screen bg-[#EEF2F7] p-3 sm:p-4 flex items-center justify-center">
        <div className="text-center">
          <p className="text-gray-600">{t.common.loading}</p>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#EEF2F7] p-3 sm:p-4">
      <div className="mx-auto h-[calc(100vh-1.5rem)] sm:h-[calc(100vh-2rem)] max-w-6xl overflow-hidden rounded-3xl border border-gray-200 bg-white shadow-[0_20px_60px_rgba(15,23,42,0.08)]">
        <section className="flex h-full min-h-0 flex-col">
          <div className="border-b border-gray-100 px-4 py-3 sm:px-5">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => router.push("/inbox")}
                className="grid size-9 place-items-center rounded-full border border-gray-200 text-gray-600 hover:bg-gray-50"
              >
                <ChevronLeft className="size-4" />
              </button>
              <div className="grid size-10 place-items-center rounded-full bg-gray-100 text-sm font-semibold text-gray-700">
                {avatarLabel(activeConversation?.name ?? "S")}
              </div>
              <div className="min-w-0 flex-1">
                <h2 className="truncate text-sm font-semibold text-gray-900 sm:text-base">
                  {activeConversation?.name ?? t.common.loading}
                </h2>
                {activeConversation?.online ? (
                  <p className="truncate text-xs text-gray-500">{t.common.online}</p>
                ) : null}
              </div>
            </div>
          </div>

          <div
            ref={scrollRef}
            className="min-h-0 flex-1 overflow-y-auto bg-[radial-gradient(circle_at_top,_#f8fbff_0%,_#ffffff_40%)] px-4 py-5 sm:px-6"
          >
            <div className="mx-auto flex w-full max-w-3xl flex-col gap-3">
              {(activeMessages ?? []).map((message) => {
                if (message.senderType === "assistant") {
                  const content = message.content;
                  const steveMatch = content.match(/^((?:👀\s*)?Steve:)\s*/);
                  const stevePrefix = steveMatch ? steveMatch[1] : null;
                  const steveContent = stevePrefix ? content.slice(stevePrefix.length) : content;

                  return (
                    <div key={message.id} className="flex justify-center py-1">
                      <div className="max-w-[88%] rounded-2xl border border-blue-100 bg-blue-50/70 px-4 py-3">
                        <p className="text-sm leading-6 text-gray-700">
                          {stevePrefix ? (
                            <>
                              <span className="font-semibold">{stevePrefix}</span>
                              {steveContent}
                            </>
                          ) : (
                            message.content
                          )}
                        </p>
                        <div className="mt-1">
                          <p className="text-[11px] text-gray-400">
                            {formatTime(message.createdAt)}
                          </p>
                        </div>
                      </div>
                    </div>
                  );
                }

                if (message.senderType === "system") {
                  return (
                    <div key={message.id} className="flex justify-center py-1">
                      <div className="max-w-[88%] rounded-2xl border border-gray-200 bg-gray-50 px-4 py-3">
                        <p className="text-sm leading-6 text-gray-700">{message.content}</p>
                        <p className="mt-1 text-right text-[11px] text-gray-400">
                          {formatTime(message.createdAt)}
                        </p>
                      </div>
                    </div>
                  );
                }

                const isMine = me?.id
                  ? String(message.senderUserId) === String(me.id)
                  : false;

                return (
                  <div
                    key={message.id}
                    className={`flex items-end gap-2 ${
                      isMine ? "justify-end" : "justify-start"
                    }`}
                  >
                    {!isMine ? (
                      <div className="grid size-8 place-items-center rounded-full bg-gray-200 text-xs font-semibold text-gray-700">
                        {avatarLabel(activeConversation?.name ?? "U")}
                      </div>
                    ) : null}
                    <div
                      className={`max-w-[82%] rounded-2xl px-4 py-3 text-sm leading-6 shadow-sm ${
                        isMine
                          ? "rounded-br-sm bg-black text-white"
                          : "rounded-bl-sm border border-gray-200 bg-white text-gray-900"
                      }`}
                    >
                      <p>{message.content}</p>
                      <p
                        className={`mt-1 text-right text-[11px] ${
                          isMine ? "text-white/60" : "text-gray-400"
                        }`}
                      >
                        {formatTime(message.createdAt)}
                      </p>
                    </div>
                  </div>
                );
              })}

              {sending ? (
                <div className="flex items-center gap-2 pt-1">
                  <div className="grid size-8 place-items-center rounded-full bg-gray-200 text-xs font-semibold text-gray-700">
                    S
                  </div>
                  <div className="rounded-2xl rounded-bl-sm border border-gray-200 bg-white px-4 py-3">
                    <div className="flex items-center gap-1.5">
                      <span className="size-1.5 animate-bounce rounded-full bg-gray-400 [animation-delay:-0.3s]" />
                      <span className="size-1.5 animate-bounce rounded-full bg-gray-400 [animation-delay:-0.15s]" />
                      <span className="size-1.5 animate-bounce rounded-full bg-gray-400" />
                    </div>
                  </div>
                </div>
              ) : null}
            </div>
          </div>

          <div className="border-t border-gray-100 bg-white px-4 py-3 sm:px-5">
            {activeConversation?.type === "direct" ? (
              <div className="mx-auto mb-3 flex max-w-3xl justify-start">
                <button
                  type="button"
                  onClick={() => void handleCallSteve()}
                  disabled={sending}
                  className="flex items-center gap-1.5 rounded-full border border-yellow-200 bg-yellow-50 px-3 py-1.5 text-xs font-medium text-yellow-800 transition hover:bg-yellow-100 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <span>👀</span>
                  <span>{language === "zh" ? "让 Steve 帮看一下" : "Ask Steve to help"}</span>
                </button>
              </div>
            ) : null}
            <div className="mx-auto flex w-full max-w-3xl items-end gap-3">
              <div className="flex-1 rounded-2xl border border-gray-200 bg-gray-50 px-3 py-2">
                <textarea
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      void handleSend();
                    }
                  }}
                  rows={1}
                  placeholder={t.chat.messagePlaceholder}
                  className="max-h-32 min-h-8 w-full resize-none bg-transparent text-sm leading-6 text-gray-900 outline-none placeholder:text-gray-400"
                />
              </div>
              <button
                type="button"
                onClick={() => void handleSend()}
                disabled={!draft.trim() || sending}
                className="grid size-11 place-items-center rounded-2xl bg-black text-white transition disabled:cursor-not-allowed disabled:bg-gray-200 disabled:text-gray-400"
              >
                <Send className="size-4" />
              </button>
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
