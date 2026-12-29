import Link from "next/link";
import {
  convertInspirationAction,
  deleteInspirationAction,
  updateInspirationStatusAction,
} from "@/app/actions/research";
import { Button } from "@/components/ui/button";
import { getPlatformConfig } from "@/lib/content/platforms";
import {
  INSPIRATION_KIND_LABELS,
  INSPIRATION_SOURCE_LABELS,
  INSPIRATION_STATUS_LABELS,
  type InspirationItem,
} from "@/lib/research";
import { formatDateTime } from "@/lib/shared/format";

export function InspirationItemCard({
  item,
  trackName,
}: {
  item: InspirationItem;
  trackName?: string;
}) {
  return (
    <li
      data-testid="inspiration-item"
      data-inspiration-status={item.status}
      className="rounded-[14px] border border-border/70 bg-[var(--color-surface-muted)]/35 p-4"
    >
      <div className="flex flex-wrap items-center gap-2">
        <span className="rounded-full bg-[var(--color-brand-soft)] px-2.5 py-0.5 text-xs font-medium text-[var(--color-brand-ink)]">
          {INSPIRATION_KIND_LABELS[item.kind]}
        </span>
        <span className="rounded-full border border-border/70 bg-card px-2.5 py-0.5 text-xs text-muted-foreground">
          {INSPIRATION_STATUS_LABELS[item.status]}
        </span>
        <span className="rounded-full border border-border/70 bg-card px-2.5 py-0.5 text-xs text-muted-foreground">
          {INSPIRATION_SOURCE_LABELS[item.sourceType]}
        </span>
        {item.platform ? (
          <span className="rounded-full border border-border/70 bg-card px-2.5 py-0.5 text-xs text-muted-foreground">
            {getPlatformConfig(item.platform)?.name ?? item.platform}
          </span>
        ) : null}
        {trackName ? (
          <span className="rounded-full border border-border/70 bg-card px-2.5 py-0.5 text-xs text-muted-foreground">
            赛道：{trackName}
          </span>
        ) : null}
        <span className="ml-auto text-xs text-muted-foreground">
          {formatDateTime(item.createdAt)}
        </span>
      </div>

      <h3 className="mt-2 break-words text-base font-semibold">
        {item.sourceUrl ? (
          <a
            href={item.sourceUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="hover:underline"
          >
            {item.title}
          </a>
        ) : (
          item.title
        )}
      </h3>
      {item.summary ? (
        <p className="mt-1.5 break-words text-sm leading-relaxed text-muted-foreground">
          {item.summary}
        </p>
      ) : null}
      {item.notes ? (
        <p className="mt-1.5 break-words whitespace-pre-wrap text-sm text-muted-foreground">
          备注：{item.notes}
        </p>
      ) : null}
      <p className="mt-2 break-all text-xs text-muted-foreground">
        {[
          item.sourceName,
          item.author ? `作者：${item.author}` : "",
          item.publishedAt ? `发布：${formatDateTime(item.publishedAt)}` : "",
          item.sourceUrl,
        ]
          .filter(Boolean)
          .join(" · ")}
      </p>
      {item.tags.length > 0 ? (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {item.tags.map((tag) => (
            <span
              key={tag}
              className="rounded-full border border-border/70 bg-card px-2 py-0.5 text-xs"
            >
              #{tag}
            </span>
          ))}
        </div>
      ) : null}

      <div className="mt-3 flex flex-wrap items-center gap-2">
        {item.status === "inbox" ? (
          <>
            <form action={updateInspirationStatusAction}>
              <input type="hidden" name="itemId" value={item.id} />
              <input type="hidden" name="status" value="shortlisted" />
              <Button type="submit" variant="outline" size="xs">
                精选
              </Button>
            </form>
            <form action={updateInspirationStatusAction}>
              <input type="hidden" name="itemId" value={item.id} />
              <input type="hidden" name="status" value="archived" />
              <Button type="submit" variant="outline" size="xs">
                归档
              </Button>
            </form>
          </>
        ) : null}
        {item.status === "shortlisted" ? (
          <>
            <form action={updateInspirationStatusAction}>
              <input type="hidden" name="itemId" value={item.id} />
              <input type="hidden" name="status" value="inbox" />
              <Button type="submit" variant="outline" size="xs">
                移回收件箱
              </Button>
            </form>
            <form action={updateInspirationStatusAction}>
              <input type="hidden" name="itemId" value={item.id} />
              <input type="hidden" name="status" value="archived" />
              <Button type="submit" variant="outline" size="xs">
                归档
              </Button>
            </form>
          </>
        ) : null}
        {item.status === "archived" ? (
          <form action={updateInspirationStatusAction}>
            <input type="hidden" name="itemId" value={item.id} />
            <input type="hidden" name="status" value="inbox" />
            <Button type="submit" variant="outline" size="xs">
              移回收件箱
            </Button>
          </form>
        ) : null}
        {item.status === "converted" && item.projectId ? (
          <Link
            href={`/projects/${item.projectId}`}
            className="rounded-[10px] border border-border/70 bg-card px-2.5 py-1 text-xs font-medium text-[var(--color-brand-ink)] hover:underline"
          >
            查看内容项目
          </Link>
        ) : (
          <form action={convertInspirationAction}>
            <input type="hidden" name="itemId" value={item.id} />
            <Button type="submit" size="xs">
              转为内容项目
            </Button>
          </form>
        )}
        <form action={deleteInspirationAction}>
          <input type="hidden" name="itemId" value={item.id} />
          <Button type="submit" variant="outline" size="xs">
            删除
          </Button>
        </form>
      </div>
    </li>
  );
}
