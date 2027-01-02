export const DEFAULT_PORTS: number[];
export const MIN_NODE_MAJOR: number;

export function parseNodeMajor(version?: string): number;
export function isNodeVersionSupported(version?: string): boolean;
export function decidePort(
  healthyPorts: number[],
  listeningPorts: number[],
  ports?: number[],
): { mode: "reuse" | "start" | "none"; port: number | null };
export function isPortListening(port: number, host?: string, timeoutMs?: number): Promise<boolean>;
export function probePostloomHealth(port: number): Promise<boolean>;
export function collectNewestMtimeMs(targets: string[]): number;
export function buildInputs(root: string): string[];
export function isBuildFresh(root: string, buildIdPath?: string): boolean;
export function isDependencyInstallRequired(root: string): boolean;
export function stopLauncherService(root: string): Promise<number>;
export function launch(root: string, options?: { noOpen?: boolean }): Promise<number>;
