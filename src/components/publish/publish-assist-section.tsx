"use client";

import { useActionState } from "react";
import {
  detectReceiptAction,
  prefillPublishAction,
  resetChecklistAction,
  toggleChecklistItemAction,
  type ChecklistActionState,
  type PublishAssistActionState,
} from "@/app/actions/publish";
import { CopyButton } from "@/components/publish/copy-button";
import { PlatformBadge } from "@/components/shared/platform-badge";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  PREFILL_FIELD_STATUS_LABELS,
  RECEIPT_DETECTION_STATUSES,
} from "@/lib/connector/types";
import {
  copyChecklistKey,
  type PublishAssistView,
} from "@/lib/publish/platform-config";

const FIELD_LABELS: Record<string, string> = {
  title: "标题",
  body: "正文",
  tags: "标签",
  intro: "简介",
  coverText: "封面文案",
  assets: "图片素材",
};

function formatVerifiedAt(verifiedAt: string | null): string {
  return verifiedAt ? verifiedAt : "未实测核对";
}

function ChecklistCheckbox({
  projectId,
  platform,
  itemKey,
  label,
  checked,
  testId,
}: {
  projectId: string;
  platform: string;
  itemKey: string;
  label: string;
  checked: boolean;
  testId: string;
}) {
  const [state, action] = useActionState<ChecklistActionState | undefined, FormData>(
    toggleChecklistItemAction,
    undefined,
  );
  return (
    <form action={action} data-testid={testId} className="flex flex-col gap-1">
      <input type="hidden" name="projectId" value={projectId} />
      <input type="hidden" name="platform" value={platform} />
      <input type="hidden" name="itemKey" value={itemKey} />
      <input type="hidden" name="checked" value="false" />
      <label className="flex cursor-pointer items-start gap-2 text-sm leading-relaxed">
        <input
          key={`${itemKey}-${checked}`}
          type="checkbox"
          name="checked"
          value="true"
          defaultChecked={checked}
          onChange={(event) => {
            event.currentTarget.form?.requestSubmit();
          }}
          className="mt-1 size-4 shrink-0 accent-[var(--color-brand-ink)]"
        />
        <span>{label}</span>
      </label>
      {state?.ok === false && state.message ? (
        <p className="text-xs text-destructive">{state.message}</p>
      ) : null}
    </form>
  );
}

function ResetChecklistButton({
  projectId,
  platform,
}: {
  projectId: string;
  platform: string;
}) {
  const [state, action, pending] = useActionState<ChecklistActionState | undefined, FormData>(
    resetChecklistAction,
    undefined,
  );
  return (
    <form action={action} className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="projectId" value={projectId} />
      <input type="hidden" name="platform" value={platform} />
      <Button type="submit" variant="outline" size="sm" disabled={pending}>
        {pending ? "重置中…" : "重置核对清单"}
      </Button>
      {state?.ok === false && state.message ? (
        <span className="text-xs text-destructive">{state.message}</span>
      ) : null}
    </form>
  );
}

