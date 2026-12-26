import {
  ExceptionFilter,
  Catch,
  ArgumentsHost,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Response } from 'express';

@Catch()
export class GlobalExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(GlobalExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let message: string | string[] = 'Internal server error';
    let error = 'Internal Server Error';

    if (exception instanceof HttpException) {
      status = exception.getStatus();
      if (status >= HttpStatus.INTERNAL_SERVER_ERROR) {
        // Keep internal details in logs, never in the client response.
        this.logger.error(exception.message, exception.stack);
      } else {
        const body = exception.getResponse();
        if (typeof body === 'string') {
          message = body;
        } else if (typeof body === 'object' && body !== null) {
          const obj = body as Record<string, unknown>;
          message = (obj.message as string | string[]) || message;
          error = (obj.error as string) || error;
        }
      }
    } else if (exception instanceof Error) {
      this.logger.error(exception.message, exception.stack);
    }

    response.status(status).json({
      statusCode: status,
      message,
      error,
      timestamp: new Date().toISOString(),
    });
  }
}
