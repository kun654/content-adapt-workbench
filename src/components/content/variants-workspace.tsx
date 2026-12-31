"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, ChevronDown, Sparkles } from "lucide-react";
import {
  generateSelectedVariantsAction,
  type SerializedVariant,
} from "@/app/actions/content";
import { AiVariantActions, type AiVariantAvailability } from "@/components/content/ai-variant-actions";
import { VariantCheckPanel } from "@/components/content/variant-check-panel";
import { VariantEditor } from "@/components/content/variant-editor";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { PlatformBadge } from "@/components/shared/platform-badge";
import { PLATFORMS, type PlatformId } from "@/lib/content/platforms";
import type { VariantCheckReport } from "@/lib/content/rules/types";

export function VariantsWorkspace({
  projectId,
  title,
  initialVariants,
  initialActivePlatform,
  checks,
  availability,
  coverPreview,
  coverKind,
}: {
  projectId: string;
  title: string;
  initialVariants: SerializedVariant[];
  initialActivePlatform: PlatformId;
  checks: Record<string, VariantCheckReport>;
  availability: AiVariantAvailability;
  coverPreview: string | null;
  coverKind: "video" | "image";
}) {
  const router = useRouter();
  const [selectedPlatforms, setSelectedPlatforms] = useState<PlatformId[]>(
    PLATFORMS.map((platform) => platform.id),
  );
  const [activePlatform, setActivePlatform] = useState<PlatformId>(initialActivePlatform);
  const variants = useMemo(
    () => Object.fromEntries(initialVariants.map((variant) => [variant.platform, variant])) as Record<string, SerializedVariant>,
    [initialVariants],
  );
  const [generateBusy, setGenerateBusy] = useState(false);
  const [generateMessage, setGenerateMessage] = useState<string | null>(null);
  const [generateError, setGenerateError] = useState<string | null>(null);
  const [savedMessage, setSavedMessage] = useState<string | null>(null);

  const togglePlatform = (platform: PlatformId) => {
    setSavedMessage(null);
    setSelectedPlatforms((current) => {
      const next = current.includes(platform)
        ? current.filter((item) => item !== platform)
        : [...current, platform];
      if (!next.includes(activePlatform)) {
        setActivePlatform(next[0] ?? PLATFORMS[0].id);
        setSavedMessage(null);
      }
      return next;
    });
    setGenerateMessage(null);
    setGenerateError(null);
  };

  const toggleAllPlatforms = () => {
    if (selectedPlatforms.length === PLATFORMS.length) {
      setSelectedPlatforms([]);
    } else {
      setSelectedPlatforms(PLATFORMS.map((platform) => platform.id));
    }
    setGenerateMessage(null);
    setGenerateError(null);
  };

  const batchGenerate = async (targets: PlatformId[]) => {
    if (targets.length === 0) {
      setGenerateError("先在上方勾选要发布的平台");
      return;
    }
    setGenerateBusy(true);
    setGenerateError(null);
    setGenerateMessage(null);
    setSavedMessage(null);
    const formData = new FormData();
    formData.set("projectId", projectId);
    for (const platform of targets) formData.append("platforms", platform);
    const result = await generateSelectedVariantsAction(undefined, formData);
    setGenerateBusy(false);
    if (!result.ok) {
      setGenerateError(result.message ?? "生成失败，请稍后重试。");
      return;
    }
    if (!targets.includes(activePlatform)) setActivePlatform(targets[0]);
    setGenerateMessage(result.message ?? "已生成");
    router.refresh();
  };

  const missingPlatforms = useMemo(
    () => selectedPlatforms.filter((platform) => !variants[platform]),
    [selectedPlatforms, variants],
  );
  const generatedCount = selectedPlatforms.filter((platform) => variants[platform]).length;
  const activeConfig = PLATFORMS.find((platform) => platform.id === activePlatform) ?? PLATFORMS[0];
  const activeVariant = variants[activePlatform];
  const activeCheck = checks[activePlatform];

  return (
    <div className="flex flex-col gap-5">
      <section className="flex flex-col gap-4 border border-border bg-card p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-[17px] font-bold tracking-[-0.01em]">各平台内容</h2>
          <span className="text-xs text-muted-foreground">
            可多选平台批量生成，再逐个平台调整标题、正文、标签与封面
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium text-muted-foreground">发布平台</span>
          {PLATFORMS.map((platform) => {
            const selected = selectedPlatforms.includes(platform.id);
            return (
              <button
                key={platform.id}
                type="button"
                aria-pressed={selected}
                onClick={() => togglePlatform(platform.id)}
                className={`inline-flex min-h-8 items-center gap-1.5 rounded-[3px] border px-2.5 text-[13px] font-medium transition-colors ${
                  selected
                    ? "border-[var(--color-ink)] bg-[var(--color-ink)] text-[var(--color-canvas)]"
                    : "border-border bg-card text-muted-foreground hover:text-foreground"
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`flex size-3.5 items-center justify-center rounded-[2px] border ${
                    selected ? "border-white/60 bg-white/15" : "border-border"
                  }`}
                >
                  {selected ? <Check className="size-2.5" aria-hidden="true" /> : null}
                </span>
                <PlatformBadge platform={platform.id} size="sm" showName={false} />
                {platform.name}
              </button>
            );
          })}
          <button
            type="button"
            onClick={toggleAllPlatforms}
            className="text-[12.5px] font-medium text-[var(--color-brand-ink)] hover:underline"
          >
            {selectedPlatforms.length === PLATFORMS.length ? "取消全选" : "全选"}
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-b border-border py-3">
          <span className="text-[13px] text-muted-foreground">
            {selectedPlatforms.length === 0 ? (
              "未选择平台"
            ) : (
              <>
                已选 <b className="text-foreground">{selectedPlatforms.length}</b> 个平台，其中{" "}
                <b className="text-foreground">{generatedCount}</b> 个已生成
                {missingPlatforms.length > 0 ? (
                  <>
                    ，<b className="text-foreground">{missingPlatforms.length}</b> 个待生成
                  </>
                ) : null}
              </>
            )}
          </span>
          <Button
            type="button"
            size="sm"
            onClick={() => void batchGenerate(selectedPlatforms)}
            disabled={generateBusy || selectedPlatforms.length === 0}
          >
            <Sparkles className="size-3.5" aria-hidden="true" />
            {generateBusy
              ? "生成中…"
              : missingPlatforms.length === 0 && selectedPlatforms.length > 0
                ? "重新检查所选内容"
                : "批量生成所选内容"}
          </Button>
        </div>

        {generateError ? (
          <Alert variant="destructive">
            <AlertDescription>{generateError}</AlertDescription>
          </Alert>
        ) : null}
        {generateMessage ? (
          <p role="status" className="text-xs font-medium text-[var(--color-success)]">
            {generateMessage}
          </p>
        ) : null}

        {selectedPlatforms.length === 0 ? (
          <div className="rounded-none border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">
            先在上方勾选平台，可一次勾选多个。
          </div>
        ) : (
          <div className="flex flex-col gap-4">
            <div role="tablist" aria-label="平台内容标签" className="flex flex-wrap gap-1.5">
              {selectedPlatforms.map((platformId) => {
                const config = PLATFORMS.find((item) => item.id === platformId)!;
                const hasContent = Boolean(variants[platformId]);
                const active = activePlatform === platformId;
                return (
                  <button
                    key={platformId}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => {
                      setActivePlatform(platformId);
                      setSavedMessage(null);
                    }}
                    className={`inline-flex min-h-8 items-center gap-1.5 rounded-[3px] border px-2.5 text-[12.5px] font-medium transition-colors ${
                      active
                        ? "border-[var(--color-ink)] bg-[var(--color-surface)] text-foreground"
                        : "border-border bg-card text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className={`size-1.5 rounded-full ${hasContent ? "bg-[var(--color-success)]" : "bg-[var(--color-warning)]"}`}
                    />
                    <PlatformBadge platform={platformId} size="sm" showName={false} />
                    {config.name}
                    <span className="text-[10.5px] font-normal text-muted-foreground">
                      {hasContent ? "已生成" : "待生成"}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="border border-border bg-[var(--color-surface)] p-4">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-[15px] font-bold tracking-[-0.01em]">
                  {activeConfig.name}内容
                </h3>
                <span className="text-xs text-muted-foreground">{activeConfig.fieldHint}</span>
              </div>
              {savedMessage ? (
                <p role="status" className="mb-3 text-xs font-medium text-[var(--color-success)]">
                  {savedMessage}
                </p>
              ) : null}
              {!activeVariant ? (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-none border border-dashed border-border px-4 py-6">
                  <span className="inline-flex items-center gap-2 text-sm text-muted-foreground">
                    <PlatformBadge platform={activePlatform} size="sm" />
                    {activeConfig.name} 还没有内容
                  </span>
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => void batchGenerate([activePlatform])}
                    disabled={generateBusy}
                  >
                    <Sparkles className="size-3.5" aria-hidden="true" />
                    为{activeConfig.name}生成内容
                  </Button>
                </div>
              ) : (
                <VariantEditor
                  key={`${activePlatform}-${activeVariant.title}-${activeVariant.body}`}
                  projectId={projectId}
                  platform={activePlatform}
                  platformName={activeConfig.name}
                  variant={activeVariant}
                  coverPreview={coverPreview}
                  coverKind={coverKind}
                  title={title}
                  showSavedMessage={false}
                  onSaving={() => setSavedMessage(null)}
                  onSaved={(_next, message) => {
                    setSavedMessage(message);
                    router.refresh();
                  }}
                />
              )}
            </div>
          </div>
        )}
      </section>

      <details
        data-testid="ai-variant-fold"
        className="group rounded-none border border-border bg-card"
      >
        <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-5 py-4 outline-none [&::-webkit-details-marker]:hidden">
          <span className="flex min-w-0 flex-col gap-0.5">
            <span className="text-base font-semibold tracking-tight">AI 生成与合规建议</span>
            <span className="text-xs text-muted-foreground">
              可选：对当前平台重新生成或获取 AI 合规建议，展开查看
            </span>
          </span>
          <ChevronDown
            className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180"
            aria-hidden="true"
          />
        </summary>
        <div className="border-t border-border p-5">
          <AiVariantActions
            projectId={projectId}
            platform={activePlatform}
            platformName={activeConfig.name}
            hasActiveVariant={Boolean(activeVariant)}
            availability={availability}
          />
        </div>
      </details>

      <details
        data-testid="variant-check-fold"
        className="group rounded-none border border-border bg-card"
      >
        <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-5 py-4 outline-none [&::-webkit-details-marker]:hidden">
          <span className="flex min-w-0 flex-col gap-0.5">
            <span className="text-base font-semibold tracking-tight">发布前检查与合规建议</span>
            <span className="text-xs text-muted-foreground">
              {activeCheck
                ? `${activePlatformName(activePlatform)}：硬上限超限 ${activeCheck.spec.hardCount} · 合规命中 ${activeCheck.compliance.hits.length}`
                : "生成并保存内容后可查看规格与合规检查"}
            </span>
          </span>
          <ChevronDown
            className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180"
            aria-hidden="true"
          />
        </summary>
        <div className="border-t border-border p-5">
          {activeVariant && activeCheck ? (
            <VariantCheckPanel
              projectId={projectId}
              platform={activePlatform}
              report={activeCheck}
            />
          ) : (
            <p className="text-sm leading-relaxed text-muted-foreground">
              生成并保存该平台内容后，这里会显示规格与合规检查结果。
            </p>
          )}
        </div>
      </details>
    </div>
  );
}

function activePlatformName(platformId: string): string {
  return PLATFORMS.find((platform) => platform.id === platformId)?.name ?? platformId;
}
