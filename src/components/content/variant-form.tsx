"use client";

import { useActionState } from "react";
import { saveVariantAction, type SaveVariantState } from "@/app/actions/content";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { PlatformVariant } from "@/lib/content/service";
import { TITLE_CANDIDATE_COUNT } from "@/lib/content/validation";

export function VariantForm({ variant }: { variant: PlatformVariant }) {
  const [state, action, pending] = useActionState<SaveVariantState | undefined, FormData>(
    saveVariantAction,
    undefined,
  );

  return (
    <form action={action} noValidate className="flex flex-col gap-6">
      <input type="hidden" name="projectId" value={variant.projectId} />
      <input type="hidden" name="platform" value={variant.platform} />

      {state?.message && !state.saved ? (
        <Alert variant="destructive">
          <AlertDescription>{state.message}</AlertDescription>
        </Alert>
      ) : null}

      <fieldset className="flex flex-col gap-3">
        <legend className="mb-1 text-[13px] font-medium tracking-wide text-muted-foreground">
          标题候选
        </legend>
        {Array.from({ length: TITLE_CANDIDATE_COUNT }, (_, index) => {
          const error = state?.errors?.titleCandidates?.[index];
          return (
            <div
              key={index}
              className="flex flex-col gap-2.5 rounded-[14px] border border-border/70 bg-[var(--color-surface-muted)]/50 p-4 transition-colors duration-[var(--motion-duration-fast)] focus-within:border-ring/40 focus-within:bg-card/80"
            >
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <Label htmlFor={`title-${index}`} className="shrink-0 sm:w-24">
                  标题候选 {index + 1}
                </Label>
                <Input
                  id={`title-${index}`}
                  name={`title${index}`}
                  defaultValue={variant.titleCandidates[index] ?? ""}
                  aria-invalid={error ? true : undefined}
                  aria-describedby={error ? `title-${index}-error` : undefined}
                />
              </div>
              {error ? (
                <p id={`title-${index}-error`} className="text-sm text-destructive">
                  {error}
                </p>
              ) : null}
              <label className="flex w-fit cursor-pointer items-center gap-2 rounded-full border border-transparent px-2.5 py-1.5 text-sm text-muted-foreground transition-colors duration-[var(--motion-duration-fast)] has-[:checked]:border-[color-mix(in_oklab,var(--color-brand)_22%,transparent)] has-[:checked]:bg-[var(--color-brand-soft)] has-[:checked]:text-foreground">
                <input
                  type="radio"
                  name="selectedTitleIndex"
                  value={index}
                  defaultChecked={variant.selectedTitleIndex === index}
                  className="size-4 accent-primary"
                />
                选定标题 {index + 1}
              </label>
            </div>
          );
        })}
        {state?.errors?.selectedTitleIndex ? (
          <p className="text-sm text-destructive">{state.errors.selectedTitleIndex}</p>
        ) : null}
      </fieldset>

      <div className="flex flex-col gap-2">
        <Label htmlFor="variant-body">正文/口播稿</Label>
        <Textarea
          id="variant-body"
          name="body"
          rows={12}
          defaultValue={variant.body}
          className="min-h-56"
          aria-invalid={state?.errors?.body ? true : undefined}
          aria-describedby={state?.errors?.body ? "variant-body-error" : undefined}
        />
        {state?.errors?.body ? (
          <p id="variant-body-error" className="text-sm text-destructive">
            {state.errors.body}
          </p>
        ) : null}
      </div>

      <div className="grid gap-5 sm:grid-cols-2">
        <div className="flex flex-col gap-2">
          <Label htmlFor="variant-tags">标签</Label>
          <Textarea
            id="variant-tags"
            name="tags"
            rows={3}
            defaultValue={variant.tags.join("\n")}
            placeholder="每行一个，或用逗号分隔"
            aria-invalid={state?.errors?.tags ? true : undefined}
            aria-describedby="variant-tags-hint"
          />
          <p id="variant-tags-hint" className="text-xs text-muted-foreground">
            每行一个标签，也可以用逗号分隔。
          </p>
          {state?.errors?.tags ? (
            <p className="text-sm text-destructive">{state.errors.tags}</p>
          ) : null}
        </div>

        <div className="flex flex-col gap-2">
          <Label htmlFor="variant-cover-text">封面文案</Label>
          <Textarea
            id="variant-cover-text"
            name="coverText"
            rows={3}
            defaultValue={variant.coverText}
            aria-invalid={state?.errors?.coverText ? true : undefined}
            aria-describedby={state?.errors?.coverText ? "variant-cover-error" : undefined}
          />
          {state?.errors?.coverText ? (
            <p id="variant-cover-error" className="text-sm text-destructive">
              {state.errors.coverText}
            </p>
          ) : null}
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <Label htmlFor="variant-intro">简介</Label>
        <Textarea
          id="variant-intro"
          name="intro"
          rows={3}
          defaultValue={variant.intro}
          aria-invalid={state?.errors?.intro ? true : undefined}
          aria-describedby={state?.errors?.intro ? "variant-intro-error" : undefined}
        />
        {state?.errors?.intro ? (
          <p id="variant-intro-error" className="text-sm text-destructive">
            {state.errors.intro}
          </p>
        ) : null}
      </div>

      <div className="flex flex-wrap items-center gap-3 border-t border-border/60 pt-5">
        <Button type="submit" disabled={pending}>
          {pending ? "保存中…" : "保存平台版本"}
        </Button>
        {state?.saved && state.message ? (
          <p
            role="status"
            className="motion-capsule-in rounded-full border border-border/70 bg-[var(--color-success-soft)] px-3 py-1.5 text-sm font-medium text-[var(--color-success)]"
          >
            {state.message}
          </p>
        ) : null}
      </div>
    </form>
  );
}
