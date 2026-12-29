import { mkdirSync } from 'node:fs'
import { resolve } from 'node:path'
import fastifyStatic from '@fastify/static'
import { createApi } from './api.ts'
import { openStore } from './store.ts'

const today = process.env.APP_TODAY ?? '2027-01-11'
if (
  !/^\d{4}-\d{2}-\d{2}$/.test(today) ||
  !Number.isFinite(Date.parse(today)) ||
  new Date(today).toISOString().slice(0, 10) !== today
) {
  throw new Error('APP_TODAY must be a valid YYYY-MM-DD date.')
}

mkdirSync('data', { recursive: true })
const store = openStore(process.env.DB_PATH ?? 'data/papertrail.sqlite')
const trackingOnly = process.env.TRACKING_ONLY === '1'
const app = createApi(store, today, trackingOnly)
await app.register(fastifyStatic, { root: resolve('dist'), index: false })
app.get('/', (_, reply) => (trackingOnly ? reply.redirect('/track') : reply.sendFile('index.html')))
app.get('/track', (_, reply) => reply.sendFile('index.html'))

const address = await app.listen({ host: '127.0.0.1', port: Number(process.env.PORT ?? 3000) })
console.log('PaperTrail is running at ' + address)
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.once(signal, () => {
    void app.close()
  })
}
