/**
 * 热点与行业新闻的 UI 演示数据。
 * 全部为确定性模拟内容：不联网、不抓取平台页面、不读写数据库，也不代表真实榜单或新闻。
 */
export const DEMO_HOT_SNAPSHOT_LABEL = "模拟快照 · 2026-12-29 09:30";
export const DEMO_HOT_NOTE =
  "演示数据：以下热榜条目为模拟内容，非实时抓取，不代表任何平台的真实榜单或热度；后续接入数据源后再替换为真实数据。";
export const DEMO_NEWS_NOTE =
  "演示内容：以下行业新闻为模拟资讯，用于展示信息流与选题衔接，不代表真实新闻或平台公告。";

export const DEMO_HOT_PLATFORMS = [
  { id: "weibo", name: "微博" },
  { id: "douyin", name: "抖音" },
  { id: "xiaohongshu", name: "小红书" },
  { id: "zhihu", name: "知乎" },
  { id: "bilibili", name: "B站" },
  { id: "baidu", name: "百度" },
] as const;

export type DemoHotPlatformId = (typeof DEMO_HOT_PLATFORMS)[number]["id"];

export type DemoHotTrend = "rising" | "new" | "steady" | "falling";

export type DemoHotItem = {
  id: string;
  platform: DemoHotPlatformId;
  rank: number;
  title: string;
  category: string;
  heat: number;
  trend: DemoHotTrend;
  changeLabel: string;
  summary: string;
  tags: string[];
  spark: number[];
};

