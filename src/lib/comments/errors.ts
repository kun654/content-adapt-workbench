export type CommentsErrorCode = "validation_error" | "not_found" | "conflict";

export class CommentsError extends Error {
  readonly code: CommentsErrorCode;

  constructor(code: CommentsErrorCode, message: string) {
    super(message);
    this.name = "CommentsError";
    this.code = code;
  }
}
