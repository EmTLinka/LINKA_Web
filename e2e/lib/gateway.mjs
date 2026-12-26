// A local stand-in for the Supabase gateway, for tests only. It is never part
// of the app: the app is built unmodified and simply pointed at this URL.
//
//   /rest/v1/*    → the real PostgREST on the local test database, so RLS,
//                   column grants and constraints are the real ones
//   /auth/v1/*    → just enough Auth for the app: a fixed 6-digit code for the
//                   temporary test users, /user, /settings, /logout
//   /storage/v1/* → in-memory buckets: memory-photos and suggestion-photos
//                   are private and enforce "the first folder is your user
//                   id", like their policies; community-media is public-read
//                   and has no client writes (staff tooling = the test itself)
//                   except an admin's approved copies under suggestions/;
//                   an admin also reads suggestion photos (as the policies)
import { createHmac } from 'node:crypto'
import { readFileSync } from 'node:fs'
import http from 'node:http'

import { JWT_SECRET, OTP_CODE, PHOTO, PORTS, USERS } from './config.mjs'
import { sql } from './db.mjs'

/** profiles.role = 'admin', read from the test database as is_admin() does. */
/** As the storage policy: the proposer of a suggestion that is public now. */
const ownsPublicSuggestion = (sub, suggestionId) =>
  /^[0-9a-f-]{36}$/.test(sub ?? '') && /^[0-9a-f-]{36}$/.test(suggestionId ?? '') &&
  sql(`select exists (select 1 from place_suggestions where id = '${suggestionId}' and user_id = '${sub}' and is_public_suggestion_status(status))`) === 't'
const isAdmin = (sub) => /^[0-9a-f-]{36}$/.test(sub ?? '') && sql(`select exists (select 1 from profiles where id = '${sub}' and role = 'admin')`) === 't'

const b64 = (value) => Buffer.from(typeof value === 'string' ? value : JSON.stringify(value)).toString('base64url')

export function jwt(payload) {
  const head = b64({ alg: 'HS256', typ: 'JWT' })
  const body = b64({ exp: Math.floor(Date.now() / 1000) + 86400, ...payload })
  return `${head}.${body}.${createHmac('sha256', JWT_SECRET).update(`${head}.${body}`).digest('base64url')}`
}

function verify(token) {
  const [head, body, signature] = (token ?? '').split('.')
  if (!signature || createHmac('sha256', JWT_SECRET).update(`${head}.${body}`).digest('base64url') !== signature) return null
  return JSON.parse(Buffer.from(body, 'base64url').toString())
}

const byEmail = Object.fromEntries(Object.values(USERS).map((u) => [u.email, u]))

export function userOf(email) {
  return {
    id: byEmail[email].id, aud: 'authenticated', role: 'authenticated', email,
    app_metadata: { provider: 'email', providers: ['email'] },
    user_metadata: {},
    created_at: '2026-09-01T00:00:00Z',
  }
}

/** A session exactly as supabase-js stores it. */
export function sessionOf(email) {
  const user = userOf(email)
  return {
    access_token: jwt({ sub: user.id, role: 'authenticated', aud: 'authenticated', email }),
    token_type: 'bearer', expires_in: 86400, expires_at: Math.floor(Date.now() / 1000) + 86400,
    refresh_token: `refresh-${email}`, user,
  }
}

export const anonKey = () => jwt({ role: 'anon' })

/**
 * The uploaded file's bytes. supabase-js sends a Blob as multipart form data
 * (a `cacheControl` field and the file); Supabase Storage stores just the
 * file, so this does too.
 */
function fileBody(contentType, raw) {
  const boundary = /boundary=(?:"([^"]+)"|([^;]+))/.exec(contentType)
  if (!contentType.startsWith('multipart/form-data') || !boundary) return raw
  const delimiter = Buffer.from(`--${boundary[1] ?? boundary[2]}`)
  let at = raw.indexOf(delimiter)
  while (at !== -1) {
    const next = raw.indexOf(delimiter, at + delimiter.length)
    if (next === -1) break
    const part = raw.subarray(at + delimiter.length + 2, next - 2) // skip CRLF after the delimiter and before the next
    const split = part.indexOf('\r\n\r\n')
    const headers = part.subarray(0, split).toString()
    if (/filename=|content-type:\s*image\//i.test(headers)) return part.subarray(split + 4)
    at = next
  }
  return raw
}

