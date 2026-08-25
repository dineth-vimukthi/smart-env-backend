import type { Response } from 'express';

export function sendSuccess<T>(response: Response, data: T, message?: string, status = 200): Response {
  return response.status(status).json({ success: true, ...(message ? { message } : {}), data });
}

export function sendFailure(response: Response, message: string, status: number, errors: unknown[] = []): Response {
  return response.status(status).json({ success: false, message, errors });
}