export const DEMO_HOT_ITEMS: DemoHotItem[] = [
  {
    id: "hot-1",
    platform: "weibo",
    rank: 1,
    title: "2026 年终总结怎么写才有记忆点",
    category: "职场成长",
    heat: 4_286_000,
    trend: "rising",
    changeLabel: "上升 12 位",
    summary: "从「我做了什么」转向「我做成了什么、改变了什么」，清单式与故事式两种结构讨论度最高。",
    tags: ["年终总结", "职场表达", "模板"],
    spark: [28, 36, 42, 55, 61, 78, 92],
  },
  {
    id: "hot-2",
    platform: "douyin",
    rank: 1,
    title: "为什么你的口播留不住人",
    category: "短视频创作",
    heat: 3_912_000,
    trend: "rising",
    changeLabel: "上升 8 位",
    summary: "前 3 秒是否给出结果承诺成为讨论焦点，创作者集中拆解开场钩子与节奏。",
    tags: ["口播", "开头钩子", "短视频"],
    spark: [35, 38, 44, 52, 60, 72, 88],
  },
  {
    id: "hot-3",
    platform: "xiaohongshu",
    rank: 1,
    title: "下班后两小时副业清单",
    category: "副业赚钱",
    heat: 3_460_000,
    trend: "new",
    changeLabel: "新上榜",
    summary: "低成本、可复制的下班后副业经验帖集中出现，评论区更关注时间安排与起步成本。",
    tags: ["副业", "时间管理", "清单"],
    spark: [18, 24, 33, 41, 58, 76, 95],
  },
  {
    id: "hot-4",
    platform: "zhihu",
    rank: 2,
    title: "AI 工具做内容，哪些环节真的能省时间",
    category: "AI 与效率",
    heat: 2_740_000,
    trend: "steady",
    changeLabel: "持平",
    summary: "讨论从「一键生成」转向工作流拆解：选题、资料整理、初稿、改写与审核分别适用不同工具。",
    tags: ["AI 工具", "内容工作流", "效率"],
    spark: [48, 46, 50, 49, 52, 50, 51],
  },
  {
    id: "hot-5",
    platform: "bilibili",
    rank: 1,
    title: "县城咖啡店为什么越来越多",
    category: "消费观察",
    heat: 2_380_000,
    trend: "rising",
    changeLabel: "上升 5 位",
    summary: "县域消费与情绪价值成为热门切口，探店、人物访谈和商业拆解视频都获得较高播放。",
    tags: ["县城经济", "咖啡", "消费观察"],
    spark: [22, 30, 35, 43, 50, 63, 74],
  },
  {
    id: "hot-6",
    platform: "weibo",
    rank: 4,
    title: "年轻人开始反向消费",
    category: "消费趋势",
    heat: 2_120_000,
    trend: "rising",
    changeLabel: "上升 6 位",
    summary: "「该省省、该花花」的消费观持续发酵，平替、二手与长期主义成为高频关键词。",
    tags: ["反向消费", "平替", "生活方式"],
    spark: [30, 34, 38, 42, 50, 57, 66],
  },
  {
    id: "hot-7",
    platform: "douyin",
    rank: 3,
    title: "冰雪旅游进入旺季",
    category: "旅行生活",
    heat: 1_980_000,
    trend: "steady",
    changeLabel: "持平",
    summary: "目的地攻略、装备清单与避坑指南需求上升，适合做图文清单与短视频路线结合。",
    tags: ["冰雪旅游", "旅行攻略", "冬季"],
    spark: [40, 44, 42, 46, 45, 49, 48],
  },
  {
    id: "hot-8",
    platform: "xiaohongshu",
    rank: 4,
    title: "图文笔记怎么写出收藏率",
    category: "平台运营",
    heat: 1_860_000,
    trend: "rising",
    changeLabel: "上升 4 位",
    summary: "封面信息量、首屏密度与可保存清单被反复提及，创作者开始复盘收藏和转发的差异。",
    tags: ["图文笔记", "收藏率", "平台运营"],
    spark: [25, 29, 36, 40, 46, 53, 62],
  },
  {
    id: "hot-9",
    platform: "zhihu",
    rank: 5,
    title: "公众号推荐流量又回来了一些吗",
    category: "平台运营",
    heat: 1_520_000,
    trend: "steady",
    changeLabel: "持平",
    summary: "关于推荐流、标题打开率与长文价值的讨论增多，经验帖普遍强调完读率和互动质量。",
    tags: ["公众号", "推荐流量", "长文"],
    spark: [44, 43, 45, 46, 44, 47, 46],
  },
  {
    id: "hot-10",
    platform: "bilibili",
    rank: 4,
    title: "职场反内耗的十个具体动作",
    category: "职场成长",
    heat: 1_430_000,
    trend: "falling",
    changeLabel: "下降 2 位",
    summary: "情绪共鸣类内容仍有稳定受众，但用户更偏好可执行的动作清单而不是单纯吐槽。",
    tags: ["职场", "反内耗", "情绪价值"],
    spark: [60, 58, 55, 52, 49, 46, 43],
  },
  {
    id: "hot-11",
    platform: "baidu",
    rank: 2,
    title: "2027 春节返乡攻略",
    category: "生活服务",
    heat: 1_360_000,
    trend: "new",
    changeLabel: "新上榜",
    summary: "抢票、拼车与返乡礼盒提前进入搜索视野，实用信息型内容具备长尾搜索价值。",
    tags: ["春节", "返乡", "攻略"],
    spark: [12, 18, 24, 32, 44, 58, 70],
  },
  {
    id: "hot-12",
    platform: "weibo",
    rank: 7,
    title: "数字人直播带货被集中讨论",
    category: "AI 与效率",
    heat: 1_280_000,
    trend: "falling",
    changeLabel: "下降 3 位",
    summary: "成本与真实感成为争议点，品牌自播与中小商家对数字人接受度出现分化。",
    tags: ["数字人", "直播电商", "AI"],
    spark: [64, 61, 57, 54, 50, 47, 44],
  },
  {
    id: "hot-13",
    platform: "douyin",
    rank: 6,
    title: "早八通勤穿搭一衣多穿",
    category: "生活方式",
    heat: 1_140_000,
    trend: "steady",
    changeLabel: "持平",
    summary: "实用型穿搭内容稳定，用户更关注单品复用率与通勤场景贴合。",
    tags: ["通勤穿搭", "一衣多穿", "秋冬"],
    spark: [42, 43, 44, 42, 45, 44, 46],
  },
  {
    id: "hot-14",
    platform: "xiaohongshu",
    rank: 8,
    title: "像素风滤镜又流行了",
    category: "视觉趋势",
    heat: 1_020_000,
    trend: "new",
    changeLabel: "新上榜",
    summary: "复古像素风与千禧年视觉元素出现在封面和视频转场中，适合轻量视觉模板。",
    tags: ["滤镜", "像素风", "封面设计"],
    spark: [15, 22, 28, 36, 48, 61, 75],
  },
  {
    id: "hot-15",
    platform: "zhihu",
    rank: 9,
    title: "个人 IP 和账号定位的区别",
    category: "个人品牌",
    heat: 940_000,
    trend: "rising",
    changeLabel: "上升 3 位",
    summary: "讨论聚焦「能持续输出的差异点」，而不是一次性的人设包装。",
    tags: ["个人 IP", "账号定位", "内容策略"],
    spark: [30, 32, 35, 39, 43, 48, 54],
  },
  {
    id: "hot-16",
    platform: "bilibili",
    rank: 7,
    title: "冬季露营装备避坑",
    category: "旅行生活",
    heat: 860_000,
    trend: "steady",
    changeLabel: "持平",
    summary: "低温露营的保温和安全成为关注点，测评与清单类视频表现稳定。",
    tags: ["露营", "装备测评", "冬季"],
    spark: [38, 40, 39, 41, 40, 42, 41],
  },
];

