import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { closeDatabase, getDb } from "@/lib/db";
import { complianceRules, platformRuleProfiles } from "@/lib/db/schema";
import { createProject } from "@/lib/projects/service";
import {
  ContentNotFoundError,
  ContentValidationError,
  getVariant,
  initializeVariant,
  saveVariant,
} from "../service";
import { COMPLIANCE_RULES_SEED, PLATFORM_RULE_PROFILES_SEED } from "./seed";
import {
  checkVariant,
  checkVariantCompliance,
  checkVariantSpec,
  ContentHardLimitError,
  ensureRuleSeeds,
  saveVariantWithSpecCheck,
} from "./service";
import type { PlatformRuleProfile } from "./types";

let tempRoot: string;
const originalDb = process.env.DATABASE_PATH;
const originalUploadDir = process.env.UPLOAD_DIR;

beforeAll(async () => {
  tempRoot = await fs.mkdtemp(path.join(os.tmpdir(), "workbench-rules-"));
  process.env.DATABASE_PATH = path.join(tempRoot, "workbench.db");
  process.env.UPLOAD_DIR = path.join(tempRoot, "uploads");
});

afterAll(async () => {
  await closeDatabase();
  process.env.DATABASE_PATH = originalDb;
  process.env.UPLOAD_DIR = originalUploadDir;
  await fs.rm(tempRoot, { recursive: true, force: true });
});

function variantPayload(overrides: Record<string, unknown> = {}) {
  return {
    titleCandidates: ["早起一", "早起二", "早起三"],
    selectedTitleIndex: 0,
    body: "第一，早睡。第二，少看手机。",
    tags: ["效率", "早起"],
    intro: "普通简介",
    coverText: "普通封面",
    ...overrides,
  };
}

function tempRule(overrides: Partial<PlatformRuleProfile> = {}): PlatformRuleProfile {
  return {
    id: "temp-title-length",
    platform: "xiaohongshu",
    field: "title",
    label: "标题长度",
    metric: "max_length",
    threshold: 5,
    level: "soft",
    source: "测试来源",
    note: "以平台发布页实际提示为准",
    verified: false,
    updatedAt: new Date("2026-12-27T00:00:00.000Z"),
    ...overrides,
  };
}

