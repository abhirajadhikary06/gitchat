import { HttpException, Logger } from '@nestjs/common';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GlobalExceptionFilter } from './http-exception.filter';

function createHost() {
  const response = {
    status: vi.fn().mockReturnThis(),
    json: vi.fn(),
  };
  const host = {
    switchToHttp: () => ({
      getResponse: () => response,
    }),
  } as any;
  return { response, host };
}

describe('GlobalExceptionFilter', () => {
  beforeEach(() => {
    vi.spyOn(Logger.prototype, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('does not expose raw error messages to clients', () => {
    const { response, host } = createHost();

    new GlobalExceptionFilter().catch(new Error('database password=secret'), host);

    expect(response.status).toHaveBeenCalledWith(500);
    const body = response.json.mock.calls[0]?.[0];
    expect(body).toMatchObject({
      statusCode: 500,
      message: 'Internal server error',
      error: 'Internal Server Error',
    });
    expect(JSON.stringify(body)).not.toContain('secret');
  });

  it('sanitizes HTTP 500 exception responses but preserves their status', () => {
    const { response, host } = createHost();
    const exception = new HttpException(
      { message: 'internal SQL details', error: 'DatabaseError' },
      500,
    );

    new GlobalExceptionFilter().catch(exception, host);

    expect(response.status).toHaveBeenCalledWith(500);
    const body = response.json.mock.calls[0]?.[0];
    expect(body.message).toBe('Internal server error');
    expect(body.error).toBe('Internal Server Error');
    expect(JSON.stringify(body)).not.toContain('internal SQL details');
  });

  it('preserves safe client error responses', () => {
    const { response, host } = createHost();
    const exception = new HttpException({ message: 'Invalid message', error: 'Bad Request' }, 400);

    new GlobalExceptionFilter().catch(exception, host);

    expect(response.status).toHaveBeenCalledWith(400);
    expect(response.json).toHaveBeenCalledWith(
      expect.objectContaining({ message: 'Invalid message', error: 'Bad Request' }),
    );
  });
});
