import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import { setupTestDatabase, type TestDatabase } from "@/test/database";
import { contentProjects, inspirationItems, researchTracks } from "@/lib/db/schema";
import {
  assertPublicHttpUrl,
  buildTrackQueries,
  convertInspirationToProject,
  createManualInspiration,
  createTrack,
  decodeHtmlEntities,
  deleteInspirationItem,
  deleteTrack,
  extractPublicWorkMetadata,
  getResearchSearchStatus,
  getTrack,
  INSPIRATION_STATUS_LABELS,
  listInspirationItems,
  listTracks,
  parseAndSavePublicWork,
  parsePublicWorkUrl,
  redactResearchMessage,
  ResearchError,
  saveSearchLead,
  searchTrackLeads,
  searchWeb,
  updateInspirationStatus,
} from "./index";

let testDb: TestDatabase;

beforeAll(async () => {
  testDb = await setupTestDatabase("workbench-research-");
});

afterAll(async () => {
  await testDb.cleanup();
});

beforeEach(() => {
  testDb.db.delete(inspirationItems).run();
  testDb.db.delete(researchTracks).run();
  testDb.db.delete(contentProjects).run();
});

function publicLookup() {
  return vi.fn(async () => ["93.184.216.34"]);
}

function htmlResponse(html: string, headers: Record<string, string> = {}) {
  return new Response(html, {
    status: 200,
    headers: { "content-type": "text/html; charset=utf-8", ...headers },
  });
}

const TRACK_INPUT: {
  name: string;
  keywords: string[];
  platforms: Array<"xiaohongshu" | "wechat" | "douyin" | "shipinhao">;
  description: string;
} = {
  name: "职场成长",
  keywords: ["面试", "简历", "转行"],
  platforms: ["xiaohongshu", "douyin"],
  description: "面向职场人的成长内容",
};

describe("搜索配置与错误脱敏", () => {
  it("默认 off 未配置；tavily/brave 缺 Key 未配置；配置后不回显 Key", () => {
    expect(getResearchSearchStatus({})).toMatchObject({ provider: "off", configured: false });
    expect(getResearchSearchStatus({ RESEARCH_SEARCH_PROVIDER: "tavily" })).toMatchObject({
      provider: "tavily",
      configured: false,
    });
    const status = getResearchSearchStatus({
      RESEARCH_SEARCH_PROVIDER: "brave",
      RESEARCH_SEARCH_API_KEY: "super-secret-key",
    });
    expect(status).toMatchObject({ provider: "brave", configured: true });
    expect(status.message).not.toContain("super-secret-key");
    expect(getResearchSearchStatus({ RESEARCH_SEARCH_PROVIDER: "unknown" })).toMatchObject({
      configured: false,
    });
    const fake = getResearchSearchStatus({ RESEARCH_SEARCH_PROVIDER: "fake" });
    expect(fake.configured).toBe(true);
    expect(fake.message).toContain("离线测试");
  });

  it("脱敏替换密钥并截断超长消息", () => {
    expect(redactResearchMessage("failed with sk-123 secret", "sk-123")).toBe(
      "failed with *** secret",
    );
    const long = redactResearchMessage("x".repeat(400), "none");
    expect(long.length).toBeLessThan(330);
    expect(long).toContain("已截断");
  });

  it("未配置或空关键词时抛出中文错误", async () => {
    await expect(searchWeb({ query: "选题", env: {} })).rejects.toMatchObject({
      code: "not_configured",
    });
    await expect(
      searchWeb({ query: "   ", env: { RESEARCH_SEARCH_PROVIDER: "fake" } }),
    ).rejects.toMatchObject({ code: "validation_error" });
  });
});