describe("规则种子与检查服务", () => {
  it("幂等写入种子规则：已核对项为 hard 且带官方来源，未核对项为 soft 且待核实", async () => {
    await ensureRuleSeeds();
    await ensureRuleSeeds();

    const db = await getDb();
    const profiles = await db.select().from(platformRuleProfiles);
    const rules = await db.select().from(complianceRules);
    expect(profiles).toHaveLength(PLATFORM_RULE_PROFILES_SEED.length);
    expect(rules).toHaveLength(COMPLIANCE_RULES_SEED.length);

    for (const profile of profiles) {
      expect(profile.threshold).toBeGreaterThan(0);
      expect(profile.source.length).toBeGreaterThan(0);
      expect(profile.note.length).toBeGreaterThan(0);
      expect(profile.updatedAt.toISOString()).toBe("2026-12-27T00:00:00.000Z");
    }
    const verifiedProfiles = profiles.filter((profile) => profile.verified);
    expect(verifiedProfiles).toHaveLength(7);
    expect(verifiedProfiles.every((profile) => profile.level === "hard")).toBe(true);
    for (const profile of verifiedProfiles) {
      expect(profile.source).not.toContain("待核实");
    }
    for (const profile of profiles.filter((item) => !item.verified)) {
      expect(profile.level).toBe("soft");
      expect(profile.source).toContain("待核实");
    }
    expect(
      profiles.find((profile) => profile.platform === "xiaohongshu" && profile.field === "title"),
    ).toMatchObject({ threshold: 20, verified: true, level: "hard" });
    expect(
      profiles.find((profile) => profile.platform === "xiaohongshu" && profile.field === "body"),
    ).toMatchObject({ threshold: 1000, verified: true, level: "hard" });
    expect(
      profiles.find((profile) => profile.platform === "xiaohongshu" && profile.field === "tags"),
    ).toMatchObject({ threshold: 10, verified: true, level: "hard" });
    expect(
      profiles.find((profile) => profile.platform === "wechat" && profile.field === "title"),
    ).toMatchObject({ threshold: 32, verified: true, level: "hard" });
    expect(
      profiles.find((profile) => profile.platform === "wechat" && profile.field === "body"),
    ).toMatchObject({ threshold: 19999, verified: true, level: "hard" });
    expect(
      profiles.find((profile) => profile.platform === "wechat" && profile.field === "intro"),
    ).toMatchObject({ threshold: 120, verified: true, level: "hard" });
    expect(
      profiles.find((profile) => profile.platform === "shipinhao" && profile.field === "title"),
    ).toMatchObject({ threshold: 22, verified: false, level: "soft" });
    expect(
      profiles.find((profile) => profile.platform === "shipinhao" && profile.field === "body"),
    ).toMatchObject({ threshold: 1000, verified: true, level: "hard" });
    expect(profiles.some((profile) => profile.platform === "douyin")).toBe(true);

    const aiLabel = rules.find((rule) => rule.category === "ai_label");
    const copyright = rules.find((rule) => rule.category === "copyright");
    expect(aiLabel).toMatchObject({ matchType: "reminder", verified: true });
    expect(copyright).toMatchObject({ matchType: "reminder", verified: true });
    expect(aiLabel?.source).toContain("人工智能生成合成内容标识办法");
    expect(copyright?.source).toContain("著作权法");
    expect(
      rules.find((rule) => rule.category === "prohibited"),
    ).toMatchObject({ verified: false });
    expect(rules.find((rule) => rule.category === "ad_law")?.terms).toContain("全网第一");
  });

  it("按保存的平台版本检查规格与合规：硬上限拦截保存，软超限与合规结果随保存更新", async () => {
    const project = await createProject({ title: "早起方法", body: "母稿正文" });
    await initializeVariant({ projectId: project.id, platform: "xiaohongshu", mode: "blank" });
    await saveVariantWithSpecCheck(project.id, "xiaohongshu", variantPayload());

    const clean = await checkVariant(project.id, "xiaohongshu");
    expect(clean.spec.hasRules).toBe(true);
    expect(clean.spec.results.length).toBe(
      PLATFORM_RULE_PROFILES_SEED.filter((rule) => rule.platform === "xiaohongshu").length,
    );
    expect(clean.spec.results.every((result) => result.updatedAt instanceof Date)).toBe(true);
    const verifiedResults = clean.spec.results.filter((result) => result.verified);
    const unverifiedResults = clean.spec.results.filter((result) => !result.verified);
    expect(verifiedResults).toHaveLength(3);
    expect(verifiedResults.every((result) => result.level === "hard")).toBe(true);
    expect(unverifiedResults).toHaveLength(3);
    expect(
      unverifiedResults.every(
        (result) => result.level === "soft" && result.source.includes("待核实"),
      ),
    ).toBe(true);
    expect(clean.spec.results.find((result) => result.field === "title")).toMatchObject({
      current: 3,
      limit: 20,
      status: "pass",
      level: "hard",
      verified: true,
    });
    expect(clean.spec.results.find((result) => result.field === "title")?.source).toContain(
      "小红书创作服务平台发布页校验",
    );
    expect(clean.spec.warningCount).toBe(0);
    expect(clean.spec.hardCount).toBe(0);
    expect(clean.spec.advice).toContain("以平台发布页实际提示为准");
    expect(clean.compliance.hits).toEqual([]);
    expect(clean.compliance.reminders.map((reminder) => reminder.title)).toContain(
      "AI 生成内容标识提醒",
    );
    expect(clean.compliance.reminders.map((reminder) => reminder.title)).toContain(
      "版权/水印提示",
    );
    expect(clean.compliance.disclaimer).toContain("不是法律意见");

    const longTitle = "这是一个超过二十个字的标题用来测试硬上限拦截效果";
    const blocked = await saveVariantWithSpecCheck(
      project.id,
      "xiaohongshu",
      variantPayload({
        titleCandidates: [longTitle, "备选二", "备选三"],
        selectedTitleIndex: 0,
      }),
    ).catch((error: unknown) => error);
    expect(blocked).toBeInstanceOf(ContentHardLimitError);
    expect((blocked as ContentHardLimitError).violations[0]).toMatchObject({
      field: "title",
      label: "标题长度",
      current: longTitle.length,
      limit: 20,
      level: "hard",
      status: "exceeded",
    });
    const unchangedAfterBlock = await getVariant(project.id, "xiaohongshu");
    expect(unchangedAfterBlock?.titleCandidates[0]).toBe("早起一");

    const longIntro = "简".repeat(101);
    const riskBody = "这是全网第一的早起方法，加我微信了解。";
    await saveVariantWithSpecCheck(
      project.id,
      "xiaohongshu",
      variantPayload({
        body: riskBody,
        intro: longIntro,
      }),
    );

    const updated = await checkVariant(project.id, "xiaohongshu");
    const titleResult = updated.spec.results.find((result) => result.field === "title");
    expect(titleResult).toMatchObject({
      level: "hard",
      status: "pass",
      current: 3,
      limit: 20,
      verified: true,
    });
    const introResult = updated.spec.results.find((result) => result.field === "intro");
    expect(introResult).toMatchObject({
      level: "soft",
      status: "warning",
      current: longIntro.length,
      limit: 100,
      verified: false,
    });
    expect(introResult?.source).toContain("待核实");
    expect(updated.spec.warningCount).toBe(1);
    expect(updated.spec.hardCount).toBe(0);

    const absoluteHit = updated.compliance.hits.find((hit) => hit.matchedText === "全网第一");
    expect(absoluteHit).toMatchObject({
      field: "body",
      fieldLabel: "正文/口播稿",
      position: 2,
      end: 6,
      riskLevel: "high",
    });
    expect(absoluteHit?.suggestion).toContain("绝对化");
    expect(absoluteHit?.source).toContain("广告法");
    expect(absoluteHit?.verified).toBe(true);
    expect(updated.compliance.highRiskCount).toBe(1);
    const contactHit = updated.compliance.hits.find((hit) => hit.matchedText === "加我微信");
    expect(contactHit).toMatchObject({ riskLevel: "medium", field: "body", verified: false });
    expect(contactHit?.suggestion).toContain("联系方式");
    expect(contactHit?.source).toContain("待核实");
    expect(updated.compliance.hits[0].riskLevel).toBe("high");

    const specOnly = await checkVariantSpec(project.id, "xiaohongshu");
    expect(specOnly.warningCount).toBe(1);
    const complianceOnly = await checkVariantCompliance(project.id, "xiaohongshu");
    expect(complianceOnly.hits.length).toBeGreaterThanOrEqual(2);
  });

  it("软建议超限允许保存，已核实 hard 超限拦截并给出原因，等于上限允许保存", async () => {
    const project = await createProject({ title: "硬上限项目", body: "母稿" });
    await initializeVariant({ projectId: project.id, platform: "xiaohongshu", mode: "blank" });
    await saveVariant(project.id, "xiaohongshu", variantPayload({ titleCandidates: ["安全标题", "备选二", "备选三"], body: "保留正文" }));

    const softSaved = await saveVariantWithSpecCheck(
      project.id,
      "xiaohongshu",
      variantPayload({ titleCandidates: ["一二三四五六", "备选二", "备选三"], body: "软上限允许保存" }),
      [tempRule({ level: "soft", verified: true, source: "测试来源" })],
    );
    expect(softSaved.titleCandidates[0]).toBe("一二三四五六");
    expect(softSaved.body).toBe("软上限允许保存");

    const hardRules = [
      tempRule({
        level: "hard",
        verified: true,
        source: "平台官方发布页（2026-12-27 核对）",
      }),
    ];
    const blocked = await saveVariantWithSpecCheck(
      project.id,
      "xiaohongshu",
      variantPayload({ titleCandidates: ["一二三四五六", "备选二", "备选三"], body: "不应保存" }),
      hardRules,
    ).catch((error: unknown) => error);
    expect(blocked).toBeInstanceOf(ContentHardLimitError);
    const hardError = blocked as ContentHardLimitError;
    expect(hardError.violations).toHaveLength(1);
    expect(hardError.violations[0]).toMatchObject({
      label: "标题长度",
      current: 6,
      limit: 5,
      level: "hard",
      status: "exceeded",
    });
    expect(hardError.message).toContain("硬性规格超限");
    expect(hardError.message).toContain("标题长度");
    expect(hardError.message).toContain("6");
    expect(hardError.message).toContain("5");

    const unchanged = await getVariant(project.id, "xiaohongshu");
    expect(unchanged?.body).toBe("软上限允许保存");
    expect(unchanged?.titleCandidates[0]).toBe("一二三四五六");

    const equalSaved = await saveVariantWithSpecCheck(
      project.id,
      "xiaohongshu",
      variantPayload({ titleCandidates: ["一二三四五", "备选二", "备选三"], body: "等于上限可以保存" }),
      hardRules,
    );
    expect(equalSaved.titleCandidates[0]).toBe("一二三四五");
    expect(equalSaved.body).toBe("等于上限可以保存");

    const unverifiedHardSaved = await saveVariantWithSpecCheck(
      project.id,
      "xiaohongshu",
      variantPayload({ titleCandidates: ["一二三四五六", "备选二", "备选三"], body: "未核实降级为软建议" }),
      [tempRule({ level: "hard", verified: false, source: "待核实来源" })],
    );
    expect(unverifiedHardSaved.body).toBe("未核实降级为软建议");
  });

  it("拒绝非法参数、不存在的项目与未初始化的平台版本", async () => {
    const project = await createProject({ title: "检查校验", body: "正文" });
    await expect(checkVariantSpec("bad-id", "xiaohongshu")).rejects.toBeInstanceOf(
      ContentNotFoundError,
    );
    await expect(checkVariantSpec(randomUUID(), "xiaohongshu")).rejects.toBeInstanceOf(
      ContentNotFoundError,
    );
    await expect(checkVariantCompliance(project.id, "xiaohongshu")).rejects.toBeInstanceOf(
      ContentNotFoundError,
    );
    await expect(checkVariant(project.id, "xiaohongshu")).rejects.toBeInstanceOf(
      ContentNotFoundError,
    );
    await expect(checkVariantSpec(project.id, "unknown-platform")).rejects.toBeInstanceOf(
      ContentValidationError,
    );
    await expect(checkVariantCompliance(project.id, "unknown-platform")).rejects.toBeInstanceOf(
      ContentValidationError,
    );
  });
});
