import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ModelSettingsPanel } from "@/components/settings/model-settings-panel";
import { getPublicModelConfig } from "./config";

describe("模型设置页 HTML 不泄露 API Key", () => {
  it("公开配置渲染的 HTML 不含测试密钥，只显示已配置状态", () => {
    const secret = "sk-html-render-secret-987654321";
    const config = getPublicModelConfig({
      MODEL_PROVIDER: "openai-compatible",
      OPENAI_BASE_URL: "https://api.example.com/v1",
      OPENAI_API_KEY: secret,
      MODEL_NAME: "test-model",
    });
    const html = renderToStaticMarkup(createElement(ModelSettingsPanel, { config }));
    expect(html).not.toContain(secret);
    expect(html).not.toContain("OPENAI_API_KEY");
    expect(html).toContain("已配置");
    expect(html).toContain("test-model");
    expect(html).toContain("https://api.example.com/v1");
  });

  it("配置不完整时 HTML 显示缺失变量名与中文原因", () => {
    const config = getPublicModelConfig({
      MODEL_PROVIDER: "openai-compatible",
      OPENAI_API_KEY: "sk-should-not-render-secret",
    });
    const html = renderToStaticMarkup(createElement(ModelSettingsPanel, { config }));
    expect(html).not.toContain("sk-should-not-render-secret");
    expect(html).toContain("OPENAI_BASE_URL");
    expect(html).toContain("MODEL_NAME");
    expect(html).toContain("模型配置不完整");
  });
});
