import { Prisma } from '@prisma/client';
import type { ErrorRequestHandler } from 'express';
import { ZodError } from 'zod';
import { env } from '../config/env';
import { sendFailure } from '../utils/apiResponse';
import { AppError } from '../utils/errors';
import { errorFields, logger } from '../utils/logger';

export const errorHandler: ErrorRequestHandler = (error: unknown, _request, response, _next) => {
  if (error instanceof ZodError) {
    sendFailure(response, 'Validation failed', 400, error.issues.map((issue) => ({ path: issue.path.join('.'), message: issue.message })));
    return;
  }
  if (error instanceof SyntaxError && 'status' in error && (error as { status?: number }).status === 400) {
    sendFailure(response, 'Malformed JSON request body', 400);
    return;
  }
  if (error instanceof AppError) { sendFailure(response, error.message, error.statusCode, error.details); return; }
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === 'P2025') { sendFailure(response, 'Requested resource was not found', 404); return; }
    if (error.code === 'P2002') { sendFailure(response, 'A conflicting resource already exists', 409); return; }
    logger.error('Database request failed', { code: error.code });
    sendFailure(response, 'Database operation failed', 500);
    return;
  }
  logger.error('Unhandled request error', { ...errorFields(error), ...(env.NODE_ENV !== 'production' && error instanceof Error ? { stack: error.stack } : {}) });
  sendFailure(response, 'Internal server error', 500);
};
