import type { NextFunction, Request, Response } from 'express';
import type { ZodTypeAny } from 'zod';

interface ValidationSchemas {
  body?: ZodTypeAny;
  query?: ZodTypeAny;
  params?: ZodTypeAny;
}

export function validate(schemas: ValidationSchemas) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    try {
      const body = schemas.body ? schemas.body.parse(req.body ?? {}) : req.validated?.body ?? {};
      const query = schemas.query ? schemas.query.parse(req.query ?? {}) : req.validated?.query ?? {};
      const params = schemas.params
        ? schemas.params.parse(req.params ?? {})
        : req.validated?.params ?? {};
      req.validated = { body, query, params };
      next();
    } catch (error) {
      next(error);
    }
  };
}

export function body<T>(req: Request): T {
  return (req.validated?.body ?? {}) as T;
}

export function query<T>(req: Request): T {
  return (req.validated?.query ?? {}) as T;
}

export function params<T>(req: Request): T {
  return (req.validated?.params ?? req.params) as T;
}