describe("搜索 Provider", () => {
  it("fake 返回确定性 3 条离线线索且不调用 fetch", async () => {
    const fetchImpl = vi.fn();
    const env = { RESEARCH_SEARCH_PROVIDER: "fake", RESEARCH_MAX_RESULTS: "2" };
    const first = await searchWeb({ query: "职场 面试", env, fetchImpl });
    const second = await searchWeb({ query: "职场 面试", env, fetchImpl });
    expect(first).toEqual(second);
    expect(first.provider).toBe("fake");
    expect(first.results).toHaveLength(2);
    expect(first.results[0]).toMatchObject({
      sourceName: "离线测试搜索",
      query: "职场 面试",
    });
    expect(first.results[0].url).toContain("example.com");
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("tavily 发送正确请求并解析响应、过滤非法 URL 与重复项", async () => {
    const fetchImpl = vi.fn(async () =>
      new Response(
        JSON.stringify({
          results: [
            {
              title: " <b>面试</b>  技巧 ",
              url: "https://example.com/a",
              content: " 摘要 ",
              published_date: "2026-12-01T00:00:00Z",
            },
            { title: "重复", url: "https://example.com/a", content: "重复" },
            { title: "非法", url: "javascript:alert(1)", content: "" },
            { title: "第二条", url: "https://example.com/b", content: "内容" },
          ],
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      ),
    );
    const env = {
      RESEARCH_SEARCH_PROVIDER: "tavily",
      RESEARCH_SEARCH_API_KEY: "tvly-secret",
      RESEARCH_MAX_RESULTS: "5",
    };
    const result = await searchWeb({ query: "  面试  技巧 ", env, fetchImpl });
    expect(result.provider).toBe("tavily");
    expect(result.query).toBe("面试 技巧");
    expect(result.results).toHaveLength(2);
    expect(result.results[0]).toMatchObject({
      title: "<b>面试</b> 技巧",
      url: "https://example.com/a",
      snippet: "摘要",
      publishedAt: "2026-12-01T00:00:00.000Z",
      query: "面试 技巧",
    });
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://api.tavily.com/search");
    expect(init.method).toBe("POST");
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer tvly-secret");
    expect(JSON.parse(String(init.body))).toEqual({
      query: "面试 技巧",
      max_results: 5,
      search_depth: "basic",
    });
  });

  it("brave 用 GET 参数与订阅令牌请求并解析结果", async () => {
    const fetchImpl = vi.fn(async () =>
      new Response(
        JSON.stringify({
          web: {
            results: [
              {
                title: "Brave 结果",
                url: "https://example.com/brave",
                description: "描述",
                page_age: "2026-12-02T00:00:00Z",
              },
            ],
          },
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      ),
    );
    const env = {
      RESEARCH_SEARCH_PROVIDER: "brave",
      RESEARCH_SEARCH_API_KEY: "brave-key",
      RESEARCH_SEARCH_ENDPOINT: "https://search.example.test/res/v1/web/search",
    };
    const result = await searchWeb({ query: "选题", env, fetchImpl });
    expect(result.provider).toBe("brave");
    expect(result.results[0]).toMatchObject({ title: "Brave 结果", snippet: "描述" });
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    const requestUrl = new URL(url);
    expect(requestUrl.origin + requestUrl.pathname).toBe(
      "https://search.example.test/res/v1/web/search",
    );
    expect(requestUrl.searchParams.get("q")).toBe("选题");
    expect(requestUrl.searchParams.get("count")).toBe("8");
    expect((init.headers as Record<string, string>)["X-Subscription-Token"]).toBe("brave-key");
    expect(init.method).toBe("GET");
  });

  it("非 2xx、畸形 JSON、格式错误、超时与网络错误均返回脱敏中文错误", async () => {
    const env = {
      RESEARCH_SEARCH_PROVIDER: "tavily",
      RESEARCH_SEARCH_API_KEY: "tvly-secret",
    };
    const cases: Array<[() => Promise<Response>, RegExp]> = [
      [
        async () =>
          new Response(`error for tvly-secret`, { status: 401 }),
        /HTTP 401/,
      ],
      [
        async () => new Response("not-json", { status: 200 }),
        /无法解析/,
      ],
      [
        async () => new Response(JSON.stringify({ results: "bad" }), { status: 200 }),
        /格式不符合预期/,
      ],
      [
        async () => {
          const error = new Error("aborted");
          error.name = "TimeoutError";
          throw error;
        },
        /超时/,
      ],
      [
        async () => {
          throw new Error("network tvly-secret down");
        },
        /网络请求失败/,
      ],
    ];
    for (const [impl, pattern] of cases) {
      let caught: unknown;
      try {
        await searchWeb({ query: "选题", env, fetchImpl: impl as unknown as typeof fetch });
      } catch (error) {
        caught = error;
      }
      expect(caught).toBeInstanceOf(ResearchError);
      const researchError = caught as ResearchError;
      expect(researchError.message).toMatch(pattern);
      expect(researchError.message).not.toContain("tvly-secret");
    }
    await expect(
      searchWeb({
        query: "选题",
        env: { ...env, RESEARCH_SEARCH_ENDPOINT: "ftp://example.com" },
        fetchImpl: async () => new Response("{}"),
      }),
    ).rejects.toMatchObject({ code: "provider_error" });
  });
});

describe("赛道与同赛道线索", () => {
  it("生成至多 2 条查询并合并去重、限制条数", async () => {
    const queries = buildTrackQueries(TRACK_INPUT);
    expect(queries).toHaveLength(2);
    expect(queries[0]).toContain("热点 话题");
    expect(queries[0]).toContain("小红书 抖音");
    expect(queries[1]).toContain("爆款 作品 案例");

    const fetchImpl = vi.fn(async () =>
      new Response(
        JSON.stringify({
          results: [
            { title: "A", url: "https://example.com/a", content: "a" },
            { title: "A2", url: "https://example.com/a", content: "dup" },
          ],
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      ),
    );
    const result = await searchTrackLeads(TRACK_INPUT, {
      env: {
        RESEARCH_SEARCH_PROVIDER: "tavily",
        RESEARCH_SEARCH_API_KEY: "key",
        RESEARCH_MAX_RESULTS: "5",
      },
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });
    expect(result.results).toHaveLength(1);
    expect(result.results[0].url).toBe("https://example.com/a");
    expect(result.results[0].query).toBe(queries[0]);
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it("赛道校验、唯一名称、删除将灵感赛道置空", () => {
    const track = createTrack(testDb.db, TRACK_INPUT);
    expect(listTracks(testDb.db)).toHaveLength(1);
    expect(track.keywords).toEqual(["面试", "简历", "转行"]);
    expect(() => createTrack(testDb.db, TRACK_INPUT)).toThrowError(/赛道名称已存在/);
    expect(() =>
      createTrack(testDb.db, { ...TRACK_INPUT, name: "无效", keywords: [] }),
    ).toThrowError(/至少填写一个赛道关键词/);
    expect(() =>
      createTrack(testDb.db, {
        name: "无效平台",
        keywords: ["a"],
        platforms: ["unknown" as never],
      }),
    ).toThrowError(/平台/);

    const item = createManualInspiration(testDb.db, {
      title: "灵感",
      trackId: track.id,
    });
    expect(getTrack(testDb.db, track.id)?.id).toBe(track.id);
    deleteTrack(testDb.db, track.id);
    expect(listTracks(testDb.db)).toHaveLength(0);
    const after = listInspirationItems(testDb.db)[0];
    expect(after.id).toBe(item.id);
    expect(after.trackId).toBeNull();
  });
});

describe("灵感池服务与转项目", () => {
  it("手动添加、来源链接去重、搜索线索与公开解析收藏、状态切换", async () => {
    const track = createTrack(testDb.db, TRACK_INPUT);
    const manual = createManualInspiration(testDb.db, {
      title: "手动灵感",
      summary: "摘要",
      notes: "备注",
      sourceUrl: "https://example.com/manual",
      kind: "idea",
      platform: "wechat",
      trackId: track.id,
      tags: ["标签", "标签", " 标签2 "],
    });
    expect(manual).toMatchObject({
      sourceType: "manual",
      status: "inbox",
      kind: "idea",
      platform: "wechat",
      tags: ["标签", "标签2"],
    });
    expect(() =>
      createManualInspiration(testDb.db, {
        title: "重复",
        sourceUrl: "https://example.com/manual",
      }),
    ).toThrowError(/已收藏/);

    const fromSearch = saveSearchLead(testDb.db, {
      lead: {
        title: "搜索线索",
        url: "https://example.com/search",
        snippet: "片段",
        sourceName: "Example",
        publishedAt: "2026-12-01T00:00:00.000Z",
        query: "面试",
      },
      trackId: track.id,
      provider: "fake",
    });
    expect(fromSearch).toMatchObject({
      sourceType: "search",
      sourceName: "Example",
      status: "inbox",
      kind: "topic",
    });
    expect(fromSearch.metadata).toEqual({ provider: "fake", query: "面试" });

    const parsed = await parseAndSavePublicWork(testDb.db, {
      url: "https://example.com/post/1",
      trackId: track.id,
      env: { RESEARCH_PUBLIC_FETCH_MODE: "fake" },
    });
    expect(parsed).toMatchObject({
      sourceType: "public_parse",
      kind: "work",
      tags: ["离线测试"],
      trackId: track.id,
    });
    expect(parsed.title).toContain("公开作品参考");

    expect(() =>
      updateInspirationStatus(testDb.db, {
        itemId: manual.id,
        status: "converted" as never,
      }),
    ).toThrowError(/状态不合法/);
    const shortlisted = updateInspirationStatus(testDb.db, {
      itemId: manual.id,
      status: "shortlisted",
    });
    expect(shortlisted.status).toBe("shortlisted");
    expect(INSPIRATION_STATUS_LABELS.shortlisted).toBe("已精选");
    expect(listInspirationItems(testDb.db, { status: "shortlisted" })).toHaveLength(1);
    expect(listInspirationItems(testDb.db, { status: "inbox" })).toHaveLength(2);
    expect(listInspirationItems(testDb.db, { kind: "work" })).toHaveLength(1);
    expect(listInspirationItems(testDb.db, { trackId: track.id })).toHaveLength(3);
  });

  it("转为内容项目：标题截断、正文含摘要备注链接、状态 converted、重复转换报错、删除灵感保留项目", () => {
    const item = createManualInspiration(testDb.db, {
      title: "一个很长很长的标题".repeat(10),
      summary: "摘要内容",
      notes: "备注内容",
      sourceUrl: "https://example.com/ref",
    });
    const converted = convertInspirationToProject(testDb.db, item.id);
    expect(converted.item.status).toBe("converted");
    expect(converted.item.projectId).toBe(converted.projectId);
    const project = testDb.db
      .select()
      .from(contentProjects)
      .where(eq(contentProjects.id, converted.projectId))
      .get();
    expect(project?.title.length).toBeLessThanOrEqual(100);
    expect(project?.body).toContain("摘要内容");
    expect(project?.body).toContain("备注内容");
    expect(project?.body).toContain("参考链接：https://example.com/ref");
    expect(project?.status).toBe("draft");

    expect(() => convertInspirationToProject(testDb.db, item.id)).toThrowError(/已转为内容项目/);
    deleteInspirationItem(testDb.db, item.id);
    expect(
      testDb.db.select().from(contentProjects).where(eq(contentProjects.id, converted.projectId)).get(),
    ).toBeTruthy();
  });
});

describe("公开作品链接解析", () => {
  it("拒绝非 http、凭据、本机/内网/保留地址与解析到私有 IP 的域名", async () => {
    const blocked = [
      "ftp://example.com/a",
      "http://user:pass@example.com/a",
      "http://localhost/a",
      "http://foo.local/a",
      "http://127.0.0.1/a",
      "http://10.0.0.1/a",
      "http://172.16.0.1/a",
      "http://192.168.1.1/a",
      "http://169.254.169.254/latest/meta-data",
      "http://[::1]/a",
      "http://[fc00::1]/a",
      "http://[::ffff:127.0.0.1]/a",
      "https://2130706433/a",
      "https://0.0.0.0/a",
      "https://224.0.0.1/a",
    ];
    for (const url of blocked) {
      await expect(assertPublicHttpUrl(url, { lookup: publicLookup() }), url).rejects.toBeInstanceOf(
        ResearchError,
      );
    }
    await expect(
      assertPublicHttpUrl("https://internal.example.com/a", {
        lookup: async () => ["10.0.0.5"],
      }),
    ).rejects.toThrowError(/内网或本机/);
    await expect(
      assertPublicHttpUrl("https://missing.example.com/a", {
        lookup: async () => {
          throw new Error("ENOTFOUND");
        },
      }),
    ).rejects.toThrowError(/无法解析/);
    await expect(
      assertPublicHttpUrl("https://example.com/a", { lookup: publicLookup() }),
    ).resolves.toBeInstanceOf(URL);
  });

  it("提取 Open Graph / meta / JSON-LD / 标题 / 正文摘要，清理脚本与非法封面", () => {
    const html = `<!doctype html><html><head>
      <title>页面标题</title>
      <meta property="og:title" content="OG 标题 &amp; 更多">
      <meta name="description" content="Meta 描述">
      <meta name="author" content="作者甲">
      <meta property="article:published_time" content="2026-12-01T08:00:00Z">
      <meta property="og:image" content="javascript:alert(1)">
      <meta property="og:site_name" content="示例站点">
      <meta name="keywords" content="面试, 简历，转行">
      <script>alert("should be removed")</script>
    </head><body>
      <article><h1>正文标题</h1><p>正文内容 &nbsp; 第二段</p>
      <script>evil()</script></article>
    </body></html>`;
    const metadata = extractPublicWorkMetadata(html, "https://example.com/post/1");
    expect(metadata).toMatchObject({
      title: "OG 标题 & 更多",
      description: "Meta 描述",
      author: "作者甲",
      publishedAt: "2026-12-01T08:00:00.000Z",
      siteName: "示例站点",
      tags: ["面试", "简历", "转行"],
      coverUrl: null,
      url: "https://example.com/post/1",
    });
    expect(metadata.excerpt).toContain("正文内容");
    expect(metadata.excerpt).not.toContain("evil");

    const jsonLdHtml = `<html><head><script type="application/ld+json">
      {"@type":"Article","headline":"JSON-LD 标题","description":"JSON-LD 描述","author":{"name":"作者乙"},
       "datePublished":"2026-11-01","image":{"url":"/cover.jpg"},"keywords":["标签A","标签B"]}
    </script></head><body></body></html>`;
    const jsonLd = extractPublicWorkMetadata(jsonLdHtml, "https://example.com/post/2");
    expect(jsonLd).toMatchObject({
      title: "JSON-LD 标题",
      description: "JSON-LD 描述",
      author: "作者乙",
      coverUrl: "https://example.com/cover.jpg",
      tags: ["标签A", "标签B"],
    });
    expect(decodeHtmlEntities("A &lt; B &#x4e2d; &#25991;")).toBe("A < B 中 文");
  });

  it("正常抓取 HTML、逐跳校验重定向、拒绝私有重定向与非 HTML、限制大小与超时", async () => {
    const html = `<html><head><meta property="og:title" content="抓取结果"></head><body><p>正文</p></body></html>`;
    const ok = await parsePublicWorkUrl("https://example.com/a", {
      lookup: publicLookup(),
      env: {},
      fetchImpl: (async () => htmlResponse(html)) as typeof fetch,
    });
    expect(ok.title).toBe("抓取结果");

    const redirectToPrivate = vi.fn(async (url: string) => {
      if (url === "https://example.com/start") {
        return new Response(null, {
          status: 301,
          headers: { location: "http://127.0.0.1/secret" },
        });
      }
      return htmlResponse(html);
    });
    await expect(
      parsePublicWorkUrl("https://example.com/start", {
        lookup: publicLookup(),
        env: {},
        fetchImpl: redirectToPrivate as unknown as typeof fetch,
      }),
    ).rejects.toThrowError(/本机或内网/);
    expect(redirectToPrivate).toHaveBeenCalledTimes(1);

    let redirectHops = 0;
    const tooManyRedirects = vi.fn(async () => {
      redirectHops += 1;
      return new Response(null, {
        status: 302,
        headers: { location: `https://example.com/hop-${redirectHops}` },
      });
    });
    await expect(
      parsePublicWorkUrl("https://example.com/loop", {
        lookup: publicLookup(),
        env: {},
        fetchImpl: tooManyRedirects as unknown as typeof fetch,
      }),
    ).rejects.toThrowError(/重定向次数过多/);
    expect(redirectHops).toBe(4);

    await expect(
      parsePublicWorkUrl("https://example.com/json", {
        lookup: publicLookup(),
        env: {},
        fetchImpl: (async () =>
          new Response("{}", {
            headers: { "content-type": "application/json" },
          })) as typeof fetch,
      }),
    ).rejects.toThrowError(/仅支持解析公开 HTML/);

    await expect(
      parsePublicWorkUrl("https://example.com/big", {
        lookup: publicLookup(),
        env: {},
        fetchImpl: (async () => htmlResponse("<html></html>", { "content-length": "999999" })) as typeof fetch,
      }),
    ).rejects.toThrowError(/内容过大/);

    await expect(
      parsePublicWorkUrl("https://example.com/streambig", {
        lookup: publicLookup(),
        env: {},
        fetchImpl: (async () =>
          htmlResponse(`<html><body>${"a".repeat(520 * 1024)}</body></html>`)) as typeof fetch,
      }),
    ).rejects.toThrowError(/内容过大/);

    await expect(
      parsePublicWorkUrl("https://example.com/timeout", {
        lookup: publicLookup(),
        env: {},
        fetchImpl: (async () => {
          const error = new Error("timeout");
          error.name = "TimeoutError";
          throw error;
        }) as typeof fetch,
      }),
    ).rejects.toThrowError(/超时/);

    await expect(
      parsePublicWorkUrl("https://example.com/empty", {
        lookup: publicLookup(),
        env: {},
        fetchImpl: (async () => htmlResponse("<html><body></body></html>")) as typeof fetch,
      }),
    ).rejects.toThrowError(/手动添加/);
  });

  it("fake 模式不访问网络与 DNS 并返回确定性元数据", async () => {
    const fetchImpl = vi.fn();
    const lookup = vi.fn(async () => {
      throw new Error("should not lookup");
    });
    const metadata = await parsePublicWorkUrl("https://example.com/post/42", {
      env: { RESEARCH_PUBLIC_FETCH_MODE: "fake" },
      fetchImpl: fetchImpl as unknown as typeof fetch,
      lookup,
    });
    expect(metadata.title).toBe("公开作品参考：example.com/post/42");
    expect(metadata.author).toBe("示例作者");
    expect(fetchImpl).not.toHaveBeenCalled();
    expect(lookup).not.toHaveBeenCalled();
  });
});
