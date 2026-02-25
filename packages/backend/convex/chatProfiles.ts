import { mutation, query } from "./_generated/server";
import { v } from "convex/values";
import { requireUserBySession } from "./authUtils";

export const getMyProfile = query({
  args: {
    sessionToken: v.string(),
  },
  handler: async (ctx, args) => {
    const { user } = await requireUserBySession(ctx, args.sessionToken);
    return ctx.db
      .query("profiles")
      .withIndex("by_userId", (q) => q.eq("userId", user._id))
      .unique();
  },
});

export const upsertMyProfile = mutation({
  args: {
    sessionToken: v.string(),
    nickname: v.string(),
    gender: v.string(),
    birthday: v.string(),
    city: v.string(),
    avatarUrl: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const { user } = await requireUserBySession(ctx, args.sessionToken);
    const now = Date.now();

    const existing = await ctx.db
      .query("profiles")
      .withIndex("by_userId", (q) => q.eq("userId", user._id))
      .unique();

    const profileData = {
      nickname: args.nickname.trim(),
      gender: args.gender,
      birthday: args.birthday,
      city: args.city,
      avatarUrl: args.avatarUrl,
      updatedAt: now,
    };

    if (existing) {
      await ctx.db.patch(existing._id, profileData);
      return ctx.db.get(existing._id);
    }

    const profileId = await ctx.db.insert("profiles", {
      userId: user._id,
      ...profileData,
    });

    return ctx.db.get(profileId);
  },
});
