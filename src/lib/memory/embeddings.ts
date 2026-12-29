import { createHash } from "node:crypto";

export interface EmbeddingProvider {
  readonly name: string;
  readonly dimensions: number;
  embed(text: string): number[];
}

export const DEFAULT_EMBEDDING_ENABLED = false;

/**
 * 确定性假实现：按字符与二元组哈希投放到固定维度并做 L2 归一化。
 * 只用于接口验证与测试，不调用外部服务。
 */
export function createDeterministicEmbeddingProvider(
  dimensions = 32,
): EmbeddingProvider {
  if (!Number.isInteger(dimensions) || dimensions <= 0) {
    throw new Error("embedding 维度必须为正整数。");
  }
  return {
    name: `deterministic-${dimensions}`,
    dimensions,
    embed(text: string): number[] {
      const vector = new Array<number>(dimensions).fill(0);
      const normalized = text.normalize("NFKC").trim().toLowerCase();
      if (!normalized) return vector;
      const tokens: string[] = [];
      for (const char of normalized) {
        if (/\s/.test(char)) continue;
        tokens.push(char);
      }
      for (let index = 0; index < normalized.length - 1; index += 1) {
        const pair = normalized.slice(index, index + 2);
        if (!/\s/.test(pair)) tokens.push(pair);
      }
      for (const token of tokens) {
        const digest = createHash("sha256").update(token).digest();
        const slot = digest.readUInt32BE(0) % dimensions;
        const sign = digest[4] % 2 === 0 ? 1 : -1;
        vector[slot] += sign;
      }
      const norm = Math.sqrt(vector.reduce((sum, value) => sum + value * value, 0));
      return norm === 0 ? vector : vector.map((value) => value / norm);
    },
  };
}

export function cosineSimilarity(a: number[], b: number[]): number {
  if (a.length === 0 || b.length === 0 || a.length !== b.length) {
    return 0;
  }
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let index = 0; index < a.length; index += 1) {
    dot += a[index] * b[index];
    normA += a[index] * a[index];
    normB += b[index] * b[index];
  }
  if (normA === 0 || normB === 0) {
    return 0;
  }
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}
