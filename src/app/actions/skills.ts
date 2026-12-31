"use server";

import { revalidatePath } from "next/cache";
import { getDb } from "@/lib/db";
import {
  createCustomSkill,
  deleteCustomSkill,
  duplicateSkill,
  importSkillMarkdown,
  setSkillEnabled,
  SkillError,
  updateCustomSkill,
} from "@/lib/skills";
import { fieldText } from "@/lib/shared/forms";

export type SkillFormActionState = {
  ok?: boolean;
  message?: string;
  conflict?: boolean;
};

function parseAppliesTo(formData: FormData): string[] {
  return formData
    .getAll("appliesTo")
    .map((value) => (typeof value === "string" ? value : ""))
    .filter(Boolean);
}

function parseTools(formData: FormData): string[] | null {
  const raw = fieldText(formData, "tools");
  const list = raw
    .split(/[\r\n,]+/)
    .map((item) => item.trim())
    .filter(Boolean);
  return list.length > 0 ? list : null;
}

export async function createSkillAction(
  _previousState: SkillFormActionState | undefined,
  formData: FormData,
): Promise<SkillFormActionState> {
  const db = await getDb();
  try {
    const skill = createCustomSkill(db, {
      slug: fieldText(formData, "slug").trim(),
      name: fieldText(formData, "name"),
      description: fieldText(formData, "description"),
      body: fieldText(formData, "body"),
      appliesTo: parseAppliesTo(formData),
      tools: parseTools(formData),
      triggerText: fieldText(formData, "triggerText"),
      enabled: formData.get("enabled") !== "false",
    });
    revalidatePath("/settings/skills");
    return {
      ok: true,
      message: `技能「${skill.name}」已创建（${skill.slug} v${skill.version}）。`,
    };
  } catch (error) {
    if (error instanceof SkillError) {
      return { ok: false, message: error.message, conflict: error.code === "conflict" };
    }
    return { ok: false, message: "技能保存失败，请稍后重试。" };
  }
}

export async function updateSkillAction(
  _previousState: SkillFormActionState | undefined,
  formData: FormData,
): Promise<SkillFormActionState> {
  const db = await getDb();
  const expectedVersion = Number(fieldText(formData, "expectedVersion").trim());
  if (!Number.isInteger(expectedVersion) || expectedVersion < 1) {
    return { ok: false, message: "技能版本无效，请刷新页面后重试。" };
  }
  try {
    const result = updateCustomSkill(db, {
      skillId: fieldText(formData, "skillId"),
      expectedVersion,
      name: fieldText(formData, "name"),
      description: fieldText(formData, "description"),
      body: fieldText(formData, "body"),
      appliesTo: parseAppliesTo(formData),
      tools: parseTools(formData),
      triggerText: fieldText(formData, "triggerText"),
      ...(formData.get("enabled") === null
        ? {}
        : { enabled: fieldText(formData, "enabled") !== "false" }),
    });
    revalidatePath("/settings/skills");
    return {
      ok: true,
      message: `技能「${result.skill.name}」已保存为 v${result.skill.version}。`,
    };
  } catch (error) {
    if (error instanceof SkillError) {
      return { ok: false, message: error.message, conflict: error.code === "conflict" };
    }
    return { ok: false, message: "技能保存失败，请稍后重试。" };
  }
}

export async function toggleSkillAction(formData: FormData): Promise<void> {
  const db = await getDb();
  const skillId = fieldText(formData, "skillId");
  const enabled = fieldText(formData, "enabled") === "true";
  try {
    setSkillEnabled(db, { skillId, enabled });
  } catch (error) {
    if (!(error instanceof SkillError)) {
      throw error;
    }
  }
  revalidatePath("/settings/skills");
}

export async function duplicateSkillAction(
  _previousState: SkillFormActionState | undefined,
  formData: FormData,
): Promise<SkillFormActionState> {
  const db = await getDb();
  try {
    const skill = duplicateSkill(db, {
      skillId: fieldText(formData, "skillId"),
      name: fieldText(formData, "name") || undefined,
    });
    revalidatePath("/settings/skills");
    return { ok: true, message: `已复制为自定义技能「${skill.name}」（v1）。` };
  } catch (error) {
    if (error instanceof SkillError) {
      return { ok: false, message: error.message };
    }
    return { ok: false, message: "技能复制失败，请稍后重试。" };
  }
}

export async function deleteSkillAction(
  _previousState: SkillFormActionState | undefined,
  formData: FormData,
): Promise<SkillFormActionState> {
  const db = await getDb();
  try {
    const removed = deleteCustomSkill(db, { skillId: fieldText(formData, "skillId") });
    revalidatePath("/settings/skills");
    return { ok: true, message: `已删除技能「${removed.name}」。` };
  } catch (error) {
    if (error instanceof SkillError) {
      return { ok: false, message: error.message };
    }
    return { ok: false, message: "技能删除失败，请稍后重试。" };
  }
}

export async function importSkillAction(
  _previousState: SkillFormActionState | undefined,
  formData: FormData,
): Promise<SkillFormActionState> {
  const db = await getDb();
  try {
    const file = formData.get("file");
    if (!(file instanceof File) || file.size === 0) {
      return { ok: false, message: "请选择要导入的 .md 技能文件。" };
    }
    if (file.size > 64 * 1024) {
      return { ok: false, message: "技能文件不能超过 64 KB。" };
    }
    const content = await file.text();
    const skill = importSkillMarkdown(db, { fileName: file.name, content });
    revalidatePath("/settings/skills");
    return {
      ok: true,
      message: `已导入技能「${skill.name}」（${skill.slug} v${skill.version}）。`,
    };
  } catch (error) {
    if (error instanceof SkillError) {
      return { ok: false, message: error.message };
    }
    return { ok: false, message: "技能导入失败，请检查文件格式后重试。" };
  }
}
