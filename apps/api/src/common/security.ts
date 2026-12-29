import type { NextFunction, Request, Response } from 'express';
import { env } from '../config/env.js';

const SAFE = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * Stops other websites from sending requests with a signed-in person's cookie.
 * Browsers always send Origin on such requests. Tools without cookies are not affected.
 */
export function originCheck(req: Request, res: Response, next: NextFunction) {
  const origin = req.headers.origin;
  if (SAFE.has(req.method) || req.path.startsWith('/api/v1/webhooks/') || !req.headers.cookie || origin === env.webUrl) return next();
  if (!origin && !req.headers['sec-fetch-site']) return next();
  res.status(403).json({ error: { code: 'bad_origin', message: 'This request came from an unknown website.' } });
}

const QUIET = env.logLevel === 'silent';
/** One line per request: method, path without query, status and time. Never logs bodies or cookies. */
export function requestLog(req: Request, res: Response, next: NextFunction) {
  if (QUIET) return next();
  const start = performance.now();
  res.on('finish', () => {
    const line = `${req.method} ${req.originalUrl.split('?')[0]} ${res.statusCode} ${Math.round(performance.now() - start)}ms`;
    if (res.statusCode >= 500) console.error(line);
    else if (env.logLevel === 'debug' || req.method !== 'GET') console.log(line);
  });
  next();
}
