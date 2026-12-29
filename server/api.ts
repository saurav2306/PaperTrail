import Fastify from 'fastify'
import { steps, type Change } from '../shared/types.ts'
import type { Store } from './store.ts'
import { dashboard, customerStatus, RequestError } from './rules.ts'

type ByRef = { Params: { reference: string } }
type Lookup = { Body: { email: string; reference: string } }

const text = (maxLength: number) => ({ type: 'string', minLength: 1, maxLength })
const changeBody = {
  type: 'object',
  additionalProperties: false,
  required: ['to', 'actor', 'version'],
  properties: {
    to: { type: 'string', enum: [...steps, 'ON_HOLD'] },
    actor: text(80),
    reason: text(500),
    version: { type: 'integer', minimum: 0 },
  },
}

export function createApi(store: Store, today: string, trackingOnly = false) {
  const app = Fastify({
    bodyLimit: 8192,
    ajv: { customOptions: { removeAdditional: false, coerceTypes: false } },
  })
  app.addHook('onClose', async () => store.close())
  app.addHook('onRequest', async (_, reply) => {
    reply.header('Cache-Control', 'no-store')
    reply.header('X-Content-Type-Options', 'nosniff')
    reply.header('Referrer-Policy', 'no-referrer')
  })
  app.setErrorHandler((error, _, reply) => {
    if (error instanceof RequestError) {
      return reply.code(error.statusCode).send({ message: error.message })
    }
    if (
      error instanceof Error &&
      'statusCode' in error &&
      typeof error.statusCode === 'number' &&
      error.statusCode >= 400 &&
      error.statusCode < 500
    ) {
      return reply.code(error.statusCode).send({ message: 'Check the fields and try again.' })
    }
    console.error(error)
    return reply.code(500).send({ message: 'Could not complete this request. Try again.' })
  })

  app.post<Lookup>(
    '/api/track',
    {
      schema: {
        body: {
          type: 'object',
          required: ['reference', 'email'],
          additionalProperties: false,
          properties: { reference: text(40), email: text(320) },
        },
      },
    },
    async (request) => {
      const { reference, email } = request.body
      const order = store.find(reference.trim().toUpperCase())
      if (!order || order.email !== email.trim().toLowerCase()) {
        throw new RequestError(404, 'We could not match those details. Check both fields and try again.')
      }
      return customerStatus(order, today)
    },
  )

  if (!trackingOnly) {
    app.get('/api/orders', async () => dashboard(store.all(), today))
    app.get<ByRef>('/api/orders/:reference/history', async (request) =>
      store.history(request.params.reference),
    )
    app.post<ByRef & { Body: Change }>(
      '/api/orders/:reference/changes',
      { schema: { body: changeBody } },
      async (request) => store.change(request.params.reference, request.body, today),
    )
  }
  return app
}
