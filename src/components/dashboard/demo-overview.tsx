import { Eye, FileText, Heart, Users } from "lucide-react";
import { CountUpNumber } from "./count-up-number";
import { DataConclusions } from "./data-conclusions";
import { DemoPlatformCards } from "./demo-platform-cards";
import { DemoTrendChart } from "./demo-trend-chart";
import { StatCard, TrendHeroCard } from "./stat-cards";
import type { DashboardConclusionLine } from "@/lib/dashboard/analytics";
import type { DemoDashboardData } from "./demo-data";

function formatFull(value: number): string {
  return value.toLocaleString("zh-CN");
}

function formatSigned(value: number): string {
  return `${value >= 0 ? "+" : ""}${formatFull(value)}`;
}

export function DemoOverview({
  data,
  conclusions,
}: {
  data: DemoDashboardData;
  conclusions: DashboardConclusionLine[];
}) {
  const fansGrowthRate =
    data.fansTotal > data.fansGrowth
      ? (data.fansGrowth / (data.fansTotal - data.fansGrowth)) * 100
      : 0;

  return (
    <section
      aria-label="演示数据概览"
      data-testid="demo-overview"
      className="flex flex-col gap-4"
    >
      <div className="grid gap-4 xl:grid-cols-2">
        <TrendHeroCard
          testId="demo-kpi-card-fans"
          title="粉丝增长趋势"
          label="全平台粉丝总量"
          value={
            <CountUpNumber
              value={data.fansTotal}
              testId="demo-kpi-fans"
              className="text-[38px] leading-none font-extrabold tracking-[-0.03em] sm:text-[42px]"
            />
          }
          badge={`${formatSigned(data.fansGrowth)} / ${data.days} 天`}
          hint={`${data.rangeLabel} 较期初 +${fansGrowthRate.toFixed(1)}% · 悬停或使用左右方向键查看每日数据`}
          icon={<Users className="size-5" aria-hidden="true" />}
          chart={
            <DemoTrendChart
              points={data.fanSeries}
              title="粉丝增长趋势"
              metricName="粉丝"
              valueLabel="粉丝总数"
              deltaLabel="当日净增"
            />
          }
        />
        <TrendHeroCard
          testId="demo-kpi-card-views"
          title="播放 / 阅读趋势"
          label="全平台播放 / 阅读总量"
          value={
            <CountUpNumber
              value={data.viewsTotal}
              compact
              testId="demo-kpi-views"
              className="text-[38px] leading-none font-extrabold tracking-[-0.03em] sm:text-[42px]"
            />
          }
          badge={`较上一周期 ${data.viewsGrowthRate >= 0 ? "+" : ""}${data.viewsGrowthRate}%`}
          hint={`${data.rangeLabel} 每日播放 / 阅读变化 · 悬停或使用左右方向键查看每日数据`}
          icon={<Eye className="size-5" aria-hidden="true" />}
          chart={
            <DemoTrendChart
              points={data.viewsSeries}
              title="播放 / 阅读趋势"
              metricName="播放 / 阅读"
              valueLabel="播放 / 阅读"
              deltaLabel="较前一日"
            />
          }
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <StatCard
          testId="demo-kpi-card-engagement"
          label="互动率"
          value={
            <CountUpNumber
              value={data.engagementRate}
              decimals={1}
              suffix="%"
              testId="demo-kpi-engagement"
              className="text-[32px] leading-none font-extrabold tracking-[-0.03em] sm:text-[36px]"
            />
          }
          hint={`较上一周期 +${data.engagementDelta} 个百分点`}
          icon={<Heart className="size-4" aria-hidden="true" />}
        />
        <StatCard
          testId="demo-kpi-card-posts"
          label="发布内容"
          value={
            <CountUpNumber
              value={data.posts}
              suffix=" 篇"
              testId="demo-kpi-posts"
              className="text-[32px] leading-none font-extrabold tracking-[-0.03em] sm:text-[36px]"
            />
          }
          hint={`其中 ${Math.max(1, Math.round(data.posts * 0.3))} 条为视频 / 口播内容`}
          icon={<FileText className="size-4" aria-hidden="true" />}
        />
      </div>

      <DemoPlatformCards platforms={data.platforms} totalFollowers={data.fansTotal} />

      <DataConclusions lines={conclusions} />
    </section>
  );
}
