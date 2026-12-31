"use client";

import { useActionState, useState } from "react";
import {
  updateProjectContentAction,
  type ProjectFormState,
} from "@/app/actions/projects";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

export function ProjectContentEditor({
  projectId,
  initialTitle,
  initialBody,
}: {
  projectId: string;
  initialTitle: string;
  initialBody: string;
}) {
  const [state, action, pending] = useActionState<ProjectFormState | undefined, FormData>(
    updateProjectContentAction,
    undefined,
  );
  const [title, setTitle] = useState(initialTitle);
  const [body, setBody] = useState(initialBody);

  return (
    <form action={action} noValidate className="flex flex-col gap-4">
      <input type="hidden" name="projectId" value={projectId} />
      {state?.message && !state.errors ? (
        <Alert>
          <AlertDescription>{state.message}</AlertDescription>
        </Alert>
      ) : null}
      {state?.message && state.errors ? (
        <Alert variant="destructive">
          <AlertDescription>{state.message}</AlertDescription>
        </Alert>
      ) : null}

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="project-title">作品标题</Label>
        <Input
          id="project-title"
          name="title"
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          aria-invalid={state?.errors?.title ? true : undefined}
        />
        {state?.errors?.title ? (
          <p className="text-sm text-destructive">{state.errors.title}</p>
        ) : null}
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="project-body">作品正文或口播稿</Label>
        <Textarea
          id="project-body"
          name="body"
          rows={10}
          value={body}
          data-testid="project-body-editor"
          onChange={(event) => setBody(event.target.value)}
          aria-invalid={state?.errors?.body ? true : undefined}
        />
        {state?.errors?.body ? (
          <p className="text-sm text-destructive">{state.errors.body}</p>
        ) : null}
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" size="sm" disabled={pending}>
          {pending ? "保存中…" : "保存作品信息"}
        </Button>
      </div>
    </form>
  );
}
