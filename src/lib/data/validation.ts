import { z } from "zod";
import { fieldText } from "@/lib/shared/forms";

export const CLEAR_ALL_CONFIRMATION_TEXT = "清空全部数据";

export const clearAllDataInputSchema = z
  .object({
    confirmation: z.string().trim(),
    secondConfirm: z.string().trim(),
  })
  .strict()
  .superRefine((value, ctx) => {
    if (value.confirmation !== CLEAR_ALL_CONFIRMATION_TEXT) {
      ctx.addIssue({
        code: "custom",
        path: ["confirmation"],
        message: `请输入确认文本「${CLEAR_ALL_CONFIRMATION_TEXT}」。`,
      });
    }
    if (value.secondConfirm !== "true") {
      ctx.addIssue({
        code: "custom",
        path: ["secondConfirm"],
        message: "需要二次确认后才能清空全部数据。",
      });
    }
  });

export type ClearAllDataInput = z.infer<typeof clearAllDataInputSchema>;

export function parseClearAllDataForm(
  formData: FormData,
): { ok: true; data: ClearAllDataInput } | { ok: false; message: string } {
  const parsed = clearAllDataInputSchema.safeParse({
    confirmation: fieldText(formData, "confirmation"),
    secondConfirm: fieldText(formData, "secondConfirm"),
  });
  if (!parsed.success) {
    return {
      ok: false,
      message: parsed.error.issues[0]?.message ?? "清空确认参数无效。",
    };
  }
  return { ok: true, data: parsed.data };
}
