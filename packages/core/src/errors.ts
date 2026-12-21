export class DRevealError extends Error {
  readonly status: number;
  readonly code: string | undefined;

  constructor(message: string, options: { status: number; code?: string }) {
    super(message);
    this.name = "DRevealError";
    this.status = options.status;
    this.code = options.code;
  }
}
