import { internal } from "./_generated/api";
import { mutation, query } from "./_generated/server";
import type { Id } from "./_generated/dataModel";
import { v } from "convex/values";
import { requireUserBySession } from "./authUtils";

const DIRECT_MARKER = "__DIRECT_SUGGESTION__:";
const DIRECT_CONTEXT_SIZE = 6;
const DIRECT_REGENERATE_HISTORY_SIZE = 20;

function shouldTriggerDirectSuggestion(
  messages: Array<{
    senderType: "user" | "assistant" | "system";
    senderUserId?: Id<"users">;
    createdAt: number;
  }>,
) {
  const latest = messages[messages.length - 1];
  if (!latest || latest.senderType !== "user") return false;
  return true;
}

function buildDirectTranscript(
  messages: Array<{
    senderType: "user" | "assistant" | "system";
    senderUserId?: Id<"users">;
    content: string;
  }>,
) {
  const userIdMap = new Map<string, string>();
  let userCounter = 1;

  return messages
    .map((message) => {
      if (message.senderType === "assistant") {
        return `👀 Steve: ${message.content}`;
      }

      const senderKey = message.senderUserId ? String(message.senderUserId) : "unknown";
      if (!userIdMap.has(senderKey)) {
        userIdMap.set(senderKey, `User${userCounter}`);
        userCounter += 1;
      }

      return `${userIdMap.get(senderKey)}: ${message.content}`;
    })
    .join("\n");
}

export const listMessages = query({
  args: {
    sessionToken: v.string(),
    conversationId: v.id("conversations"),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const { user } = await requireUserBySession(ctx, args.sessionToken);
    const membership = await ctx.db
      .query("conversationMembers")
      .withIndex("by_conversationId_userId", (q) =>
        q.eq("conversationId", args.conversationId).eq("userId", user._id),
      )
      .unique();
    if (!membership) {
      throw new Error("Forbidden");
    }

    const rows = await ctx.db
      .query("messages")
      .withIndex("by_conversationId_createdAt", (q) =>
        q.eq("conversationId", args.conversationId),
      )
      .collect();

    const limit = args.limit && args.limit > 0 ? args.limit : 200;
    const messages = rows.slice(-limit);
    return messages.map((message) => ({
      id: message._id,
      senderType: message.senderType,
      content: message.content,
      createdAt: message.createdAt,
      senderUserId: message.senderUserId,
    }));
  },
});

export const sendMessage = mutation({
  args: {
    sessionToken: v.string(),
    conversationId: v.id("conversations"),
    content: v.string(),
    clientMessageId: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const { user } = await requireUserBySession(ctx, args.sessionToken);
    const membership = await ctx.db
      .query("conversationMembers")
      .withIndex("by_conversationId_userId", (q) =>
        q.eq("conversationId", args.conversationId).eq("userId", user._id),
      )
      .unique();
    if (!membership) {
      throw new Error("Forbidden");
    }

    const content = args.content.trim();
    if (!content) {
      throw new Error("Message content cannot be empty");
    }

    const isCallSteve = content === "__CALL_STEVE__";

    if (isCallSteve) {
      const conversation = await ctx.db.get(args.conversationId);
      if (conversation?.type === "direct") {
        const rows = await ctx.db
          .query("messages")
          .withIndex("by_conversationId_createdAt", (q) =>
            q.eq("conversationId", args.conversationId),
          )
          .collect();

        const recentMessages = rows.slice(-DIRECT_CONTEXT_SIZE).map((message) => ({
          senderType: message.senderType,
          senderUserId: message.senderUserId,
          createdAt: message.createdAt,
          content: message.content,
        }));

        const transcript = buildDirectTranscript(recentMessages);
        const payload = JSON.stringify({
          latestMessage: "有人叫我出来评理！",
          transcript,
          forceSuggestion: true,
        });

        await ctx.scheduler.runAfter(0, internal.chatAssistantNode.reply, {
          conversationId: args.conversationId,
          userMessage: `${DIRECT_MARKER}${payload}`,
        });
      }
      return { id: null };
    }

    const now = Date.now();
    const messageId = await ctx.db.insert("messages", {
      conversationId: args.conversationId,
      senderUserId: user._id,
      senderType: "user",
      content,
      contentType: "text",
      clientMessageId: args.clientMessageId,
      createdAt: now,
    });

    await ctx.db.patch(args.conversationId, {
      lastMessagePreview: content.slice(0, 120),
      lastMessageAt: now,
      updatedAt: now,
    });

    await ctx.db.patch(membership._id, {
      lastReadAt: now,
    });

    const conversation = await ctx.db.get(args.conversationId);

    if (conversation?.type === "assistant") {
      await ctx.scheduler.runAfter(0, internal.chatAssistantNode.reply, {
        conversationId: args.conversationId,
        userMessage: content,
      });
    } else if (conversation?.type === "direct") {
      const rows = await ctx.db
        .query("messages")
        .withIndex("by_conversationId_createdAt", (q) =>
          q.eq("conversationId", args.conversationId),
        )
        .collect();

      const recentMessages = rows.slice(-DIRECT_CONTEXT_SIZE).map((message) => ({
        senderType: message.senderType,
        senderUserId: message.senderUserId,
        createdAt: message.createdAt,
        content: message.content,
      }));

      if (shouldTriggerDirectSuggestion(recentMessages)) {
        const transcript = buildDirectTranscript(recentMessages);
        const payload = JSON.stringify({
          latestMessage: content,
          transcript,
        });

        await ctx.scheduler.runAfter(0, internal.chatAssistantNode.reply, {
          conversationId: args.conversationId,
          userMessage: `${DIRECT_MARKER}${payload}`,
        });
      }
    }

    return { id: messageId };
  },
});

