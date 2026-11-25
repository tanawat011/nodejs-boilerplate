export interface FieldError {
  field: string;
  message: string;
}

/**
 * An error with an HTTP status. Its message is shown to the client, so it must
 * never carry internal details; anything that is not an ApiError becomes a
 * generic 500.
 */
export class ApiError extends Error {
  public readonly statusCode: number;
  public readonly errors: FieldError[];

  constructor(statusCode: number, message: string, errors: FieldError[] = []) {
    super(message);
    this.statusCode = statusCode;
    this.errors = errors;
    this.name = 'ApiError';
  }

  static badRequest(message: string, errors: FieldError[] = []): ApiError {
    return new ApiError(400, message, errors);
  }

  static unauthorized(message = 'Unauthorized'): ApiError {
    return new ApiError(401, message);
  }

  static forbidden(message = 'Forbidden'): ApiError {
    return new ApiError(403, message);
  }

  static notFound(message = 'Resource not found'): ApiError {
    return new ApiError(404, message);
  }

  static conflict(message: string): ApiError {
    return new ApiError(409, message);
  }

  static validation(errors: FieldError[]): ApiError {
    return new ApiError(422, 'Validation failed', errors);
  }
}
