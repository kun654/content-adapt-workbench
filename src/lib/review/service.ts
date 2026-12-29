import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { getDb, type Database } from "@/lib/db";
import { projectReviewAdvice } from "@/lib/db/schema";
import { checkVariant } from "@/lib/content/rules/service";
import { listVariants } from "@/lib/content/service";
import { buildCommentInsights } from "@/lib/comments/insights";
import { listComments } from "@/lib/comments/service";
import { getProject } from "@/lib/projects/service";
import { projectIdSchema } from "@/lib/projects/validation";
import { listProjectReceipts } from "@/lib/publish/receipts";
import { listProjectCalendarEntries } from "@/lib/publish/schedule";
import { listInspirationItems } from "@/lib/research/service";
import { getProjectTrafficSummary } from "@/lib/traffic/service";
import { buildProjectReview } from "./build";
import {
  ReviewNotFoundError,
  ReviewValidationError,
  type ProjectReview,
  type ProjectReviewAiAdvice,
} from "./types";

export type ProjectReviewAdviceRecord = {
  narrative: string;
  suggestions: string[];
  model: string;
  generatedAt: Date;
};

const adviceColumns = {
  projectId: projectReviewAdvice.projectId,
  narrative: projectReviewAdvice.narrative,
  suggestionsJson: projectReviewAdvice.suggestionsJson,
  model: projectReviewAdvice.model,
  generatedAt: projectReviewAdvice.generatedAt,
};

function toAdviceRecord(
  row: {
    narrative: string;
    suggestionsJson: string[];
    model: string;
    generatedAt: Date;
  },
): ProjectReviewAdviceRecord {
  return {
    narrative: row.narrative,
    suggestions: row.suggestionsJson,
    model: row.model,
    generatedAt: row.generatedAt,
  };
}

export function getProjectReviewAdvice(
  db: Database,
  projectId: string,
): ProjectReviewAdviceRecord | null {
  const row = db
    .select(adviceColumns)
    .from(projectReviewAdvice)
    .where(eq(projectReviewAdvice.projectId, projectId))
    .get();
  return row ? toAdviceRecord(row) : null;
}

export function saveProjectReviewAdvice(
  db: Database,
  input: {
    projectId: string;
    narrative: string;
    suggestions: string[];
    model: string;
    generatedAt?: Date;
  },
): ProjectReviewAdviceRecord {
  const now = new Date();
  const generatedAt = input.generatedAt ?? now;
  const existing = db
    .select({ projectId: projectReviewAdvice.projectId })
    .from(projectReviewAdvice)
    .where(eq(projectReviewAdvice.projectId, input.projectId))
    .get();
  if (existing) {
    db.update(projectReviewAdvice)
      .set({
        narrative: input.narrative,
        suggestionsJson: input.suggestions,
        model: input.model,
        generatedAt,
        updatedAt: now,
      })
      .where(eq(projectReviewAdvice.projectId, input.projectId))
      .run();
  } else {
    db.insert(projectReviewAdvice)
      .values({
        id: randomUUID(),
        projectId: input.projectId,
        narrative: input.narrative,
        suggestionsJson: input.suggestions,
        model: input.model,
        generatedAt,
        createdAt: now,
        updatedAt: now,
      })
      .run();
  }
  return { narrative: input.narrative, suggestions: input.suggestions, model: input.model, generatedAt };
}

export async function getProjectReview(
  projectId: string,
  now: Date = new Date(),
): Promise<ProjectReview> {
  if (!projectIdSchema.safeParse(projectId).success) {
    throw new ReviewValidationError("项目 ID 无效");
  }
  const project = await getProject(projectId);
  if (!project) {
    throw new ReviewNotFoundError("项目不存在");
  }
  const db = await getDb();
  const [variants, scheduleEntries, receipts, traffic] = await Promise.all([
    listVariants(projectId),
    listProjectCalendarEntries(projectId),
    listProjectReceipts(projectId),
    getProjectTrafficSummary(projectId),
  ]);
  const storedAdvice = getProjectReviewAdvice(db, projectId);
  const comments = listComments(db, { contentProjectId: projectId, limit: 5000 });
  const commentInsights =
    comments.length > 0 ? buildCommentInsights(comments, now) : null;
  const inspirations = listInspirationItems(db, { projectId, limit: 50 });
  const checks = await Promise.all(
    variants.map((variant) => checkVariant(projectId, variant.platform)),
  );

  const review = buildProjectReview({
    project: { id: project.id, title: project.title, status: project.status },
    variants: variants.map((variant, index) => ({
      platform: variant.platform,
      selectedTitle:
        variant.titleCandidates[variant.selectedTitleIndex] ??
        variant.titleCandidates[0] ??
        "",
      status: variant.status,
      batch: variant.batch,
      updatedAt: variant.updatedAt,
      check: {
        specHardCount: checks[index].spec.hardCount,
        specWarningCount: checks[index].spec.warningCount,
        complianceHighCount: checks[index].compliance.highRiskCount,
        complianceHitCount: checks[index].compliance.hits.length,
      },
    })),
    scheduleEntries: scheduleEntries.map((entry) => ({
      platform: entry.platform,
      scheduledAt: entry.scheduledAt,
    })),
    receipts: receipts.map((receipt) => ({
      platform: receipt.platform,
      status: receipt.status,
      publishedAt: receipt.publishedAt,
      link: receipt.link,
      source: receipt.source,
      updatedAt: receipt.updatedAt,
    })),
    traffic,
    comments,
    commentInsights,
    inspirations: inspirations.map((item) => ({
      id: item.id,
      title: item.title,
      sourceType: item.sourceType,
      status: item.status,
    })),
    now,
  });

  const aiAdvice: ProjectReviewAiAdvice | null =
    review.hasAnyData && storedAdvice
      ? {
          narrative: storedAdvice.narrative,
          suggestions: storedAdvice.suggestions,
          model: storedAdvice.model,
          generatedAt: storedAdvice.generatedAt.toISOString(),
        }
      : null;

  return {
    ...review,
    aiAdvice,
  };
}
