import type {
  MemoryKind,
  MemoryScope,
  MemorySource,
  MemoryVersionAction,
} from "./types";

export function formatMemorySourceLabel(source: MemorySource): string {
  switch (source) {
    case "manual":
      return "手动";
    case "edit_learning":
      return "编辑学习";
    case "agent":
      return "Agent";
    case "auto_extracted":
      return "自动抽取";
  }
}

export function formatMemoryKindLabel(kind: MemoryKind): string {
  switch (kind) {
    case "fact":
      return "事实";
    case "decision":
      return "决策";
    case "lesson":
      return "经验";
    case "open_loop":
      return "未完成事项";
  }
}

export function memoryScopeLabel(scope: MemoryScope): string {
  return scope === "global" ? "全局" : "项目";
}

export function memoryVersionActionLabel(action: MemoryVersionAction): string {
  switch (action) {
    case "create":
      return "创建";
    case "update":
      return "更新";
    case "delete":
      return "删除";
  }
}
