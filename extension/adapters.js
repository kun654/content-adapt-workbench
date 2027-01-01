/* global module */
(function (root) {
  // 平台页面结构会变化；verifiedAt 为 null 表示尚未在真实账号页面完成端到端核对。
  // 页面改版时优先调整这里的文本/选择器，失败时任务会保守停下并交由用户处理。
  const adapters = {
    xiaohongshu: {
      platform: "xiaohongshu",
      version: "1.0.0",
      verifiedAt: null,
      autoPublish: true,
      publishUrl: "https://creator.xiaohongshu.com/publish/publish",
      loginUrl: "https://creator.xiaohongshu.com/login",
      loginPatterns: ["/login", "passport", "signin"],
      riskTexts: ["安全验证", "请完成验证", "拖动滑块", "访问过于频繁", "操作过于频繁", "账号异常", "身份验证"],
      mediaTabs: {
        image: { texts: ["上传图文", "图文", "写笔记"] },
        video: { texts: ["上传视频", "视频"] },
      },
      upload: {
        image: {
          inputSelectors: [
            "input[type='file'][accept*='image']",
            "input[type='file'][accept*='png']",
            "input[type='file'][accept*='jpg']",
          ],
          uploadingTexts: ["正在上传", "上传中", "处理中"],
          waitTimeoutMs: 120000,
          minSettleMs: 1500,
        },
        video: {
          inputSelectors: ["input[type='file'][accept*='video']", "input[type='file'][accept*='mp4']"],
          uploadingTexts: ["正在上传", "上传中", "视频处理中", "转码中", "处理中"],
          waitTimeoutMs: 300000,
          minSettleMs: 3000,
        },
      },
      tagsAppend: true,
      fields: {
        title: {
          selectors: ["input[placeholder*='标题']", "input[placeholder*='填写标题']"],
          hints: ["标题"],
          required: true,
        },
        body: {
          selectors: [
            "textarea[placeholder*='正文']",
            "textarea[placeholder*='描述']",
            "[contenteditable='true'][data-placeholder*='正文']",
            "[contenteditable='true'][data-placeholder*='描述']",
            "[contenteditable='true']",
          ],
          hints: ["正文", "描述", "想说的话", "输入内容"],
          required: true,
        },
        tags: { selectors: [], hints: ["话题", "标签"], required: false },
        intro: { selectors: [], hints: ["简介"], required: false },
        coverText: { selectors: [], hints: ["封面"], required: false },
      },
      publish: {
        selectors: ["button[class*='publish']"],
        texts: ["发布笔记", "发布"],
        excludeTexts: ["定时", "草稿", "取消", "暂存", "存草稿"],
        confirmTexts: ["确认发布", "确定发布", "继续发布"],
        successTexts: ["发布成功", "笔记发布成功"],
        successUrlPatterns: ["/publish/success", "/publish/result"],
      },
    },
    douyin: {
      platform: "douyin",
      version: "1.0.0",
      verifiedAt: null,
      autoPublish: true,
      publishUrl: "https://creator.douyin.com/creator-micro/content/publish",
      loginUrl: "https://creator.douyin.com/",
      loginPatterns: ["/login", "passport", "signin"],
      riskTexts: ["安全验证", "请完成验证", "拖动滑块", "访问过于频繁", "操作过于频繁", "账号异常", "身份验证"],
      mediaTabs: {
        image: { texts: ["发布图文", "图文", "上传图文"] },
        video: { texts: ["发布视频", "视频", "上传视频"] },
      },
      upload: {
        image: {
          inputSelectors: [
            "input[type='file'][accept*='image']",
            "input[type='file'][accept*='png']",
            "input[type='file'][accept*='jpg']",
          ],
          uploadingTexts: ["正在上传", "上传中", "处理中"],
          waitTimeoutMs: 120000,
          minSettleMs: 1500,
        },
        video: {
          inputSelectors: ["input[type='file'][accept*='video']", "input[type='file'][accept*='mp4']"],
          uploadingTexts: ["正在上传", "上传中", "视频处理中", "转码中", "处理中"],
          waitTimeoutMs: 300000,
          minSettleMs: 3000,
        },
      },
      tagsAppend: true,
      fields: {
        title: {
          selectors: ["input[placeholder*='标题']", "input[placeholder*='填写标题']", "input[placeholder*='作品标题']"],
          hints: ["标题"],
          required: true,
        },
        body: {
          selectors: [
            "textarea[placeholder*='描述']",
            "textarea[placeholder*='作品']",
            "[contenteditable='true'][data-placeholder*='描述']",
            "[contenteditable='true'][data-placeholder*='作品']",
            "[contenteditable='true']",
          ],
          hints: ["描述", "作品", "简介", "添加作品描述"],
          required: true,
        },
        tags: { selectors: [], hints: ["话题", "标签"], required: false },
        intro: { selectors: [], hints: ["简介"], required: false },
        coverText: { selectors: [], hints: ["封面"], required: false },
      },
      publish: {
        selectors: [],
        texts: ["发布", "立即发布"],
        excludeTexts: ["定时", "草稿", "取消", "暂存", "存草稿", "保存"],
        confirmTexts: ["确认发布", "确定发布", "继续发布"],
        successTexts: ["发布成功", "作品发布成功"],
        successUrlPatterns: ["/creator-micro/content/manage"],
      },
    },
    shipinhao: {
      platform: "shipinhao",
      version: "1.0.0",
      verifiedAt: null,
      autoPublish: true,
      publishUrl: "https://channels.weixin.qq.com/platform/post/create",
      loginUrl: "https://channels.weixin.qq.com/",
      loginPatterns: ["/login", "passport", "signin"],
      riskTexts: ["安全验证", "请完成验证", "拖动滑块", "访问过于频繁", "操作过于频繁", "账号异常", "身份验证"],
      mediaTabs: {
        video: { texts: ["上传视频", "发表视频", "视频"] },
      },
      upload: {
        video: {
          inputSelectors: ["input[type='file'][accept*='video']", "input[type='file'][accept*='mp4']"],
          uploadingTexts: ["正在上传", "上传中", "视频处理中", "转码中", "处理中"],
          waitTimeoutMs: 300000,
          minSettleMs: 3000,
        },
      },
      tagsAppend: true,
      fields: {
        title: {
          selectors: ["input[placeholder*='标题']", "input[placeholder*='短标题']"],
          hints: ["标题"],
          required: true,
        },
        body: {
          selectors: [
            "textarea[placeholder*='描述']",
            "[contenteditable='true'][data-placeholder*='描述']",
            "[contenteditable='true']",
          ],
          hints: ["描述", "文案", "正文"],
          required: true,
        },
        tags: { selectors: [], hints: ["话题", "标签"], required: false },
        intro: { selectors: [], hints: ["简介"], required: false },
        coverText: { selectors: [], hints: ["封面"], required: false },
      },
      publish: {
        selectors: [],
        texts: ["发表", "发布"],
        excludeTexts: ["定时", "草稿", "取消", "暂存", "存草稿", "保存"],
        confirmTexts: ["确认发表", "确认发布"],
        successTexts: ["发表成功", "发布成功"],
        successUrlPatterns: ["/platform/post/list"],
      },
    },
    wechat: {
      platform: "wechat",
      version: "1.0.0",
      verifiedAt: null,
      autoPublish: false,
      uploadsMedia: false,
      publishUrl:
        "https://mp.weixin.qq.com/cgi-bin/appmsg?t=media/appmsg_edit&action=edit&type=77&isNew=1",
      loginUrl: "https://mp.weixin.qq.com/",
      loginPatterns: ["/cgi-bin/loginpage", "loginpage", "passport"],
      riskTexts: ["安全验证", "请完成验证", "拖动滑块", "访问过于频繁", "操作过于频繁", "账号异常", "身份验证"],
      mediaTabs: {},
      upload: {},
      tagsAppend: false,
      fields: {
        title: {
          selectors: ["#title", "input[placeholder*='标题']", "textarea[placeholder*='标题']"],
          hints: ["标题"],
          required: true,
        },
        body: {
          selectors: [
            "#js_content",
            ".ProseMirror",
            "[contenteditable='true'][data-placeholder*='正文']",
            "[contenteditable='true']",
          ],
          hints: ["正文", "输入正文"],
          required: true,
        },
        tags: { selectors: [], hints: [], required: false },
        intro: { selectors: [], hints: ["摘要"], required: false },
        coverText: { selectors: [], hints: [], required: false },
      },
      publish: {
        selectors: [],
        texts: ["发表", "群发"],
        excludeTexts: ["定时", "草稿", "取消", "暂存", "保存为草稿"],
        confirmTexts: [],
        successTexts: ["发表成功", "群发成功"],
        successUrlPatterns: [],
      },
    },
  };

  function getAdapter(platform) {
    return Object.prototype.hasOwnProperty.call(adapters, platform) ? adapters[platform] : null;
  }

  const api = {
    adapters,
    getAdapter,
    listPlatforms() {
      return Object.keys(adapters);
    },
  };

  root.WBPublishAdapters = api;
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : self);
