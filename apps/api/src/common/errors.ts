import { type ArgumentsHost, BadRequestException, Catch, ConflictException, type ExceptionFilter, ForbiddenException, HttpException, HttpStatus, Logger, NotFoundException, PayloadTooLargeException, type ValidationError } from '@nestjs/common';
import type { Request, Response } from 'express';

/** Every error leaves the API as { error: { code, message, fields? } }. */
const body = (code: string, message: string, extra: object = {}) => ({ error: { code, message, ...extra } });

export const forbidden = (message = 'Your role cannot do that.') => new ForbiddenException(body('forbidden', message));
export const notFound = (what: string) => new NotFoundException(body('not_found', `${what} was not found.`));
export const invalid = (message: string, field?: string) => new BadRequestException(body('invalid', message, field ? { fields: { [field]: message } } : {}));
export const conflict = (code: string, message: string) => new ConflictException(body(code, message));
export const tooLarge = (message: string) => new PayloadTooLargeException(body('too_large', message));

export const validationError = (errors: ValidationError[]) => {
  const fields: Record<string, string> = {};
  const visit = (list: ValidationError[], path: string) => list.forEach((e) => {
    const name = path + e.property;
    if (e.constraints) fields[name] = Object.values(e.constraints).at(-1)!;
    if (e.children?.length) visit(e.children, `${name}.`);
  });
  visit(errors, '');
  return new BadRequestException(body('invalid', Object.values(fields)[0] ?? 'Some values are not valid.', { fields }));
};

@Catch()
export class ErrorFilter implements ExceptionFilter {
  private readonly log = new Logger('Errors');

  catch(error: unknown, host: ArgumentsHost) {
    const http = host.switchToHttp();
    const res = http.getResponse<Response>();
    if (res.headersSent) return;
    if (error instanceof HttpException) {
      const payload = error.getResponse();
      const status = error.getStatus();
      if (typeof payload === 'object' && 'error' in payload && typeof payload.error === 'object') return void res.status(status).json(payload);
      const message = status === 429 ? 'Too many requests. Wait a moment and try again.' : error.message;
      return void res.status(status).json(body(status === 404 ? 'not_found' : status === 401 ? 'signed_out' : status === 429 ? 'too_many_requests' : 'error', message));
    }
    // Body parser errors carry a status of their own (bad JSON, body too large).
    const status = (error as { status?: number })?.status;
    if (status && status >= 400 && status < 500) return void res.status(status).json(body('invalid', 'The request could not be read.'));
    const req = http.getRequest<Request>();
    this.log.error(`${req.method} ${req.path} failed`, error instanceof Error ? error.stack : String(error));
    res.status(HttpStatus.INTERNAL_SERVER_ERROR).json(body('server_error', 'Something went wrong on the server. Try again.'));
  }
}