export const DEMO_HOT_CLUSTERS = [
  {
    id: "cluster-1",
    title: "年终复盘与新年计划",
    platformIds: ["weibo", "xiaohongshu", "zhihu"] as DemoHotPlatformId[],
    note: "职场与个人成长赛道可做模板、清单与复盘方法。",
  },
  {
    id: "cluster-2",
    title: "AI 工具进入日常内容工作流",
    platformIds: ["zhihu", "bilibili", "weibo"] as DemoHotPlatformId[],
    note: "适合拆解具体环节，少讲概念，多做前后对比。",
  },
  {
    id: "cluster-3",
    title: "理性消费与县域生活",
    platformIds: ["bilibili", "douyin", "xiaohongshu"] as DemoHotPlatformId[],
    note: "可用实地观察 + 人物故事的方式承接消费话题。",
  },
];

export const DEMO_HOT_INSIGHTS = [
  "同一话题在不同平台的表达差异明显：小红书重清单，抖音重开场结论，公众号重完整叙事。",
  "优先选择能对应你既有赛道的热点，而不是所有热榜都追。",
  "把热点保存到灵感池后，先写清楚「我的差异视角」再开始成稿。",
];

export const DEMO_NEWS_CATEGORIES = [
  "全部",
  "平台动态",
  "创作趋势",
  "商业化",
  "AI 工具",
  "内容观察",
] as const;

export type DemoNewsCategory = Exclude<(typeof DEMO_NEWS_CATEGORIES)[number], "全部">;

export type DemoNewsItem = {
  id: string;
  category: DemoNewsCategory;
  title: string;
  summary: string;
  source: string;
  publishedAt: string;
  readMinutes: number;
  tags: string[];
  takeaway: string;
};

