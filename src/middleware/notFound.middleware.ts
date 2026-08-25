import type { Request, Response } from 'express';
import { sendFailure } from '../utils/apiResponse';

export function notFound(request: Request, response: Response): void {
  sendFailure(response, `Route ${request.method} ${request.path} not found`, 404);
}
