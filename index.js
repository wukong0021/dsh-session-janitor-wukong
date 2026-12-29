/**
 * Host half of Session Janitor.
 *
 * Exposes DSH's built-in permanent Session deletion over Remote so the client
 * half can run it from a session's context menu. The deletion semantics stay
 * entirely in the installed workspace registry.
 *
 * This module deliberately imports nothing from the DSH installation: a
 * workspace-installed bundle may live outside the installation's module
 * resolution roots. The tiny Remote marker and service binding below are the
 * plain-JavaScript equivalents of `@Remote({ resources })` on a
 * `TypertRemoteService`; the Host Gateway's SRC mode reads them directly.
 */
import { rm } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'

const REMOTE_METHOD_DESCRIPTOR = '@deepseek-ai/dsh-typert-protocol/remote-methods'
const CORDIS_EFFECT_META = Symbol.for('cordis.effect')
const SERVICE_KEY = 'sessionJanitor'
const NAMESPACE = 'sessionJanitor'

/** Map a deletion failure from the workspace registry to a stable client code. */
function failureCode(error) {
  switch (error !== null && typeof error === 'object' ? error.name : '') {
    case 'WorkspaceUnknownSessionError':
      return 'not-found'
    case 'WorkspaceSessionDeleteOriginError':
      return 'subagent-origin'
    case 'WorkspaceSessionDeleteUnsupportedError':
      return 'unsupported'
    case 'WorkspaceSessionReleaseTimeoutError':
      return 'release-timeout'
    case 'SessionAlreadyOwnedError':
      return 'busy'
    case 'WorkspaceSessionDeleteFailedError':
      return 'partial-failure'
    default:
      return 'internal'
  }
}

/**
 * Find the Cordis lifecycle effects that own a live agent for one Session.
 *
 * The Web session controller keeps its Agents alive until the owning fiber
 * unloads, so its persistence write handle keeps the delete reservation from
 * succeeding. Each Agent's lifecycle is a named Cordis effect
 * (`agentLoop.lifecycle(<id>)`) on its owner fiber; disposing that effect is
 * the same teardown an AgentHandle.dispose() performs.
 */
function findLifecycleEffects(ctx, sessionId) {
  const label = `agentLoop.lifecycle(${sessionId})`
  const found = []
  const registry = ctx.registry
  if (registry === undefined || typeof registry.values !== 'function') return found
  for (const runtime of registry.values()) {
    const fibers = runtime !== null && typeof runtime === 'object' ? runtime.fibers : undefined
    if (fibers === undefined || fibers === null || typeof fibers[Symbol.iterator] !== 'function') continue
    for (const fiber of fibers) {
      const disposables = fiber !== null && typeof fiber === 'object' ? fiber._disposables : undefined
      if (disposables === undefined || disposables === null || typeof disposables[Symbol.iterator] !== 'function') continue
      for (const dispose of disposables) {
        const meta = typeof dispose === 'function' ? dispose[CORDIS_EFFECT_META] : undefined
        if (meta !== undefined && meta !== null && meta.label === label) found.push(dispose)
      }
    }
  }
  return found
}

/**
 * Dispose the live Agent(s) of one Session, closing their write handles.
 * @returns the number of lifecycle effects disposed.
 */
async function releaseLiveAgents(ctx, sessionId) {
  const effects = findLifecycleEffects(ctx, sessionId)
  for (const dispose of effects) {
    try {
      const result = dispose()
      if (result !== null && typeof result === 'object' && typeof result.then === 'function') await result
    } catch (error) {
      ctx.logger?.warn?.(`session-janitor: releasing live agent for "${sessionId}" failed: ${String(error)}`)
    }
  }
  return effects.length
}

/**
 * Remove the derived projection-cache file of each deleted Session. The
 * built-in deletion removes stored history and registry state; this cache is
 * plugin-derived state that would otherwise keep the title and transcript
 * copy on disk. Missing files are fine; failures are logged, not fatal.
 */
async function clearProjectionCaches(ctx, sessionIds) {
  const home = typeof process.env.DSH_HOME === 'string' && process.env.DSH_HOME !== ''
    ? process.env.DSH_HOME
    : join(homedir(), '.dsh')
  for (const id of sessionIds) {
    if (typeof id !== 'string' || !/^[A-Za-z0-9._-]+$/.test(id)) continue
    try {
      await rm(join(home, 'storages', 'session_projcache', 'sessions', `${id}.json`), { force: true })
    } catch (error) {
      ctx.logger?.warn?.(`session-janitor: removing projection cache for "${id}" failed: ${String(error)}`)
    }
  }
}

class SessionJanitor {
  constructor(ctx) {
    this.ctx = ctx
  }

  /**
   * Permanently delete one Session and its attached subagent / side descendants.
   * @param sessionId - the Session the user chose in the interface.
   * @returns a plain JSON result the client can localize.
   */
  async deleteSession(sessionId) {
    if (typeof sessionId !== 'string' || sessionId.trim() === '') {
      return { ok: false, code: 'invalid', detail: 'sessionId must be a non-empty string' }
    }
    const released = new Set()
    let lastError
    // Each attempt can surface another live holder in the deletion set (for
    // example an attached subagent); release that holder and retry, bounded.
    for (let attempt = 0; attempt < 8; attempt += 1) {
      try {
        const deletedIds = await this.ctx.workspaceRegistry.deleteSession(sessionId)
        const ids = [...deletedIds]
        await clearProjectionCaches(this.ctx, ids)
        return { ok: true, deletedIds: ids }
      } catch (error) {
        lastError = error
        const busy = error !== null && typeof error === 'object' && error.name === 'SessionAlreadyOwnedError'
        if (!busy) break
        const holderId = typeof error.sessionId === 'string' && error.sessionId !== '' ? error.sessionId : sessionId
        if (released.has(holderId)) break
        released.add(holderId)
        const count = await releaseLiveAgents(this.ctx, holderId)
        if (count === 0) break
        // Give session/disposed listeners a turn to settle before retrying.
        await new Promise(resolve => setTimeout(resolve, 25))
      }
    }
    return {
      ok: false,
      code: failureCode(lastError),
      detail: lastError instanceof Error ? lastError.message : String(lastError),
    }
  }
}

// Equivalent of `@Remote({ resources: { session: sessionId => sessionId } })`,
// attached without native decorator syntax.
Object.defineProperty(SessionJanitor.prototype, REMOTE_METHOD_DESCRIPTOR, {
  configurable: true,
  value: Object.freeze({
    version: 1,
    methods: Object.freeze([
      Object.freeze({
        method: 'deleteSession',
        invocation: Object.freeze({ kind: 'direct' }),
        resources: Object.freeze({ session: sessionId => sessionId }),
      }),
    ]),
  }),
})

export const inject = ['workspaceRegistry']

/**
 * Register the plain service object and its Typert binding in this plugin fiber.
 * @param ctx - owning plugin context.
 */
export function apply(ctx) {
  const service = new SessionJanitor(ctx)
  service.typertRemote = Object.freeze({
    service,
    serviceKey: SERVICE_KEY,
    namespace: NAMESPACE,
  })
  ctx.provide(SERVICE_KEY, service)
}
