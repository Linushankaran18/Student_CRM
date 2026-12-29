/** A problem we can explain to staff in plain words. Other errors stay in the server log. */
export class AppError extends Error {
  constructor(message: string, readonly conflict = false) {
    super(message);
    this.name = "AppError";
  }
}
