export const MEMORY_SCOPES = ["global", "project"] as const;
export type MemoryScope = (typeof MEMORY_SCOPES)[number];

export const MEMORY_KINDS = ["fact", "decision", "lesson", "open_loop"] as const;
export type MemoryKind = (typeof MEMORY_KINDS)[number];

export const MEMORY_SOURCES = ["manual", "edit_learning", "agent", "auto_extracted"] as const;
export type MemorySource = (typeof MEMORY_SOURCES)[number];

export const MEMORY_LENGTH_PREFERENCES = ["short", "medium", "long"] as const;
export type MemoryLengthPreference = (typeof MEMORY_LENGTH_PREFERENCES)[number];

export const MEMORY_EMOJI_USAGES = ["avoid", "sparing", "free"] as const;
export type MemoryEmojiUsage = (typeof MEMORY_EMOJI_USAGES)[number];

export const MEMORY_VERSION_ACTIONS = ["create", "update", "delete"] as const;
export type MemoryVersionAction = (typeof MEMORY_VERSION_ACTIONS)[number];

export type MemoryStructuredFields = Record<string, unknown>;

export type StylePreferences = {
  id: string;
  tone: string;
  lengthPreference: MemoryLengthPreference;
  emojiUsage: MemoryEmojiUsage;
  tagCount: number | null;
  commonPhrases: string[];
  bannedWords: string[];
  learnFromEdits: boolean;
  autoMemoryEnabled: boolean;
  revision: number;
  createdAt: Date;
  updatedAt: Date;
};

export type MemoryEntry = {
  id: string;
  projectId: string | null;
  scope: MemoryScope;
  kind: MemoryKind;
  content: string;
  structured: MemoryStructuredFields | null;
  source: MemorySource;
  sourceRef: string;
  confidence: number;
  importance: number;
  expiresAt: Date | null;
  revision: number;
  embedding: number[] | null;
  deletedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
};

export type MemoryEntrySnapshot = {
  id: string;
  projectId: string | null;
  scope: MemoryScope;
  kind: MemoryKind;
  content: string;
  structured: MemoryStructuredFields | null;
  source: MemorySource;
  sourceRef: string;
  confidence: number;
  importance: number;
  expiresAt: string | null;
  revision: number;
  deletedAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export type MemoryVersion = {
  id: string;
  memoryId: string;
  revision: number;
  action: MemoryVersionAction;
  snapshot: MemoryEntrySnapshot;
  contentHash: string;
  idempotencyKey: string;
  changedBy: string;
  createdAt: Date;
};

export type MemoryProvenance = {
  source: MemorySource;
  sourceRef: string;
  changedBy: string;
};
