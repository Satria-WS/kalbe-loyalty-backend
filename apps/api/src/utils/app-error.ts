// An error that already knows which HTTP status code should be sent to the client.
// Throw this anywhere inside a request handler; error-handler.ts turns it into a JSON response.
export class AppError extends Error {
  statusCode: number;

  constructor(statusCode: number, message: string) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
  }
}
