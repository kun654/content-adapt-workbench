import type { Database } from "@/lib/db";

export type AgentDb = Database;
export type AgentTx = Parameters<Parameters<Database["transaction"]>[0]>[0];