function PrefillPanel({
  projectId,
  platform,
}: {
  projectId: string;
  platform: string;
}) {
  const [state, action, pending] = useActionState<
    PublishAssistActionState | undefined,
    FormData
  >(prefillPublishAction, undefined);
  const result = state?.prefill;

  return (
    <div className="flex flex-col gap-3 rounded-[14px] border border-border/70 bg-[var(--color-surface-muted)]/45 p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h4 className="text-sm font-semibold">连接器预填发布页</h4>
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
            通过本机连接器在可见浏览器打开官方发布页，只填充字段与上传素材；
            <strong className="font-medium text-foreground">绝不点击发布或提交</strong>
            ，由你检查后亲手发布。连接器不可用时会提示并回退下方的逐字段复制方式。
          </p>
        </div>
        <form action={action}>
          <input type="hidden" name="projectId" value={projectId} />
          <input type="hidden" name="platform" value={platform} />
          <Button type="submit" size="sm" disabled={pending}>
            {pending ? "预填中，请在连接器浏览器查看进度" : "打开发布页并预填"}
          </Button>
        </form>
      </div>

      {pending ? (
        <p
          role="status"
          data-testid={`prefill-pending-${platform}`}
          className="rounded-[14px] border border-border/70 bg-card/70 px-3 py-2 text-xs text-muted-foreground"
        >
          预填中，请在连接器浏览器查看进度；完成前请不要关闭连接器浏览器窗口。
        </p>
      ) : null}

      {result ? (
        <div
          data-testid={`prefill-result-${platform}`}
          className="flex flex-col gap-2 rounded-[14px] border border-border/70 bg-card/75 p-3.5 text-sm"
        >
          <p className={result.ok ? "font-medium text-[var(--color-success)]" : "font-medium text-destructive"}>
            {result.ok ? "已预填，请检查并手动发布" : "预填未完成"}
          </p>
          <p className="text-xs leading-relaxed text-muted-foreground">{result.message}</p>
          {result.fallbackToAssistA ? (
            <p className="text-xs leading-relaxed text-[var(--color-warning)]">
              已回退到逐字段复制方式：请使用下方「去发布」与逐字段复制引导手动发布。
            </p>
          ) : null}
          {result.fields.length > 0 ? (
            <ul aria-label="预填字段结果" className="flex flex-col gap-1.5">
              {result.fields.map((field) => (
                <li
                  key={field.key}
                  data-testid={`prefill-field-${platform}-${field.key}`}
                  className="flex flex-wrap items-baseline gap-2 text-xs"
                >
                  <span className="font-medium">{field.label}：</span>
                  <span>{PREFILL_FIELD_STATUS_LABELS[field.status]}</span>
                  {field.reason ? (
                    <span className="text-muted-foreground">（{field.reason}）</span>
                  ) : null}
                </li>
              ))}
            </ul>
          ) : null}
          {result.manualFields.length > 0 ? (
            <p className="text-xs leading-relaxed text-muted-foreground">
              需手动完成：{result.manualFields.join("、")}。
            </p>
          ) : null}
          {result.adapterVersion ? (
            <p data-testid={`prefill-adapter-${platform}`} className="text-xs text-muted-foreground">
              本次预填连接方式 v{result.adapterVersion} · 最后验证日期：
              {formatVerifiedAt(result.verifiedAt)}
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function DetectReceiptPanel({
  projectId,
  platform,
}: {
  projectId: string;
  platform: string;
}) {
  const [state, action, pending] = useActionState<
    PublishAssistActionState | undefined,
    FormData
  >(detectReceiptAction, undefined);
  const detection = state?.detection;
  const known = detection
    ? RECEIPT_DETECTION_STATUSES.includes(detection.status)
    : false;

  return (
    <div className="flex flex-col gap-3 rounded-[14px] border border-border/70 bg-[var(--color-surface-muted)]/45 p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h4 className="text-sm font-semibold">发布后：检测发布结果</h4>
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
            由连接器读取作品列表，按链接或「标题 + 发布时间窗口」唯一匹配后自动写回发布结果与链接；
            未命中或有多个候选时不会自动写入，请在下方「发布结果」手动确认。
          </p>
        </div>
        <form action={action}>
          <input type="hidden" name="projectId" value={projectId} />
          <input type="hidden" name="platform" value={platform} />
          <Button type="submit" variant="outline" size="sm" disabled={pending}>
            {pending ? "检测中…" : "检测发布结果"}
          </Button>
        </form>
      </div>

      {pending ? (
        <p
          role="status"
          data-testid={`detect-pending-${platform}`}
          className="rounded-[14px] border border-border/70 bg-card/70 px-3 py-2 text-xs text-muted-foreground"
        >
          正在通过连接器读取作品列表，请在连接器浏览器查看进度。
        </p>
      ) : null}

      {detection && known ? (
        <div
          data-testid={`detect-result-${platform}`}
          className="flex flex-col gap-1.5 rounded-[14px] border border-border/70 bg-card/75 p-3.5 text-xs leading-relaxed"
        >
          <p className={detection.ok ? "font-medium text-[var(--color-success)]" : "font-medium"}>
            {detection.status === "matched"
              ? "已自动写回发布结果"
              : detection.status === "ambiguous"
                ? "存在多个候选作品，未自动写入"
                : detection.status === "not_found"
                  ? "未找到匹配作品，未自动写入"
                  : "检测失败"}
          </p>
          <p className="text-muted-foreground">{detection.message}</p>
          {detection.status === "ambiguous" ? (
            <p className="text-muted-foreground">
              候选数量：{detection.candidateCount}，请在下方发布结果中手动确认链接与发布时间。
            </p>
          ) : null}
          {detection.receipt?.link ? (
            <p className="break-all">匹配链接：{detection.receipt.link}</p>
          ) : null}
          {detection.adapterVersion ? (
            <p className="text-muted-foreground">
              连接方式 v{detection.adapterVersion} · 最后验证日期：
              {formatVerifiedAt(detection.verifiedAt)}
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

export function PublishAssistSection({
  projectId,
  views,
}: {
  projectId: string;
  views: PublishAssistView[];
}) {
  return (
    <div className="flex flex-col gap-5">
      {views.map((view) => {
        const { config } = view;
        return (
          <section
            key={config.platform}
            aria-label={`${config.displayName} 发布方式`}
            data-testid={`publish-assist-${config.platform}`}
            className="flex flex-col gap-4 rounded-[22px] border border-border/70 bg-[var(--color-surface-muted)]/40 p-4"
          >
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h3 className="text-base font-semibold tracking-tight">
                  <PlatformBadge platform={config.platform} />
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                  可自动预填：{config.prefillableFields.map((key) => FIELD_LABELS[key] ?? key).join("、")}
                  {" · "}需手动完成：{config.manualFields.join("、")}
                </p>
              </div>
              {view.entryUrl ? (
                <a
                  href={view.entryUrl}
                  target="_blank"
                  rel="noreferrer"
                  data-testid={`go-publish-${config.platform}`}
                  className={buttonVariants({ size: "sm" })}
                >
                  去发布
                </a>
              ) : (
                <span
                  data-testid={`go-publish-${config.platform}`}
                  className={`${buttonVariants({ variant: "outline", size: "sm" })} pointer-events-none opacity-50`}
                >
                  去发布（配置不可用）
                </span>
              )}
            </div>
            {view.entryFallbackUsed ? (
              <p data-testid={`go-publish-fallback-${config.platform}`} className="text-xs text-[var(--color-warning)]">
                发布页配置缺失或非法，已回退到平台主页。
              </p>
            ) : null}

            <PrefillPanel projectId={projectId} platform={config.platform} />

            <div className="flex flex-col gap-3 rounded-[14px] border border-border/70 bg-[var(--color-surface-muted)]/45 p-4">
              <div>
                <h4 className="text-sm font-semibold">逐字段复制到官方发布页</h4>
                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                  不依赖连接器。按字段顺序逐项复制到官方创作后台；勾选状态按项目保存，可随时重置。
                </p>
              </div>

              <ol className="flex flex-col gap-3" aria-label={`${config.displayName} 复制引导`}>
                {view.copyItems.map((item) => (
                  <li
                    key={item.key}
                    data-testid={`copy-item-${config.platform}-${item.key}`}
                    className="flex flex-col gap-2 rounded-[14px] border border-border/60 bg-card/75 p-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-sm font-medium">{item.label}</span>
                      <CopyButton label={`复制${item.label}`} text={item.value} />
                    </div>
                    <p className="text-xs leading-relaxed text-muted-foreground">{item.guide}</p>
                    <p className="max-h-40 overflow-auto rounded-[10px] border border-border/50 bg-[var(--color-surface-muted)]/60 p-2 text-xs leading-relaxed whitespace-pre-wrap break-words">
                      {item.value || "（空）"}
                    </p>
                    <ChecklistCheckbox
                      projectId={projectId}
                      platform={config.platform}
                      itemKey={copyChecklistKey(item.key)}
                      label={item.key === "assets" ? "已核对素材清单与上传顺序" : "已复制到平台发布页"}
                      checked={item.checked}
                      testId={`copy-check-${config.platform}-${item.key}`}
                    />
                  </li>
                ))}
              </ol>

              <div className="flex flex-col gap-2">
                <h5 className="text-[13px] font-medium tracking-wide text-muted-foreground">
                  发布前核对清单
                </h5>
                {view.checklist.map((item) => (
                  <ChecklistCheckbox
                    key={`${item.key}-${item.checked}`}
                    projectId={projectId}
                    platform={config.platform}
                    itemKey={item.key}
                    label={item.label}
                    checked={item.checked}
                    testId={`checklist-${config.platform}-${item.key}`}
                  />
                ))}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <ResetChecklistButton projectId={projectId} platform={config.platform} />
                <p className="text-xs text-muted-foreground">
                  发布前核对清单仅作提醒，不会阻止你手动发布。
                </p>
              </div>
            </div>

            <DetectReceiptPanel projectId={projectId} platform={config.platform} />
          </section>
        );
      })}
    </div>
  );
}
