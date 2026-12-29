"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import {
  CommentsError,
  clearComments,
  convertCommentInsightToInspiration,
  deleteComment,
  generateAndSaveCommentInsights,
} from "@/lib/comments";
import { ConnectorRequestError, requestConnectorSyncComments } from "@/lib/connector/client";
import { getDb } from "@/lib/db";
import { fieldText } from "@/lib/shared/forms";

export type CommentsActionState = {
  ok?: boolean;
  message?: string;
};

export async function syncCommentsAction(
  _previousState: CommentsActionState | undefined,
  formData: FormData,
): Promise<CommentsActionState> {
  const platform = fieldText(formData, "platform");
  try {
    const outcome = await requestConnectorSyncComments(platform, "manual");
    revalidatePath("/comments");
    return { ok: outcome.ok, message: outcome.message };
  } catch (error) {
    if (error instanceof ConnectorRequestError) {
      return { ok: false, message: error.message };
    }
    return { ok: false, message: "触发评论同步失败，请确认连接器正在本机运行。" };
  }
}

export async function generateCommentInsightsAction(): Promise<void> {
  const db = await getDb();
  generateAndSaveCommentInsights(db);
  revalidatePath("/comments");
}

export async function convertCommentInsightAction(formData: FormData): Promise<void> {
  const db = await getDb();
  let message = "";
  try {
    const item = convertCommentInsightToInspiration(db, fieldText(formData, "insightKey"));
    message = `已将洞察转为灵感：「${item.title}」。`;
  } catch (error) {
    if (!(error instanceof CommentsError)) throw error;
    redirect(`/comments?error=${encodeURIComponent(error.message)}`);
  }
  revalidatePath("/comments");
  revalidatePath("/research");
  redirect(`/comments?message=${encodeURIComponent(message)}`);
}

export async function deleteCommentAction(formData: FormData): Promise<void> {
  const db = await getDb();
  try {
    deleteComment(db, fieldText(formData, "commentId"));
  } catch (error) {
    if (!(error instanceof CommentsError)) throw error;
  }
  revalidatePath("/comments");
}

export async function clearCommentsAction(): Promise<void> {
  const db = await getDb();
  clearComments(db);
  revalidatePath("/comments");
}
