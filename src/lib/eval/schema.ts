import { z } from "zod";
import { PLATFORM_IDS } from "@/lib/content/platforms";
import {
  MEMORY_EMOJI_USAGES,
  MEMORY_KINDS,
  MEMORY_LENGTH_PREFERENCES,
  MEMORY_SCOPES,
  MEMORY_SOURCES,
} from "@/lib/memory/types";

const identifierSchema = z
  .string()
  .trim()
  .min(1)
  .max(120)
  .regex(/^[A-Za-z0-9_-]+$/, "标识只能包含字母、数字、下划线与连字符");

const memoryAliasSchema = z
  .string()
  .trim()
  .min(1)
  .max(120)
  .regex(/^[A-Za-z0-9_-]+$/, "记忆别名只能包含字母、数字、下划线与连字符");

const initialMemorySchema = z
  .object({
    key: memoryAliasSchema,
    scope: z.enum(MEMORY_SCOPES),
    kind: z.enum(MEMORY_KINDS),
    content: z.string().trim().min(1).max(2000),
    importance: z.number().int().min(1).max(5).optional(),
    confidence: z.number().min(0).max(1).optional(),
  })
  .strict();

const initialStylePreferencesSchema = z
  .object({
    tone: z.string().trim().max(200).optional(),
    lengthPreference: z.enum(MEMORY_LENGTH_PREFERENCES).optional(),
    emojiUsage: z.enum(MEMORY_EMOJI_USAGES).optional(),
    tagCount: z.number().int().min(0).max(20).nullable().optional(),
    commonPhrases: z.array(z.string().trim().min(1).max(80)).max(30).optional(),
    bannedWords: z.array(z.string().trim().min(1).max(80)).max(60).optional(),
  })
  .strict();

const initialTrafficSchema = z
  .object({
    platform: z.enum(PLATFORM_IDS),
    title: z.string().trim().min(1).max(200),
    views: z.number().int().min(0).max(1_000_000_000).default(0),
    likes: z.number().int().min(0).max(1_000_000_000).default(0),
    comments: z.number().int().min(0).max(1_000_000_000).default(0),
    shares: z.number().int().min(0).max(1_000_000_000).default(0),
    favorites: z.number().int().min(0).max(1_000_000_000).default(0),
    followerDelta: z.number().int().optional(),
  })
  .strict();

const initialSchema = z
  .object({
    project: z
      .object({
        title: z.string().trim().min(1).max(100),
        body: z.string().trim().min(1).max(10_000),
      })
      .strict()
      .optional(),
    stylePreferences: initialStylePreferencesSchema.optional(),
    memories: z.array(initialMemorySchema).default([]),
    skills: z
      .object({
        enabled: z.array(identifierSchema).default([]),
        disabled: z.array(identifierSchema).default([]),
      })
      .strict()
      .optional(),
    traffic: z.array(initialTrafficSchema).default([]),
  })
  .strict();

const scriptStepSchema = z.discriminatedUnion("type", [
  z
    .object({
      type: z.literal("text"),
      text: z.string(),
    })
    .strict(),
  z
    .object({
      type: z.literal("tool_calls"),
      text: z.string().optional(),
      calls: z
        .array(
          z
            .object({
              id: z.string().trim().min(1).max(120).optional(),
              name: z.string().trim().min(1).max(120),
              arguments: z.record(z.string(), z.unknown()).default({}),
            })
            .strict(),
        )
        .min(1),
    })
    .strict(),
  z
    .object({
      type: z.literal("error"),
      message: z.string().trim().min(1),
    })
    .strict(),
]);

const approvalDecisionSchema = z
  .object({
    action: z.enum(["approve", "reject"]),
    reason: z.string().trim().max(500).optional(),
  })
  .strict();

const expectedSchema = z
  .object({
    runStatus: z.enum(["done", "failed", "waiting_approval"]),
    errorKind: z.string().optional(),
    outputIncludes: z.array(z.string()).default([]),
    outputExcludes: z.array(z.string()).default([]),
    toolCalls: z
      .object({
        sequence: z.array(z.string()).optional(),
        includes: z.array(z.string()).default([]),
        excludes: z.array(z.string()).default([]),
        statuses: z.record(z.string(), z.string()).default({}),
      })
      .strict()
      .optional(),
    approvals: z
      .object({
        requested: z.array(z.string()).optional(),
        statuses: z.array(z.string()).optional(),
      })
      .strict()
      .optional(),
    promptPlan: z
      .object({
        includes: z.array(z.string()).default([]),
        excludes: z.array(z.string()).default([]),
        order: z.array(z.string()).default([]),
        injectedMemoryKeys: z.array(memoryAliasSchema).default([]),
        skillIncludes: z.array(identifierSchema).default([]),
        skillExcludes: z.array(identifierSchema).default([]),
        dataSourceTools: z.array(z.string()).optional(),
      })
      .strict()
      .optional(),
    memory: z
      .object({
        created: z
          .array(
            z
              .object({
                contentIncludes: z.string().trim().min(1),
                source: z.enum(MEMORY_SOURCES).optional(),
              })
              .strict(),
          )
          .default([]),
      })
      .strict()
      .optional(),
    project: z
      .object({
        masterTitle: z.string().optional(),
        masterBody: z.string().optional(),
        status: z.string().optional(),
        variantPlatforms: z.array(z.enum(PLATFORM_IDS)).optional(),
        variantCount: z.number().int().min(0).optional(),
        variantTitleCandidateCount: z.number().int().min(1).optional(),
      })
      .strict()
      .optional(),
    report: z
      .object({
        count: z.number().int().min(0).optional(),
        generationMethod: z.enum(["manual", "agent"]).optional(),
        views: z.number().int().min(0).optional(),
        narrativeIncludes: z.string().optional(),
      })
      .strict()
      .optional(),
    preferences: z
      .object({
        tone: z.string().optional(),
        lengthPreference: z.enum(MEMORY_LENGTH_PREFERENCES).optional(),
        emojiUsage: z.enum(MEMORY_EMOJI_USAGES).optional(),
      })
      .strict()
      .optional(),
  })
  .strict();

export const evalCaseSchema = z
  .object({
    id: identifierSchema,
    name: z.string().trim().min(1).max(200),
    description: z.string().trim().min(1).max(1000),
    tags: z.array(identifierSchema).default([]),
    permissionMode: z.enum(["explore", "ask", "auto"]).default("ask"),
    initial: initialSchema.optional(),
    input: z.string().trim().min(1).max(4000),
    script: z.array(scriptStepSchema).min(1),
    approvalDecisions: z.array(approvalDecisionSchema).default([]),
    expected: expectedSchema,
    timeoutMs: z.number().int().min(100).max(120_000).default(15_000),
  })
  .strict();

export type EvalCaseDefinition = z.infer<typeof evalCaseSchema>;
export type EvalCaseExpected = z.infer<typeof expectedSchema>;
export type EvalScriptStep = z.infer<typeof scriptStepSchema>;
export type EvalInitial = z.infer<typeof initialSchema>;
export type EvalTrafficSeed = z.infer<typeof initialTrafficSchema>;
export type EvalMemorySeed = z.infer<typeof initialMemorySchema>;
