import type { Id } from "./_generated/dataModel";
import {
  internalMutation,
  type MutationCtx,
} from "./_generated/server";
import { v } from "convex/values";

async function saveAssistantMessage(
  ctx: MutationCtx,
  conversationId: Id<"conversations">,
  content: string,
  targetMessageId?: Id<"messages">,
) {
  const now = Date.now();
  if (targetMessageId) {
    const existing = await ctx.db.get(targetMessageId);
    if (
      existing &&
      existing.conversationId === conversationId &&
      existing.senderType === "assistant"
    ) {
      await ctx.db.patch(targetMessageId, { content });
    } else {
      await ctx.db.insert("messages", {
        conversationId,
        senderType: "assistant",
        content,
        contentType: "text",
        createdAt: now,
      });
    }
  } else {
    await ctx.db.insert("messages", {
      conversationId,
      senderType: "assistant",
      content,
      contentType: "text",
      createdAt: now,
    });
  }

  await ctx.db.patch(conversationId, {
    lastMessagePreview: content.slice(0, 120),
    lastMessageAt: now,
    updatedAt: now,
  });
}

export const saveAssistantReply = internalMutation({
  args: {
    conversationId: v.id("conversations"),
    content: v.string(),
    targetMessageId: v.optional(v.id("messages")),
  },
  handler: async (ctx, args) => {
    await saveAssistantMessage(
      ctx,
      args.conversationId,
      args.content,
      args.targetMessageId,
    );
  },
});