export function startGateway() {
  const memoryFiles = new Map()
  const suggestionFiles = new Map()
  const publicFiles = new Map()
  const photo = readFileSync(PHOTO)

  const read = (req) => new Promise((resolve) => {
    const chunks = []
    req.on('data', (chunk) => chunks.push(chunk))
    req.on('end', () => resolve(Buffer.concat(chunks)))
  })
  const send = (res, status, data, type = 'application/json') => {
    res.writeHead(status, { 'content-type': type })
    res.end(type === 'application/json' ? JSON.stringify(data) : data)
  }
  const claimsOf = (req) => verify((req.headers.authorization ?? '').replace(/^Bearer /, ''))

  const server = http.createServer(async (req, res) => {
    res.setHeader('access-control-allow-origin', req.headers.origin ?? '*')
    res.setHeader('access-control-allow-credentials', 'true')
    res.setHeader('access-control-allow-headers', req.headers['access-control-request-headers'] ?? '*')
    res.setHeader('access-control-allow-methods', 'GET,POST,PATCH,PUT,DELETE,OPTIONS,HEAD')
    res.setHeader('access-control-expose-headers', 'content-range,content-profile,preference-applied')
    if (req.method === 'OPTIONS') return res.writeHead(204).end()
    const url = new URL(req.url, 'http://gateway')
    const raw = await read(req)

    if (url.pathname.startsWith('/rest/v1/')) {
      const headers = {}
      for (const name of ['authorization', 'prefer', 'content-type', 'accept', 'range', 'accept-profile', 'content-profile']) {
        if (req.headers[name]) headers[name] = req.headers[name]
      }
      if (!headers.authorization) headers.authorization = `Bearer ${anonKey()}`
      const upstream = await fetch(`http://127.0.0.1:${PORTS.postgrest}${url.pathname.slice('/rest/v1'.length)}${url.search}`, {
        method: req.method, headers, body: ['GET', 'HEAD'].includes(req.method) ? undefined : raw,
      })
      const pass = {}
      for (const name of ['content-type', 'content-range', 'preference-applied']) {
        const value = upstream.headers.get(name)
        if (value) pass[name] = value
      }
      res.writeHead(upstream.status, pass)
      return res.end(Buffer.from(await upstream.arrayBuffer()))
    }

    if (url.pathname === '/auth/v1/settings') return send(res, 200, { external: { email: true, phone: false } })
    if (url.pathname === '/auth/v1/otp' && req.method === 'POST') {
      const input = JSON.parse(raw.toString() || '{}')
      if (input.create_user === false && !byEmail[input.email]) {
        return send(res, 400, { code: 'user_not_found', error_code: 'user_not_found', msg: 'User not found' })
      }
      return send(res, 200, {})
    }
    if (url.pathname === '/auth/v1/verify' && req.method === 'POST') {
      const input = JSON.parse(raw.toString() || '{}')
      if (byEmail[input.email] && input.token === OTP_CODE) return send(res, 200, sessionOf(input.email))
      return send(res, 403, { code: 'otp_expired', error_code: 'otp_expired', msg: 'Token has expired or is invalid' })
    }
    if (url.pathname === '/auth/v1/token') {
      const input = JSON.parse(raw.toString() || '{}')
      const grant = url.searchParams.get('grant_type')
      if (grant === 'refresh_token') {
        const email = String(input.refresh_token ?? '').replace(/^refresh-/, '')
        if (byEmail[email]) return send(res, 200, sessionOf(email))
      }
      return send(res, 400, { error: 'invalid_grant', error_description: 'Invalid login credentials', code: 'invalid_credentials' })
    }
    if (url.pathname === '/auth/v1/user') {
      const claims = claimsOf(req)
      const user = claims && Object.values(USERS).find((u) => u.id === claims.sub)
      return user ? send(res, 200, userOf(user.email)) : send(res, 401, { message: 'invalid JWT' })
    }
    if (url.pathname === '/auth/v1/logout') return res.writeHead(204).end()

    // Public copies LINKA approved: anyone may read, nobody may write through the API.
    const media = url.pathname.match(/^\/storage\/v1\/object\/public\/community-media\/(.+)$/)
    if (media) {
      if (req.method !== 'GET') return send(res, 403, { message: 'community-media is read-only' })
      const bytes = publicFiles.get(decodeURIComponent(media[1]))
      return bytes ? send(res, 200, bytes, 'image/jpeg') : send(res, 404, { message: 'not found' })
    }
    const approved = url.pathname.match(/^\/storage\/v1\/object\/community-media\/(suggestions\/.+)$/)
    const approvedKey = approved ? decodeURIComponent(approved[1]) : ''
    if (approved && req.method === 'POST' && (isAdmin(claimsOf(req)?.sub) || ownsPublicSuggestion(claimsOf(req)?.sub, approvedKey.split('/')[1]))) {
      const key = approvedKey
      if (publicFiles.has(key)) return send(res, 409, { statusCode: '409', error: 'Duplicate', message: 'The resource already exists' })
      publicFiles.set(key, fileBody(req.headers['content-type'] ?? '', raw))
      // Real Storage keeps a row per object; publish_own_suggestion_photo() looks for it.
      sql(`insert into storage.objects (bucket_id, name) values ('community-media', '${key.replace(/'/g, "''")}')`)
      return send(res, 200, { Key: `community-media/${key}`, Id: key })
    }
    if (/^\/storage\/v1\/object\/community-media\/?$/.test(url.pathname) && req.method === 'DELETE' && isAdmin(claimsOf(req)?.sub)) {
      const { prefixes } = JSON.parse(raw.toString())
      return send(res, 200, prefixes.filter((p) => p.startsWith('suggestions/') && publicFiles.delete(p)).map((name) => ({ name })))
    }
    if (/^\/storage\/v1\/object\/(sign\/)?community-media\//.test(url.pathname)) {
      return send(res, 403, { statusCode: '403', error: 'Unauthorized', message: 'new row violates row-level security policy' })
    }

    // Listing a folder (deleting a memory removes everything under m/<memory id>/).
    const listing = url.pathname.match(/^\/storage\/v1\/object\/list\/(memory-photos|suggestion-photos)$/)
    if (listing && req.method === 'POST') {
      const claims = claimsOf(req)
      if (!claims?.sub) return send(res, 401, { message: 'unauthorized' })
      const files = listing[1] === 'memory-photos' ? memoryFiles : suggestionFiles
      const { prefix = '', limit = 100, offset = 0 } = JSON.parse(raw.toString() || '{}')
      const folder = prefix.replace(/\/$/, '')
      const [root, second] = folder.split('/')
      const mine = root === claims.sub ||
        (listing[1] === 'memory-photos' && root === 'm' && /^[0-9a-f-]{36}$/.test(second ?? '') &&
          sql(`select exists (select 1 from memories where id = '${second}' and user_id = '${claims.sub}')`) === 't')
      if (!mine) return send(res, 200, [])
      const names = [...files.keys()].filter((key) => key.startsWith(`${folder}/`)).map((key) => key.slice(folder.length + 1)).filter((name) => !name.includes('/'))
      return send(res, 200, names.slice(offset, offset + limit).map((name) => ({ name, id: `${folder}/${name}`, metadata: {} })))
    }

    const storage = url.pathname.match(/^\/storage\/v1\/object\/(sign\/)?(memory-photos|suggestion-photos)\/?(.*)$/)
    if (storage) {
      const [, signed, bucket, rest] = storage
      const files = bucket === 'memory-photos' ? memoryFiles : suggestionFiles
      const path = decodeURIComponent(rest)
      if (signed && req.method === 'GET') {
        // Objects the seed refers to (legacy photos) are served as the fixture photo.
        const bytes = files.get(path) ?? (path.endsWith('/legacy.jpg') ? photo : null)
        return bytes ? send(res, 200, bytes, 'image/jpeg') : send(res, 404, { message: 'not found' })
      }
      const claims = claimsOf(req) ?? {}
      // A guest may only ask for signed links (to photos anyone may see).
      if (!claims.sub && !(signed && req.method === 'POST')) return send(res, 401, { message: 'unauthorized' })
      const admin = Boolean(claims.sub) && bucket === 'suggestion-photos' && isAdmin(claims.sub)
      // As memory_photo_folder_owned(): m/<memory id>/… belongs to that memory's author.
      const memoryOwned = (p) => {
        const [root, memoryId] = p.split('/')
        return Boolean(claims.sub) && bucket === 'memory-photos' && root === 'm' && /^[0-9a-f-]{36}$/.test(memoryId ?? '') &&
          sql(`select exists (select 1 from memories where id = '${memoryId}' and user_id = '${claims.sub}')`) === 't'
      }
      // As "Public memory photos are readable": a photo of a public memory.
      const shared = (p) => bucket === 'memory-photos' && sql(`select memory_photo_is_shared('${p.replace(/'/g, "''")}')`) === 't'
      const own = (p) => (Boolean(claims.sub) && p.split('/')[0] === claims.sub) || memoryOwned(p)
      const readable = (p) => own(p) || admin || shared(p)
      if (!signed && req.method === 'GET' && path) {
        if (!readable(path)) return send(res, 400, { statusCode: '404', error: 'not_found', message: 'Object not found' })
        const bytes = files.get(path)
        return bytes ? send(res, 200, bytes, 'image/jpeg') : send(res, 400, { statusCode: '404', error: 'not_found', message: 'Object not found' })
      }
      if (signed && req.method === 'POST') {
        const { paths } = JSON.parse(raw.toString())
        // As Supabase Storage: an object that does not exist is not signed.
        const exists = (p) => files.has(p) || p.endsWith('/legacy.jpg')
        return send(res, 200, paths.map((p) => (readable(p) && exists(p)
          ? { path: p, signedURL: `/object/sign/${bucket}/${p}?token=e2e`, error: null }
          : { path: p, signedURL: null, error: 'Either the object does not exist or you do not have access to it' })))
      }
      if (req.method === 'POST' && path) {
        if (!own(path)) return send(res, 403, { statusCode: '403', error: 'Unauthorized', message: 'new row violates row-level security policy' })
        if (files.has(path)) return send(res, 409, { statusCode: '409', error: 'Duplicate', message: 'The resource already exists' })
        files.set(path, fileBody(req.headers['content-type'] ?? '', raw))
        return send(res, 200, { Key: `${bucket}/${path}`, Id: path })
      }
      if (req.method === 'DELETE') {
        const { prefixes } = JSON.parse(raw.toString())
        return send(res, 200, prefixes.filter((p) => own(p) && files.delete(p)).map((name) => ({ name })))
      }
    }
    // The translate Edge Function, stood in for: the same public-text rules,
    // and "[target] text" in place of DeepL.
    if (url.pathname === '/functions/v1/translate' && req.method === 'POST') {
      const { kind, id, field, target } = JSON.parse(raw.toString() || '{}')
      if (!/^[0-9a-f-]{36}$/.test(id ?? '') || !['ja', 'en', 'zh-Hans'].includes(target)) return send(res, 400, { error: 'bad_request' })
      const text =
        kind === 'suggestion' && field === 'reason'
          ? sql(`select public_reason from place_suggestions where id = '${id}' and is_public_suggestion_status(status)`)
          : kind === 'memory' && (field === 'note' || field === 'idea')
            ? sql(`select ${field} from memories where id = '${id}' and visibility = 'public' and shows_words`)
            : ''
      return text ? send(res, 200, { text: `[${target}] ${text}` }) : send(res, 404, { error: 'not_public' })
    }
    send(res, 404, { message: `no e2e route for ${req.method} ${url.pathname}` })
  })

  return new Promise((resolve) => server.listen(PORTS.gateway, '127.0.0.1', () => resolve({
    close: () => new Promise((done) => {
      server.closeAllConnections()
      server.close(done)
    }),
    storedPaths: () => [...memoryFiles.keys()],
    storedBytes: (path) => memoryFiles.get(path) ?? suggestionFiles.get(path) ?? null,
    suggestionPaths: () => [...suggestionFiles.keys()],
    /** A photo already in a user's private bucket (for seeded data), as the given bytes or the fixture. */
    seedFile: (bucket, path, bytes = photo) => (bucket === 'memory-photos' ? memoryFiles : suggestionFiles).set(path, bytes),
    /** Staff tooling's copy of an approved photo into the public bucket (tests stand in for it). */
    publish: (from, to) => publicFiles.set(to, suggestionFiles.get(from) ?? photo),
  })))
}
