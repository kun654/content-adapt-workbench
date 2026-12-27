import { normalizeHttpLink } from "@/lib/shared/links";

// 同一作品的身份优先级：内容项目 → 外部作品标识 → 归一化链接 → 标题。
// 项目优先可让同一平台/日期/项目下的连接器同步与 CSV 导入落到同一去重键，
// 避免多来源重复累加；匹配不到项目时再回退到外部作品标识。
export function buildTrafficIdentity(input: {
  externalId: string | null;
  contentProjectId: string | null;
  link: string | null;
  title: string;
}): string {
  if (input.contentProjectId) {
    return `project:${input.contentProjectId}`;
  }
  const externalId = input.externalId?.trim();
  if (externalId) {
    return `ext:${externalId}`;
  }
  const normalizedLink = normalizeHttpLink(input.link);
  if (normalizedLink) {
    return `link:${normalizedLink}`;
  }
  return `title:${input.title.trim()}`;
}

export function buildTrafficRecordKey(input: {
  platform: string;
  statDate: string;
  externalId: string | null;
  contentProjectId: string | null;
  link: string | null;
  title: string;
}): string {
  return `${input.platform}:${input.statDate}:${buildTrafficIdentity(input)}`;
}
