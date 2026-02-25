"use node";

import OpenAI from "openai";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { internal } from "./_generated/api";
import { internalAction } from "./_generated/server";
import { v } from "convex/values";

const DOUBAO_MODEL_DEFAULT = "doubao-seed-2-0-lite-260215";
const DOUBAO_BASE_URL_DEFAULT = "https://ark.cn-beijing.volces.com/api/v3";
const PROMPT_FILE_RELATIVE = "apps/web/public/prompt/steve-direct-suggestion.md";
const DIRECT_MARKER = "__DIRECT_SUGGESTION__:";

type DirectPayload = {
  latestMessage: string;
  transcript: string;
  forceSuggestion?: boolean;
  currentSuggestion?: string;
};

async function readApiKeyFromWebEnvLocal(): Promise<string | null> {
  const candidatePaths = [
    resolve(process.cwd(), ".env.local"),
    resolve(process.cwd(), "../../apps/web/.env.local"),
    resolve(process.cwd(), "../apps/web/.env.local"),
    resolve(process.cwd(), "apps/web/.env.local"),
  ];

  for (const path of candidatePaths) {
    try {
      const text = await readFile(path, "utf8");
      const line = text
        .split(/\r?\n/)
        .map((item) => item.trim())
        .find((item) => item.startsWith("DOUBAO_API_KEY="));
      if (!line) continue;
      const value = line
        .slice("DOUBAO_API_KEY=".length)
        .trim()
        .replace(/^['"]|['"]$/g, "");
      if (value) return value;
    } catch {
      // ignore and try next path
    }
  }

  return null;
}

async function readPromptMarkdown(): Promise<string> {
  const fallbackPrompt =
    "You are Steve, a dating chat copilot for two users in a direct chat. " +
    "Only suggest when timing is good and it clearly helps move the conversation forward. " +
    "If no suggestion is needed, return exactly NO_SUGGESTION. " +
    "If suggestion is needed, return 1 concise Chinese message (<= 60 Chinese chars), practical and respectful, without markdown.";

  const candidatePaths = [
    resolve(process.cwd(), PROMPT_FILE_RELATIVE),
    resolve(process.cwd(), "../../apps/web/public/prompt/steve-direct-suggestion.md"),
    resolve(process.cwd(), "../apps/web/public/prompt/steve-direct-suggestion.md"),
  ];

  for (const path of candidatePaths) {
    try {
      const content = (await readFile(path, "utf8")).trim();
      if (content) return content;
    } catch {
      // ignore and try next path
    }
  }

  return fallbackPrompt;
}

async function buildSteveSuggestionFromDirectConversation(input: DirectPayload) {
  const apiKey = process.env.DOUBAO_API_KEY ?? (await readApiKeyFromWebEnvLocal());
  if (!apiKey) return null;

  const systemPrompt = await readPromptMarkdown();
  const modelName = process.env.DOUBAO_MODEL ?? DOUBAO_MODEL_DEFAULT;
  const baseURL = process.env.DOUBAO_BASE_URL ?? DOUBAO_BASE_URL_DEFAULT;

  try {
    const client = new OpenAI({ apiKey, baseURL });

    const response = await client.chat.completions.create({
      model: modelName,
      temperature: 0.6,
      messages: [
        {
          role: "system",
          content: systemPrompt,
        },
        {
          role: "user",
          content:
            `Latest message:\n${input.latestMessage}\n\n` +
            `Recent transcript (oldest -> newest):\n${input.transcript}\n\n` +
            (input.currentSuggestion
              ? `Current Steve suggestion to replace:\n${input.currentSuggestion}\n\n`
              : "") +
            (input.forceSuggestion
              ? "PS: 用户叫你出来评评理了！给出一个有趣的观点，吐槽一下，调侃一下，展现你的幽默感！简短一点！"
              : "Output rule reminder: return NO_SUGGESTION or one concise Chinese suggestion."),
        },
      ],
    });

    const content = response.choices[0]?.message?.content?.trim();
    if (!content) return null;

    const normalizedCurrent = (input.currentSuggestion ?? "")
      .replace(/^👀\s*Steve:\s*/i, "")
      .replace(/^Steve:\s*/i, "")
      .trim();
    const normalizedNext = content.replace(/^👀\s*Steve:\s*/i, "").replace(/^Steve:\s*/i, "").trim();

    if (content.toUpperCase().includes("NO_SUGGESTION")) {
      if (input.forceSuggestion) {
        return "先回应对方最后一句，再补一个具体问题推进对话。";
      }
      return null;
    }

    if (input.forceSuggestion && normalizedCurrent && normalizedCurrent === normalizedNext) {
      return "先确认对方想法，再约一个具体时间，把话题往前推。";
    }

    return content.slice(0, 220);
  } catch (error) {
    console.error("doubao_direct_suggestion_error", error);
    return null;
  }
}

function parseDirectPayload(raw: string): DirectPayload | null {
  if (!raw.startsWith(DIRECT_MARKER)) return null;

  const json = raw.slice(DIRECT_MARKER.length).trim();
  if (!json) return null;

  try {
    const parsed = JSON.parse(json) as Partial<DirectPayload>;
    if (!parsed.latestMessage || !parsed.transcript) return null;
    return {
      latestMessage: parsed.latestMessage,
      transcript: parsed.transcript,
      forceSuggestion: Boolean(parsed.forceSuggestion),
      currentSuggestion:
        typeof parsed.currentSuggestion === "string" ? parsed.currentSuggestion : undefined,
    };
  } catch {
    return null;
  }
}

async function buildAssistantReply(userMessage: string): Promise<string> {
  const apiKey = process.env.DOUBAO_API_KEY ?? (await readApiKeyFromWebEnvLocal());
  if (!apiKey) {
    return `I heard you: "${userMessage}". I can help you break this down into facts, feelings, and next steps.`;
  }

  try {
    const client = new OpenAI({
      apiKey,
      baseURL: process.env.DOUBAO_BASE_URL ?? DOUBAO_BASE_URL_DEFAULT,
    });

    const response = await client.chat.completions.create({
      model: process.env.DOUBAO_MODEL ?? DOUBAO_MODEL_DEFAULT,
      messages: [
        {
          role: "system",
          content:
            "You are Steve, a concise and supportive chat assistant. Reply in plain text, 1-3 short sentences.",
        },
        { role: "user", content: userMessage },
      ],
      temperature: 0.7,
    });

    const content = response.choices[0]?.message?.content?.trim();
    if (content) return content;
  } catch (error) {
    console.error("assistant_reply_error", error);
  }

  return `Thanks for sharing. You said: "${userMessage}". Tell me what outcome you want, and I will help you plan the next message.`;
}

export const reply = internalAction({
  args: {
    conversationId: v.id("conversations"),
    userMessage: v.string(),
    targetMessageId: v.optional(v.id("messages")),
  },
  handler: async (ctx, args) => {
    const directPayload = parseDirectPayload(args.userMessage);

    if (directPayload) {
      const suggestion = await buildSteveSuggestionFromDirectConversation(directPayload);
      if (!suggestion) return;

      await ctx.runMutation(internal.chatAssistant.saveAssistantReply, {
        conversationId: args.conversationId,
        content: `👀 Steve: ${suggestion}`,
        targetMessageId: args.targetMessageId,
      });
      return;
    }

    const replyContent = await buildAssistantReply(args.userMessage);
    await ctx.runMutation(internal.chatAssistant.saveAssistantReply, {
      conversationId: args.conversationId,
      content: replyContent,
      targetMessageId: args.targetMessageId,
    });
  },
});
