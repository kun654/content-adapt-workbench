import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  AdapterConfigError,
  getAdaptersRoot,
  loadAdapterConfig,
  parseAdapterConfigJson,
  validateAdapterConfig,
} from "./config.ts";
import { CONNECTOR_PLATFORM_IDS } from "./types.ts";

const tempDirs: string[] = [];

afterEach(() => {
  for (const dir of tempDirs.splice(0)) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe("平台适配器配置 schema", () => {
  it("四个平台配置均通过校验且 required 字段完整", () => {
    for (const platform of CONNECTOR_PLATFORM_IDS) {
      const config = loadAdapterConfig(platform);
      expect(config.platform).toBe(platform);
      expect(config.adapterVersion).toMatch(/^\d+\.\d+\.\d+$/);
      expect(config.verifiedAt === null || /^\d{4}-\d{2}-\d{2}$/.test(config.verifiedAt)).toBe(
        true,
      );
      for (const host of config.allowedHosts) {
        expect(new URL(config.officialUrls.works).hostname).toBe(host);
        expect(new URL(config.officialUrls.login).hostname).toBe(host);
      }
    }
  });

  it("缺少必填项或字段非法时给出明确错误", () => {
    const base = loadAdapterConfig("xiaohongshu");
    const missingVerified = { ...base } as Record<string, unknown>;
    delete missingVerified.verifiedAt;
    expect(() => validateAdapterConfig(missingVerified)).toThrow(AdapterConfigError);
    expect(() => validateAdapterConfig(missingVerified)).toThrow(/verifiedAt/);

    const missingTitle = structuredClone(base);
    delete (missingTitle.fieldMap as Partial<typeof base.fieldMap>).title;
    expect(() => validateAdapterConfig(missingTitle)).toThrow(/fieldMap\.title/);

    const badPlatform = { ...structuredClone(base), platform: "kuaishou" };
    expect(() => validateAdapterConfig(badPlatform)).toThrow(/platform/);

    const badVersion = { ...structuredClone(base), adapterVersion: "v1" };
    expect(() => validateAdapterConfig(badVersion)).toThrow(/adapterVersion/);

    const badVerifiedAt = { ...structuredClone(base), verifiedAt: "2026-02-30" };
    expect(() => validateAdapterConfig(badVerifiedAt)).toThrow(/verifiedAt/);

    const badHost = structuredClone(base);
    badHost.officialUrls.works = "https://evil.example.com/creator";
    expect(() => validateAdapterConfig(badHost)).toThrow(/allowedHosts/);

    const badFieldType = structuredClone(base);
    badFieldType.fieldMap.views = { selector: ".views", type: "text" };
    expect(() => validateAdapterConfig(badFieldType)).toThrow(/views/);

    const badRegex = structuredClone(base);
    badRegex.structureMarkers.urlPatterns = ["("];
    expect(() => validateAdapterConfig(badRegex)).toThrow(/正则表达式/);

    const badTimeout = structuredClone(base);
    badTimeout.wait.pageTimeoutMs = 10;
    expect(() => validateAdapterConfig(badTimeout)).toThrow(/pageTimeoutMs/);
  });

  it("发布页预填配置：4 平台完整、版本 1.1.0、verifiedAt 保持 null，非法发布配置被拒绝", () => {
    for (const platform of CONNECTOR_PLATFORM_IDS) {
      const config = loadAdapterConfig(platform);
      expect(config.adapterVersion).toBe("1.1.0");
      expect(config.verifiedAt).toBeNull();
      expect(new URL(config.publish.url).hostname).toBe(config.allowedHosts[0]);
      expect(config.publish.fieldOrder.length).toBeGreaterThan(0);
      const configured = Object.keys(config.publish.fields);
      for (const field of configured) {
        expect(config.publish.fieldOrder).toContain(field);
      }
      expect(config.publish.upload?.inputSelector).toBeTruthy();
      expect(config.publish.manualFields.length).toBeGreaterThan(0);
    }

    const base = loadAdapterConfig("xiaohongshu");
    const missingPublish = structuredClone(base) as Record<string, unknown>;
    delete missingPublish.publish;
    expect(() => validateAdapterConfig(missingPublish)).toThrow(/publish/);

    const badPublishHost = structuredClone(base);
    badPublishHost.publish.url = "https://evil.example.com/publish";
    expect(() => validateAdapterConfig(badPublishHost)).toThrow(/publish\.url/);

    const missingOrderField = structuredClone(base);
    missingOrderField.publish.fieldOrder = ["title"];
    expect(() => validateAdapterConfig(missingOrderField)).toThrow(/fieldOrder/);

    const coverWithoutUpload = structuredClone(base);
    delete coverWithoutUpload.publish.upload;
    expect(() => validateAdapterConfig(coverWithoutUpload)).toThrow(/dependsOnUpload/);

    const badPublishRegex = structuredClone(base);
    badPublishRegex.publish.structureMarkers.urlPatterns = ["("];
    expect(() => validateAdapterConfig(badPublishRegex)).toThrow(/发布页 URL 结构模式/);

    const noFields = structuredClone(base);
    noFields.publish.fields = {};
    noFields.publish.fieldOrder = ["title"];
    expect(() => validateAdapterConfig(noFields)).toThrow(/publish\.fields/);
  });

  it("评论页配置：4 平台完整、verifiedAt 保持 null、域名与字段类型非法被拒绝", () => {
    for (const platform of CONNECTOR_PLATFORM_IDS) {
      const config = loadAdapterConfig(platform);
      expect(config.verifiedAt).toBeNull();
      expect(new URL(config.comments.url).hostname).toBe(config.allowedHosts[0]);
      expect(config.comments.limits.maxPages).toBeGreaterThanOrEqual(1);
      expect(config.comments.limits.maxPages).toBeLessThanOrEqual(5);
      expect(config.comments.limits.maxComments).toBeGreaterThanOrEqual(1);
      expect(config.comments.limits.maxComments).toBeLessThanOrEqual(500);
      expect(config.comments.selectors.nextPage).toBeTruthy();
    }

    const base = loadAdapterConfig("xiaohongshu");
    const missingComments = structuredClone(base) as Record<string, unknown>;
    delete missingComments.comments;
    expect(() => validateAdapterConfig(missingComments)).toThrow(/comments/);

    const badHost = structuredClone(base);
    badHost.comments.url = "https://evil.example.com/comments";
    expect(() => validateAdapterConfig(badHost)).toThrow(/comments\.url/);

    const badRegex = structuredClone(base);
    badRegex.comments.structureMarkers.urlPatterns = ["("];
    expect(() => validateAdapterConfig(badRegex)).toThrow(/评论页 URL 结构模式/);

    const badPages = structuredClone(base);
    badPages.comments.limits.maxPages = 6;
    expect(() => validateAdapterConfig(badPages)).toThrow(/maxPages/);

    const badComments = structuredClone(base);
    badComments.comments.limits.maxComments = 0;
    expect(() => validateAdapterConfig(badComments)).toThrow(/maxComments/);

    const badFieldType = structuredClone(base);
    badFieldType.comments.fieldMap.content = { selector: ".content", type: "number" };
    expect(() => validateAdapterConfig(badFieldType)).toThrow(/content/);

    const missingContent = structuredClone(base);
    delete (missingContent.comments.fieldMap as Partial<typeof base.comments.fieldMap>)
      .content;
    expect(() => validateAdapterConfig(missingContent)).toThrow(/fieldMap\.content/);
  });

  it("非法 JSON、缺失配置文件或 platform 与目录不一致时加载失败", () => {
    expect(() => parseAdapterConfigJson("{bad json")).toThrow(/合法的 JSON/);

    const root = fs.mkdtempSync(path.join(os.tmpdir(), "connector-config-"));
    tempDirs.push(root);
    expect(() => loadAdapterConfig("douyin", root)).toThrow(/缺少平台配置文件/);

    const dir = path.join(root, "douyin");
    fs.mkdirSync(dir, { recursive: true });
    const other = loadAdapterConfig("xiaohongshu");
    fs.writeFileSync(path.join(dir, "adapter.config.json"), JSON.stringify(other));
    expect(() => loadAdapterConfig("douyin", root)).toThrow(/与目录不一致/);

    fs.writeFileSync(
      path.join(dir, "adapter.config.json"),
      JSON.stringify({
        ...other,
        platform: "douyin",
        officialUrls: {
          ...other.officialUrls,
          works: "https://creator.douyin.com/creator-micro/content/manage",
        },
      }),
    );
    expect(() => loadAdapterConfig("douyin", root)).toThrow(/allowedHosts/);

    expect(getAdaptersRoot()).toContain("adapters");
  });
});
