#!/usr/bin/env node
// Try the app by hand against the LOCAL test stack — never a Supabase project.
//
//   npm run local          http://127.0.0.1:5199, until Ctrl-C
//
// The same throwaway database, PostgREST and gateway the e2e specs use
// (with the migrations waiting in supabase/migrations_pending), a sample
// journey for walker, and returning as staff for /admin/review.
// Everything is gone when it stops.
import { APP_URL, PASSWORD, USERS } from './lib/config.mjs'
import { sql, stopPostgres } from './lib/db.mjs'
import { prepare } from './lib/prepare.mjs'
import { seedWalkerJourney } from './lib/seed.mjs'
import { startStack } from './lib/stack.mjs'

const { server } = await prepare()
const stack = await startStack()
seedWalkerJourney()
sql(`update profiles set role = 'admin' where id = '${USERS.returning.id}'`)

console.log(`
LINKA, locally: ${APP_URL}/home

  ${USERS.walker.email}      ${PASSWORD}   a sample journey
  ${USERS.returning.email}   ${PASSWORD}   staff: ${APP_URL}/admin/review
  (or no account at all)

Local data only; nothing is sent anywhere. Ctrl-C to stop.`)

const stop = async () => {
  await stack.stop()
  await server.close()
  stopPostgres()
  process.exit(0)
}
process.on('SIGINT', stop)
process.on('SIGTERM', stop)
