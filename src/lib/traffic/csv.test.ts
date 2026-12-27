import { describe, expect, it } from "vitest";
import {
  analyzeCsvImport,
  parseCsvText,
  validateCsvFileMeta,
} from "./csv";
import {
  CsvImportError,
  MAX_CSV_FILE_BYTES,
  MAX_CSV_ROWS,
} from "./types";

const HEADER = "日期,平台,播放/阅读,点赞,评论,分享,粉丝变化,标题";

function csv(...rows: string[]): string {
  return [HEADER, ...rows].join("\n");
}

describe("CSV 解析与预览校验", () => {
  it("解析 BOM、引号、转义与 CRLF，并自动识别中文列名", () => {
    const text =
      '\uFEFF日期,平台,播放/阅读,点赞,评论,分享,粉丝变化,标题\r\n' +
      '2026-12-27,小红书,1200,80,6,3,4,"标题,含逗号""引号"""\r\n' +
      '2026-12-27,wechat,640,32,2,1,-1,"多行\n标题"\r\n';
    const analysis = analyzeCsvImport({ text });

    expect(analysis.headers[0]).toBe("日期");
    expect(analysis.mapping).toEqual({
      date: 0,
      platform: 1,
      views: 2,
      likes: 3,
      comments: 4,
      shares: 5,
      followerDelta: 6,
      title: 7,
      project: null,
    });
    expect(analysis.totalRows).toBe(2);
    expect(analysis.validRows).toHaveLength(2);
    expect(analysis.errorRows).toEqual([]);
    expect(analysis.validRows[0]).toMatchObject({
      rowNumber: 2,
      statDate: "2026-12-27",
      platform: "xiaohongshu",
      title: '标题,含逗号"引号"',
      views: 1200,
      followerDelta: 4,
    });
    expect(analysis.validRows[1]).toMatchObject({
      rowNumber: 3,
      platform: "wechat",
      title: "多行 标题",
      followerDelta: -1,
    });
  });

  it("逐行报告错误行并保留有效行，行号对应原始 CSV 行", () => {
    const text = csv(
      "2026-12-27,抖音,100,1,2,3,0,正常作品",
      "2026-13-40,抖音,100,1,2,3,0,日期错误",
      "2026-12-27,微博,100,1,2,3,0,平台错误",
      "2026-12-27,抖音,-1,1,2,3,0,负数错误",
      "2026-12-27,抖音,1.5,1,2,3,0,小数错误",
      "2026-12-27,抖音,100,1,2,3",
      "2026-12-27,抖音,100,1,2,3,0,多列错误,extra",
    );
    const analysis = analyzeCsvImport({ text });

    expect(analysis.totalRows).toBe(7);
    expect(analysis.validRows).toHaveLength(1);
    expect(analysis.validRows[0]).toMatchObject({
      rowNumber: 2,
      platform: "douyin",
      title: "正常作品",
      views: 100,
    });
    expect(analysis.errorRows.map((row) => row.rowNumber)).toEqual([3, 4, 5, 6, 7, 8]);

    const messages = new Map(
      analysis.errorRows.map((row) => [row.rowNumber, row.messages.join("；")]),
    );
    expect(messages.get(3)).toContain("日期格式应为 YYYY-MM-DD");
    expect(messages.get(4)).toContain("平台只能是");
    expect(messages.get(5)).toContain("播放/阅读不能为负数");
    expect(messages.get(6)).toContain("播放/阅读必须是整数");
    expect(messages.get(7)).toContain("粉丝变化不能为空");
    expect(messages.get(8)).toContain("列数超过表头列数");
  });

  it("支持自定义列映射，并按项目 ID 或唯一标题匹配内容项目", () => {
    const text = [
      "统计日;渠道;阅读;赞;评;转;涨粉;作品名;归属项目",
      "2026-12-26;公众号;900;40;5;2;3;自定义标题;p1",
      "2026-12-26;小红书;100;1;1;1;0;;唯一项目",
      "2026-12-26;小红书;100;1;1;1;0;;同名项目",
      "2026-12-26;小红书;100;1;1;1;0;;不存在",
    ].join("\n");
    const semicolonAnalysis = analyzeCsvImport({ text });
    // 分隔符是分号而不是逗号：整行落在第一列，无法识别平台等必填列。
    expect(semicolonAnalysis.mapping).toBeNull();
    expect(semicolonAnalysis.missingFields).toContain("platform");

    const commaText = text.replaceAll(";", ",");
    const commaAnalysis = analyzeCsvImport({
      text: commaText,
      rawMapping: {
        date: 0,
        platform: 1,
        views: 2,
        likes: 3,
        comments: 4,
        shares: 5,
        followerDelta: 6,
        title: 7,
        project: 8,
      },
      projects: [
        { id: "p1", title: "项目一" },
        { id: "p2", title: "同名项目" },
        { id: "p3", title: "同名项目" },
        { id: "p4", title: "唯一项目" },
      ],
    });
    expect(commaAnalysis.validRows).toHaveLength(2);
    expect(commaAnalysis.validRows[0]).toMatchObject({
      platform: "wechat",
      contentProjectId: "p1",
      title: "自定义标题",
    });
    expect(commaAnalysis.validRows[1]).toMatchObject({
      platform: "xiaohongshu",
      contentProjectId: "p4",
      title: "唯一项目",
    });
    expect(commaAnalysis.errorRows).toHaveLength(2);
    expect(commaAnalysis.errorRows[0].messages.join("")).toContain("项目名称不唯一");
    expect(commaAnalysis.errorRows[1].messages.join("")).toContain("未找到匹配的内容项目");
  });

  it("未提供标题和项目时生成平台+日期汇总标题", () => {
    const text =
      "日期,平台,播放/阅读,点赞,评论,分享,粉丝变化\n2026-12-27,视频号,500,10,1,2,3";
    const analysis = analyzeCsvImport({
      text,
      rawMapping: {
        date: 0,
        platform: 1,
        views: 2,
        likes: 3,
        comments: 4,
        shares: 5,
        followerDelta: 6,
      },
    });
    expect(analysis.validRows[0]).toMatchObject({
      platform: "shipinhao",
      title: "视频号 2026-12-27 汇总",
      contentProjectId: null,
    });
  });

  it("缺少必填列映射时返回 missingFields，不产生有效行但仍给出预览", () => {
    const text = "日期,平台\n2026-12-27,小红书\n2026-12-26,抖音";
    const analysis = analyzeCsvImport({ text });
    expect(analysis.mapping).toBeNull();
    expect(analysis.missingFields).toEqual([
      "views",
      "likes",
      "comments",
      "shares",
      "followerDelta",
    ]);
    expect(analysis.selectedMapping).toEqual({ date: 0, platform: 1 });
    expect(analysis.validRows).toEqual([]);
    expect(analysis.errorRows).toEqual([]);
    expect(analysis.sampleRows).toEqual([
      ["2026-12-27", "小红书"],
      ["2026-12-26", "抖音"],
    ]);
    expect(analysis.totalRows).toBe(2);
  });

  it("拒绝重复使用同一列与越界映射", () => {
    const text = csv("2026-12-27,小红书,100,1,2,3,0,作品");
    expect(() =>
      analyzeCsvImport({
        text,
        rawMapping: {
          date: 0,
          platform: 0,
          views: 2,
          likes: 3,
          comments: 4,
          shares: 5,
          followerDelta: 6,
        },
      }),
    ).toThrow(CsvImportError);
    expect(() =>
      analyzeCsvImport({
        text,
        rawMapping: { date: 99, platform: 1, views: 2, likes: 3, comments: 4, shares: 5, followerDelta: 6 },
      }),
    ).toThrow(/映射的列不存在/);
  });

  it("预览最多返回 5 行样例行", () => {
    const rows = Array.from({ length: 6 }, (_, index) =>
      `2026-12-2${index},小红书,${100 + index},1,1,1,0,作品${index}`,
    );
    const analysis = analyzeCsvImport({ text: csv(...rows) });
    expect(analysis.totalRows).toBe(6);
    expect(analysis.sampleRows).toHaveLength(5);
    expect(analysis.validRows).toHaveLength(6);
  });

  it("数值边界、标题长度与粉丝变化负数校验", () => {
    const longTitle = "长".repeat(501);
    const text = csv(
      "2026-12-27,小红书,1000000001,0,0,0,0,超大播放",
      `2026-12-27,小红书,10,0,0,0,-5,${longTitle}`,
    );
    const analysis = analyzeCsvImport({ text });
    expect(analysis.validRows).toHaveLength(0);
    expect(analysis.errorRows[0].messages.join("")).toContain("播放/阅读超出范围");
    expect(analysis.errorRows[1].messages.join("")).toContain("标题不能超过 500 个字符");
  });

  it("拒绝空文件、无数据行、未闭合引号、二进制与超限文件", () => {
    expect(() => parseCsvText("")).toThrow(CsvImportError);
    expect(() => parseCsvText(HEADER)).toThrow(/没有数据行/);
    expect(() => parseCsvText('日期,平台\n"未闭合,2026-12-27')).toThrow(/引号未闭合/);
    expect(() => parseCsvText("日期,平台\n\u0000,2026-12-27")).toThrow(/二进制/);

    const tooManyRows = Array.from({ length: MAX_CSV_ROWS + 1 }, () =>
      "2026-12-27,小红书,1,0,0,0,0",
    ).join("\n");
    expect(() => parseCsvText(`日期,平台,播放/阅读,点赞,评论,分享,粉丝变化\n${tooManyRows}`)).toThrow(
      new RegExp(`不能超过 ${MAX_CSV_ROWS} 行`),
    );

    const huge = `${HEADER}\n2026-12-27,小红书,1,0,0,0,0,${"a".repeat(MAX_CSV_FILE_BYTES)}`;
    expect(() => parseCsvText(huge)).toThrow(/不能超过 1024 KB/);
  });

  it("校验文件类型、大小与空文件提示", () => {
    expect(() =>
      validateCsvFileMeta({ name: "data.txt", type: "text/plain", size: 10 }),
    ).toThrow(/仅支持导入 \.csv/);
    expect(() =>
      validateCsvFileMeta({ name: "data.csv", type: "text/csv", size: 0 }),
    ).toThrow(/为空/);
    expect(() =>
      validateCsvFileMeta({
        name: "data.csv",
        type: "application/octet-stream",
        size: MAX_CSV_FILE_BYTES + 1,
      }),
    ).toThrow(/不能超过 1024 KB/);
    expect(() =>
      validateCsvFileMeta({ name: "data.csv", type: "text/csv", size: 100 }),
    ).not.toThrow();
  });
});