export const DEMO_NEWS_ITEMS: DemoNewsItem[] = [
  {
    id: "news-1",
    category: "平台动态",
    title: "多平台被曝调整图文推荐权重，清单与长文内容迎来新机会",
    summary:
      "模拟资讯：多个内容社区被讨论将提高「完读率 + 收藏率」在推荐中的权重。对创作者而言，信息密度高、可被反复查阅的清单和长文更容易获得持续曝光。",
    source: "演示来源 · 内容行业观察",
    publishedAt: "2026-12-29",
    readMinutes: 4,
    tags: ["推荐算法", "图文", "收藏率"],
    takeaway: "把「可保存」作为图文选题标准之一：清单、模板、步骤拆解优先。",
  },
  {
    id: "news-2",
    category: "AI 工具",
    title: "AI 内容工作流从单点生成转向多步骤协作",
    summary:
      "模拟资讯：创作者对 AI 的使用正在从「一键写全文」转向选题研究、资料整理、初稿生成、平台改写与发布前检查的分步协作，人工审核环节仍然保留。",
    source: "演示来源 · 创作者工具志",
    publishedAt: "2026-12-28",
    readMinutes: 5,
    tags: ["AI 工作流", "内容生产", "人工审核"],
    takeaway: "选择 AI 工具时先看能否接入既有工作流，而不是只看单次生成速度。",
  },
  {
    id: "news-3",
    category: "创作趋势",
    title: "年终复盘季来临，职场与个人成长内容进入集中创作期",
    summary:
      "模拟资讯：每年 12 月末到次年 1 月初，年终总结、年度复盘与新年计划相关内容的搜索和互动都会上升，模板类和经验类内容最受欢迎。",
    source: "演示来源 · 内容日历研究所",
    publishedAt: "2026-12-27",
    readMinutes: 3,
    tags: ["年终总结", "内容日历", "职场"],
    takeaway: "提前准备一套可复用的复盘框架，再按不同平台改写成图文、口播与长文。",
  },
  {
    id: "news-4",
    category: "商业化",
    title: "品牌更看重中小创作者的「稳定产出 + 垂类信任」",
    summary:
      "模拟资讯：消费品牌在内容投放上更关注持续更新能力与垂类信任度，单条爆款的权重下降，稳定的系列内容和清晰的账号定位更受青睐。",
    source: "演示来源 · 品牌内容观察",
    publishedAt: "2026-12-26",
    readMinutes: 6,
    tags: ["商业化", "垂类账号", "稳定更新"],
    takeaway: "用一个连续系列证明稳定产出能力，比单条数据更能支撑商业合作。",
  },
  {
    id: "news-5",
    category: "内容观察",
    title: "「反内耗」「长期主义」仍是高频词，但表达更偏具体方法",
    summary:
      "模拟资讯：情绪共鸣类话题仍然有受众，但评论和收藏更集中在具体动作、工具和可执行建议上，空泛口号式内容的互动在下降。",
    source: "演示来源 · 社交内容观察站",
    publishedAt: "2026-12-25",
    readMinutes: 4,
    tags: ["情绪价值", "实用主义", "收藏"],
    takeaway: "写情绪选题时，给读者一个今天就能执行的具体动作。",
  },
  {
    id: "news-6",
    category: "平台动态",
    title: "短视频平台加大口播与知识类内容流量倾斜（模拟）",
    summary:
      "模拟资讯：多个短视频平台在模拟报道中被指向知识、经验与口播类内容提供更多流量支持，前提是开头 3 秒能快速说明观看收益。",
    source: "演示来源 · 短视频生态周刊",
    publishedAt: "2026-12-24",
    readMinutes: 4,
    tags: ["短视频", "口播", "知识内容"],
    takeaway: "先写好开头 3 秒的收益承诺，再展开结构与案例。",
  },
  {
    id: "news-7",
    category: "创作趋势",
    title: "图文与视频混合运营成为个人创作者主流选择",
    summary:
      "模拟资讯：更多创作者开始用图文验证选题、用视频放大观点、再用公众号沉淀长文，形成一稿多发的组合，而不是只依赖单一平台。",
    source: "演示来源 · 创作者增长笔记",
    publishedAt: "2026-12-23",
    readMinutes: 5,
    tags: ["一稿多发", "跨平台", "内容复用"],
    takeaway: "把主稿视为资产，按平台特性改写，而不是简单复制粘贴。",
  },
  {
    id: "news-8",
    category: "AI 工具",
    title: "AI 生成内容的标识与审核要求持续细化（模拟）",
    summary:
      "模拟资讯：模拟行业信息显示，平台对 AI 辅助生成内容的标识、真实性与版权合规要求持续细化，发布前检查环节的重要性上升。",
    source: "演示来源 · 内容合规简报",
    publishedAt: "2026-12-22",
    readMinutes: 5,
    tags: ["AI 标识", "内容合规", "发布前检查"],
    takeaway: "把合规检查固定在发布前，而不是发布后再补救。",
  },
];

export const DEMO_NEWS_KEYWORDS = [
  "年终复盘",
  "AI 工作流",
  "一稿多发",
  "收藏率",
  "垂类信任",
  "口播开头",
  "内容合规",
  "内容日历",
];

export const DEMO_NEWS_STEPS = [
  "先判断这条资讯是否影响你的赛道与平台。",
  "提取一个用户关心的问题，写成选题而不是复述新闻。",
  "在选题研究中补充参考作品与差异视角，再转为内容项目。",
];
