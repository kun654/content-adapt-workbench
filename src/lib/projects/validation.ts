import { z } from "zod";

// 限制单次输入长度，避免超长作品正文带来模型调用与存储成本（spec 成本控制）。
export const projectSchema = z.object({
  title: z
    .string({ error: "请填写作品标题" })
    .trim()
    .min(1, { error: "请填写作品标题" })
    .max(100, { error: "标题不能超过 100 个字" }),
  body: z
    .string({ error: "请填写作品正文或口播稿" })
    .trim()
    .min(1, { error: "请填写作品正文或口播稿" })
    .max(50000, { error: "正文不能超过 50000 个字" }),
});

export type ProjectInput = z.infer<typeof projectSchema>;

export type ProjectFieldErrors = {
  title?: string;
  body?: string;
};

export const projectIdSchema = z.string().uuid();

export function toProjectFieldErrors(error: z.ZodError): ProjectFieldErrors {
  const errors: ProjectFieldErrors = {};
  for (const issue of error.issues) {
    const field = issue.path[0];
    if ((field === "title" || field === "body") && !errors[field]) {
      errors[field] = issue.message;
    }
  }
  return errors;
}