export const markRead = mutation({
  args: {
    sessionToken: v.string(),
    conversationId: v.id("conversations"),
  },
  handler: async (ctx, args) => {
    const { user } = await requireUserBySession(ctx, args.sessionToken);
    const membership = await ctx.db
      .query("conversationMembers")
      .withIndex("by_conversationId_userId", (q) =>
        q.eq("conversationId", args.conversationId).eq("userId", user._id),
      )
      .unique();

    if (!membership) {
      throw new Error("Forbidden");
    }

    await ctx.db.patch(membership._id, {
      lastReadAt: Date.now(),
    });

    return { success: true };
  },
});

export const regenerateSteveSuggestion = mutation({
  args: {
    sessionToken: v.string(),
    conversationId: v.id("conversations"),
    messageId: v.id("messages"),
  },
  handler: async (ctx, args) => {
    const { user } = await requireUserBySession(ctx, args.sessionToken);
    const membership = await ctx.db
      .query("conversationMembers")
      .withIndex("by_conversationId_userId", (q) =>
        q.eq("conversationId", args.conversationId).eq("userId", user._id),
      )
      .unique();

    if (!membership) {
      throw new Error("Forbidden");
    }

    const conversation = await ctx.db.get(args.conversationId);
    if (!conversation || conversation.type !== "direct") {
      throw new Error("Steve suggestion can only be regenerated for direct chats");
    }

    const targetMessage = await ctx.db.get(args.messageId);
    if (
      !targetMessage ||
      targetMessage.conversationId !== args.conversationId ||
      targetMessage.senderType !== "assistant"
    ) {
      throw new Error("Target Steve message not found");
    }

    const rows = await ctx.db
      .query("messages")
      .withIndex("by_conversationId_createdAt", (q) => q.eq("conversationId", args.conversationId))
      .collect();

    if (rows.length === 0) {
      throw new Error("No messages in this conversation");
    }

    const historyMessages = rows.slice(-DIRECT_REGENERATE_HISTORY_SIZE).map((message) => ({
      senderType: message.senderType,
      senderUserId: message.senderUserId,
      createdAt: message.createdAt,
      content: message.content,
    }));

    const recentMessages = historyMessages.slice(-DIRECT_CONTEXT_SIZE);
    const latestNonAssistant =
      [...historyMessages].reverse().find((item) => item.senderType !== "assistant") ??
      historyMessages[historyMessages.length - 1];

    const earlierMessages = historyMessages.slice(
      0,
      Math.max(0, historyMessages.length - recentMessages.length),
    );

    const transcriptParts: string[] = [];
    transcriptParts.push("Recent transcript (priority):");
    transcriptParts.push(buildDirectTranscript(recentMessages));

    if (earlierMessages.length > 0) {
      transcriptParts.push("");
      transcriptParts.push("Earlier context:");
      transcriptParts.push(buildDirectTranscript(earlierMessages));
    }

    const payload = JSON.stringify({
      latestMessage: latestNonAssistant.content,
      transcript: transcriptParts.join("\n"),
      forceSuggestion: true,
      currentSuggestion: targetMessage.content,
    });

    await ctx.scheduler.runAfter(0, internal.chatAssistantNode.reply, {
      conversationId: args.conversationId,
      userMessage: `${DIRECT_MARKER}${payload}`,
      targetMessageId: args.messageId,
    });

    return { success: true };
  },
});
