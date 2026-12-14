import type { FastifyError, FastifyInstance, FastifyReply, FastifyRequest } from 'fastify'
import type { ApiError, ErrorCode } from '@routepilot/shared'
import { ZodError } from 'zod'
import { AppError } from '../errors/app-error.js'

function send(
  reply: FastifyReply,
  request: FastifyRequest,
  status: number,
  code: ErrorCode,
  message: string,
  details?: unknown,
) {
  const body: ApiError = {
    error: {
      code,
      message,
      requestId: request.id,
      ...(details === undefined ? {} : { details }),
    },
  }
  return reply.status(status).send(body)
}

/**
 * Central error handling: every error leaves the API in the same envelope.
 * Registered directly on the root instance (not as an encapsulated plugin)
 * so it applies to every route.
 */
export function registerErrorHandling(app: FastifyInstance): void {
  app.setErrorHandler((error: FastifyError | Error, request, reply) => {
    if (error instanceof AppError) {
      if (error.statusCode >= 500) request.log.error({ err: error }, error.message)
      return send(reply, request, error.statusCode, error.code, error.message, error.details)
    }

    if (error instanceof ZodError) {
      return send(
        reply,
        request,
        400,
        'VALIDATION_ERROR',
        'Request validation failed',
        // Field path and message only: enough for the client, no echo of the input.
        error.issues.map((issue) => ({ path: issue.path.join('.'), message: issue.message })),
      )
    }

    // Errors raised by Fastify itself (malformed JSON, payload too large, ...)
    // carry a 4xx statusCode and are safe to describe to the client.
    const statusCode = 'statusCode' in error ? error.statusCode : undefined
    if (typeof statusCode === 'number' && statusCode >= 400 && statusCode < 500) {
      const code: ErrorCode = statusCode === 429 ? 'RATE_LIMITED' : 'BAD_REQUEST'
      return send(reply, request, statusCode, code, error.message)
    }

    // Unknown error: full detail goes to the log, nothing internal goes to the client.
    request.log.error({ err: error }, 'Unhandled error')
    return send(reply, request, 500, 'INTERNAL_ERROR', 'Something went wrong')
  })

  app.setNotFoundHandler((request, reply) =>
    send(reply, request, 404, 'NOT_FOUND', `Route ${request.method} ${request.url} not found`),
  )
}
