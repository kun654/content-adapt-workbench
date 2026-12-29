import http from "node:http";

export type MockOpenAIRequest = {
  method: string;
  url: string;
  headers: http.IncomingHttpHeaders;
  body: unknown;
};

export type MockOpenAIHandler = (
  request: MockOpenAIRequest,
  response: http.ServerResponse,
) => void;

export async function startMockOpenAI(handler: MockOpenAIHandler): Promise<{
  baseUrl: string;
  requests: MockOpenAIRequest[];
  close: () => Promise<void>;
}> {
  const requests: MockOpenAIRequest[] = [];
  const server = http.createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on("data", (chunk: Buffer) => chunks.push(chunk));
    req.on("end", () => {
      const rawBody = Buffer.concat(chunks).toString("utf8");
      let body: unknown = rawBody;
      try {
        body = JSON.parse(rawBody);
      } catch {
        // 保留原始文本，便于断言请求体。
      }
      const request: MockOpenAIRequest = {
        method: req.method ?? "",
        url: req.url ?? "",
        headers: req.headers,
        body,
      };
      requests.push(request);
      handler(request, res);
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  const port = typeof address === "object" && address ? address.port : 0;
  return {
    baseUrl: `http://127.0.0.1:${port}/v1`,
    requests,
    close: () =>
      new Promise<void>((resolve) => {
        server.close(() => resolve());
        server.closeAllConnections?.();
      }),
  };
}

export function writeOpenAISse(
  response: http.ServerResponse,
  content: string,
  options: {
    model?: string;
    promptTokens?: number;
    completionTokens?: number;
  } = {},
): void {
  const model = options.model ?? "test-model";
  const created = 1;
  const id = "chatcmpl-mock";
  const chunks = [
    {
      id,
      object: "chat.completion.chunk",
      created,
      model,
      choices: [{ index: 0, delta: { role: "assistant", content }, finish_reason: null }],
    },
    {
      id,
      object: "chat.completion.chunk",
      created,
      model,
      choices: [{ index: 0, delta: {}, finish_reason: "stop" }],
    },
    {
      id,
      object: "chat.completion.chunk",
      created,
      model,
      choices: [],
      usage: {
        prompt_tokens: options.promptTokens ?? 5,
        completion_tokens: options.completionTokens ?? 2,
        total_tokens: (options.promptTokens ?? 5) + (options.completionTokens ?? 2),
      },
    },
  ];
  response.writeHead(200, {
    "content-type": "text/event-stream",
    "cache-control": "no-cache",
    connection: "keep-alive",
  });
  for (const chunk of chunks) {
    response.write(`data: ${JSON.stringify(chunk)}\n\n`);
  }
  response.write("data: [DONE]\n\n");
  response.end();
}
