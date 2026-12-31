"use client";

import Link from "next/link";
import { useActionState } from "react";
import { createProjectAction, type ProjectFormState } from "@/app/actions/projects";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

export function ProjectForm() {
  const [state, action, pending] = useActionState<ProjectFormState | undefined, FormData>(
    createProjectAction,
    undefined,
  );

  return (
    <form action={action} noValidate className="flex flex-col gap-5">
      {state?.message ? (
        <Alert variant="destructive">
          <AlertDescription>{state.message}</AlertDescription>
        </Alert>
      ) : null}

      <div className="flex flex-col gap-2">
        <Label htmlFor="title">作品标题</Label>
        <Input
          id="title"
          name="title"
          placeholder="例如：关于早起的三件事"
          aria-invalid={state?.errors?.title ? true : undefined}
          aria-describedby={state?.errors?.title ? "title-error" : undefined}
        />
        {state?.errors?.title ? (
          <p id="title-error" className="text-sm text-destructive">
            {state.errors.title}
          </p>
        ) : null}
      </div>

      <div className="flex flex-col gap-2">
        <Label htmlFor="body">正文/口播稿</Label>
        <Textarea
          id="body"
          name="body"
          rows={12}
          placeholder="粘贴你的作品正文或口播稿，后续会基于它生成各各平台内容。"
          className="min-h-56"
          aria-invalid={state?.errors?.body ? true : undefined}
          aria-describedby={state?.errors?.body ? "body-error" : undefined}
        />
        {state?.errors?.body ? (
          <p id="body-error" className="text-sm text-destructive">
            {state.errors.body}
          </p>
        ) : null}
      </div>

      <div className="flex flex-wrap items-center gap-2.5 pt-1">
        <Button type="submit" disabled={pending}>
          {pending ? "保存中…" : "保存内容项目"}
        </Button>
        <Link href="/workspace" className={buttonVariants({ variant: "outline" })}>
          取消
        </Link>
      </div>
    </form>
  );
}
