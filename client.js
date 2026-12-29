/**
 * Client half of Session Janitor: a "delete permanently" session context-menu
 * action, a confirmation dialog, and localized result feedback.
 */
window.__ModuleLoader__.load({
  id: 'dsh-session-janitor',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const NS = 'sessionJanitor'
    const ENDPOINT = 'sessionJanitor/deleteSession'
    const ICON_KEY = 'sessionJanitor.delete'

    const zh = {
      'menu.delete': '永久删除会话',
      'untitled': '未命名会话',
      'confirm.title': '永久删除会话？',
      'confirm.description': '“{title}”将被永久删除，此操作无法撤销。',
      'confirm.warning.log': '会话记录会从磁盘移除，无法恢复，也不能从归档中找回。',
      'confirm.warning.work': '正在运行的工作会被停止；附属的子会话和侧边对话也会一并删除。',
      'confirm.busy': '正在删除…',
      'confirm.cancel': '取消',
      'confirm.action': '永久删除',
      'confirm.actionBusy': '正在删除…',
      'toast.deleted': '已永久删除“{title}”',
      'toast.deletedMany': '已永久删除“{title}”等 {count} 个会话',
      'toast.gone': '“{title}”已不存在，无需再次删除',
      'error.notFound': '该会话已不存在，可能已被删除。',
      'error.subagent': '这是仍存在的子代理会话，请删除它的主会话。',
      'error.unsupported': '当前会话存储不支持永久删除。',
      'error.busy': '会话仍被占用。请先停止该会话中的任务，或关闭正在使用它的其他窗口，然后重试；仍失败时请刷新应用。',
      'error.timeout': '停止会话工作超时，请稍后重试。',
      'error.clientTimeout': '删除请求超时，操作可能仍在后台进行。请先查看会话列表；若会话仍在，请稍后重试。',
      'error.partial': '删除未完全成功，部分会话可能仍然存在，请重试。',
      'error.rpc': '删除请求失败：无法连接到宿主应用或请求被拒绝。',
      'error.internal': '删除失败，发生未知错误。',
    }

    const en = {
      'menu.delete': 'Delete session permanently',
      'untitled': 'Untitled session',
      'confirm.title': 'Delete session permanently?',
      'confirm.description': '"{title}" will be permanently deleted. This cannot be undone.',
      'confirm.warning.log': 'The session history is removed from disk and cannot be recovered or restored from the archive.',
      'confirm.warning.work': 'Running work is stopped; attached subagent sessions and side conversations are deleted too.',
      'confirm.busy': 'Deleting…',
      'confirm.cancel': 'Cancel',
      'confirm.action': 'Delete permanently',
      'confirm.actionBusy': 'Deleting…',
      'toast.deleted': 'Permanently deleted "{title}"',
      'toast.deletedMany': 'Permanently deleted {count} sessions including "{title}"',
      'toast.gone': '"{title}" no longer exists; nothing more to delete',
      'error.notFound': 'This session no longer exists; it may already have been deleted.',
      'error.subagent': 'This subagent session still has its creator; delete the parent session instead.',
      'error.unsupported': 'The current session store does not support permanent deletion.',
      'error.busy': 'The session is still in use. Stop its running work or close other windows using it, then try again; refresh the app if it still fails.',
      'error.timeout': 'Stopping work in the session timed out. Try again shortly.',
      'error.clientTimeout': 'The delete request timed out and may still be running in the background. Check the session list first; if the session remains, try again later.',
      'error.partial': 'Deletion did not fully succeed; some sessions may remain. Try again.',
      'error.rpc': 'Delete request failed: could not reach the host application or the request was refused.',
      'error.internal': 'Deletion failed with an unexpected error.',
    }

    const styles = [
      '.sj-root{position:fixed;inset:0;z-index:1000;display:flex;align-items:center;justify-content:center;padding:max(24px,var(--dsh-frame-overlay-top,24px)) 24px;box-sizing:border-box;pointer-events:auto}',
      '.sj-mask{position:absolute;inset:0;background:var(--dsw-alias-bg-mask-1);backdrop-filter:var(--dsw-mask-blur)}',
      '.sj-dialog{position:relative;z-index:1;box-sizing:border-box;display:flex;flex-direction:column;gap:12px;width:min(420px,100%);max-height:100%;overflow:auto;padding:22px 24px 20px;border-radius:var(--dsw-radius-panel);background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary);box-shadow:var(--dsw-elevation-prominent)}',
      '.sj-dialog:focus{outline:none}',
      '.sj-header{display:flex;align-items:flex-start;gap:8px}',
      '.sj-warning-icon{flex:none;margin-top:3px;color:var(--dsw-alias-state-warn-primary)}',
      '.sj-title{margin:0;font-size:16px;line-height:24px;font-weight:500;color:var(--dsw-alias-label-primary)}',
      '.sj-description{margin:0;font-size:14px;line-height:22px;color:var(--dsw-alias-label-primary);overflow-wrap:anywhere}',
      '.sj-warnings{margin:0;padding-left:20px;display:flex;flex-direction:column;gap:4px;font-size:13px;line-height:20px;color:var(--dsw-alias-label-secondary)}',
      '.sj-status{font-size:12px;line-height:18px;color:var(--dsw-alias-label-secondary)}',
      '.sj-error{font-size:12px;line-height:18px;color:var(--dsw-alias-state-error-primary);overflow-wrap:anywhere}',
      '.sj-footer{display:flex;justify-content:flex-end;gap:8px;margin-top:8px}',
      '.sj-button{box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;height:36px;padding:0 14px;border:0.5px solid transparent;border-radius:var(--dsw-radius-md);background:transparent;box-shadow:inset 0 0 0 var(--dsh-hairline-width,0.5px) var(--dsw-alias-border-l3);color:var(--dsw-alias-label-primary);font-size:14px;line-height:22px;cursor:pointer;font-family:inherit}',
      '.sj-button:disabled{cursor:not-allowed;opacity:0.4}',
      '.sj-button:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover)}',
      '.sj-button-danger:not(:disabled){color:var(--dsw-alias-state-error-primary)}',
    ].join('\n')

    function TrashGlyph() {
      return h('svg', {
        width: 16, height: 16, viewBox: '0 0 36 36', fill: 'none', stroke: 'currentColor',
        strokeWidth: 2.6, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true,
        style: { display: 'block' },
      },
        h('path', { d: 'M9.5 12h17' }),
        h('path', { d: 'M14.6 12V9.6a1.8 1.8 0 0 1 1.8-1.8h3.2a1.8 1.8 0 0 1 1.8 1.8V12' }),
        h('path', { d: 'M11.8 12l1 15.1A2.1 2.1 0 0 0 14.9 29h6.2a2.1 2.1 0 0 0 2.1-1.9l1-15.1' }),
        h('path', { d: 'M15.6 17.2v7.2M20.4 17.2v7.2' }),
      )
    }

    function WarningGlyph() {
      return h('svg', {
        width: 18, height: 18, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor',
        strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true,
        className: 'sj-warning-icon',
      },
        h('path', { d: 'M12 4.5 21 20H3L12 4.5Z' }),
        h('path', { d: 'M12 10v4.5' }),
        h('circle', { cx: 12, cy: 17.2, r: 0.9, fill: 'currentColor', stroke: 'none' }),
      )
    }

    return {
      inject: ['contextMenus', 'slots', 'locale', 'connection', 'sessions'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'session-janitor: dictionaries')
        const t = ctx.locale.bind(NS)

        let pending = null
        const listeners = new Set()
        const getSnapshot = () => pending
        const subscribe = (listener) => {
          listeners.add(listener)
          return () => { listeners.delete(listener) }
        }
        const publish = (next) => {
          pending = next
          for (const listener of [...listeners]) listener()
        }

        const errorText = (code) => {
          switch (code) {
            case 'not-found': return t('error.notFound')
            case 'subagent-origin': return t('error.subagent')
            case 'unsupported': return t('error.unsupported')
            case 'busy': return t('error.busy')
            case 'release-timeout': return t('error.timeout')
            case 'timeout-client': return t('error.clientTimeout')
            case 'partial-failure': return t('error.partial')
            case 'rpc': return t('error.rpc')
            default: return t('error.internal')
          }
        }

        const requestDelete = (target) => {
          const sessionId = target && target.sessionId
          if (typeof sessionId !== 'string' || sessionId === '') return
          let title = target.displayTitle
          if (typeof title !== 'string' || title.trim() === '') {
            try {
              const row = ctx.sessions.list.getSnapshot().byId[sessionId]
              title = row && row.displayTitle
            } catch (error) {
              console.warn('session-janitor: reading the session title failed:', error)
            }
          }
          let workspaceId = null
          try {
            const workspaces = ctx.get('workspaces')
            const items = workspaces?.list?.getSnapshot?.()?.items
            if (Array.isArray(items)) {
              const owner = items.find(item => item !== null && item !== undefined && Array.isArray(item.sessionIds)
                && item.sessionIds.includes(sessionId))
              if (owner !== undefined && typeof owner.workspaceId === 'string') workspaceId = owner.workspaceId
            }
          } catch (error) {
            console.warn('session-janitor: reading workspace membership failed:', error)
          }
          publish({
            sessionId,
            title: typeof title === 'string' && title.trim() !== '' ? title : t('untitled'),
            workspaceId,
            busy: false,
            error: null,
          })
        }

        // Leave the dead conversation view when the Session on display was deleted
        // (directly or as an attached descendant), and keep the Workspace selected.
        const leaveDeletedView = (deletedIds, workspaceId) => {
          try {
            const uiWorkspace = ctx.get('uiWorkspace')
            if (uiWorkspace === undefined) return
            const main = uiWorkspace.mainReference
            const viewing = main !== undefined && main !== null ? main.sessionId : undefined
            if (typeof viewing !== 'string' || !Array.isArray(deletedIds) || !deletedIds.includes(viewing)) return
            if (typeof uiWorkspace.clearMain === 'function') uiWorkspace.clearMain()
            if (typeof uiWorkspace.startSession !== 'function') return
            if (typeof workspaceId === 'string') uiWorkspace.startSession(workspaceId)
            else uiWorkspace.startSession()
          } catch (error) {
            console.warn('session-janitor: leaving the deleted session view failed:', error)
          }
        }

        const confirmDelete = async () => {
          const current = pending
          if (current === null || current.busy) return
          publish({ ...current, busy: true, error: null })
          let result
          let timedOut = false
          try {
            const controller = new AbortController()
            const timer = setTimeout(() => { timedOut = true; controller.abort() }, 120000)
            try {
              result = await ctx.connection.rpc.call(
                '/api', ENDPOINT, { args: { sessionId: current.sessionId } }, controller.signal,
              )
            } finally {
              clearTimeout(timer)
            }
          } catch (error) {
            console.warn('session-janitor: delete request rejected:', error)
            publish({ ...current, busy: false, error: errorText(timedOut ? 'timeout-client' : 'rpc') })
            return
          }
          if (timedOut) {
            publish({ ...current, busy: false, error: errorText('timeout-client') })
            return
          }
          if (result !== null && typeof result === 'object' && result.ok === true) {
            const value = result.value
            if (value !== null && typeof value === 'object' && value.ok === true) {
              publish(null)
              const count = Array.isArray(value.deletedIds) ? value.deletedIds.length : 1
              ctx.contextMenus.notify(
                count > 1
                  ? t('toast.deletedMany', { title: current.title, count })
                  : t('toast.deleted', { title: current.title }),
                true,
              )
              leaveDeletedView(value.deletedIds, current.workspaceId)
              return
            }
            const code = value !== null && typeof value === 'object' ? value.code : undefined
            if (code === 'not-found') {
              // The goal is already achieved (for example another window deleted it).
              publish(null)
              ctx.contextMenus.notify(t('toast.gone', { title: current.title }))
              leaveDeletedView([current.sessionId], current.workspaceId)
              return
            }
            if (value !== null && typeof value === 'object' && typeof value.detail === 'string') {
              console.warn('session-janitor: host deletion failed:', code, value.detail)
            }
            publish({ ...current, busy: false, error: errorText(code) })
            return
          }
          const remoteError = result !== null && typeof result === 'object' ? result.error : undefined
          console.warn('session-janitor: delete call failed:', remoteError)
          publish({ ...current, busy: false, error: errorText('rpc') })
        }

        function DeleteConfirmOverlay() {
          const current = React.useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
          const cancelRef = React.useRef(null)
          const confirmRef = React.useRef(null)
          const dialogRef = React.useRef(null)
          const restoreRef = React.useRef(null)
          const isOpen = current !== null
          const openedSessionId = isOpen ? current.sessionId : null
          const busy = isOpen && current.busy === true

          React.useEffect(() => {
            if (!isOpen) return undefined
            restoreRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
            const focusInside = () => {
              const dialog = dialogRef.current
              if (dialog === null) return
              const enabled = dialog.querySelector('button:not(:disabled)')
              const target = pending !== null && pending.busy ? dialog : (enabled !== null ? enabled : dialog)
              target.focus()
            }
            const onKeyDown = (event) => {
              if (event.key === 'Escape') {
                event.preventDefault()
                event.stopPropagation()
                if (pending === null || pending.busy) return
                publish(null)
                return
              }
              if (event.key !== 'Tab') return
              const dialog = dialogRef.current
              if (dialog === null) return
              const focusables = Array.from(dialog.querySelectorAll(
                'button:not(:disabled), [href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])',
              ))
              if (focusables.length === 0) {
                event.preventDefault()
                dialog.focus()
                return
              }
              const first = focusables[0]
              const last = focusables[focusables.length - 1]
              const active = document.activeElement
              if (!dialog.contains(active)) {
                event.preventDefault()
                if (pending !== null && pending.busy) dialog.focus()
                else first.focus()
                return
              }
              if (event.shiftKey && (active === first || active === dialog)) {
                event.preventDefault()
                last.focus()
              } else if (!event.shiftKey && active === last) {
                event.preventDefault()
                first.focus()
              }
            }
            const onFocusIn = (event) => {
              const dialog = dialogRef.current
              if (dialog === null) return
              if (event.target instanceof Node && !dialog.contains(event.target)) focusInside()
            }
            document.addEventListener('keydown', onKeyDown, true)
            document.addEventListener('focusin', onFocusIn, true)
            return () => {
              document.removeEventListener('keydown', onKeyDown, true)
              document.removeEventListener('focusin', onFocusIn, true)
              const restore = restoreRef.current
              restoreRef.current = null
              if (restore !== null && restore.isConnected === true && typeof restore.focus === 'function') restore.focus()
            }
          }, [isOpen])

          React.useEffect(() => {
            if (openedSessionId !== null && cancelRef.current !== null) cancelRef.current.focus()
          }, [openedSessionId])

          React.useEffect(() => {
            if (busy && dialogRef.current !== null) dialogRef.current.focus()
          }, [busy])

          if (current === null) return null
          const cancel = () => {
            if (!busy) publish(null)
          }

          return h('div', { className: 'sj-root' },
            h('div', { className: 'sj-mask', 'aria-hidden': true, onClick: cancel }),
            h('div', {
              ref: dialogRef,
              tabIndex: -1,
              className: 'sj-dialog',
              role: 'dialog',
              'aria-modal': 'true',
              'aria-labelledby': 'sj-delete-title',
              'aria-describedby': 'sj-delete-description sj-delete-warnings',
            },
              h('style', null, styles),
              h('div', { className: 'sj-header' },
                h(WarningGlyph),
                h('h2', { id: 'sj-delete-title', className: 'sj-title' }, t('confirm.title')),
              ),
              h('p', { id: 'sj-delete-description', className: 'sj-description' },
                t('confirm.description', { title: current.title })),
              h('ul', { id: 'sj-delete-warnings', className: 'sj-warnings' },
                h('li', null, t('confirm.warning.log')),
                h('li', null, t('confirm.warning.work')),
              ),
              busy ? h('div', { className: 'sj-status', role: 'status' }, t('confirm.busy')) : null,
              current.error !== null
                ? h('div', { className: 'sj-error', role: 'alert' }, current.error)
                : null,
              h('div', { className: 'sj-footer' },
                h('button', {
                  ref: cancelRef, type: 'button', className: 'sj-button', disabled: busy, onClick: cancel,
                }, t('confirm.cancel')),
                h('button', {
                  ref: confirmRef, type: 'button', className: 'sj-button sj-button-danger',
                  disabled: busy, onClick: () => { void confirmDelete() },
                }, busy ? t('confirm.actionBusy') : t('confirm.action')),
              ),
            ),
          )
        }

        ctx.slots.inject('contextMenu.icon', function* () {
          yield ctx.slots.register({ name: 'contextMenu.icon', key: ICON_KEY }, TrashGlyph)
        })

        ctx.slots.inject('shell.overlay', () => ctx.slots.register({
          name: 'shell.overlay',
          id: 'session-janitor.delete-confirm',
        }, DeleteConfirmOverlay))

        const registerMenu = (target, id) => {
          ctx.effect(() => ctx.contextMenus.register({
            id,
            target,
            order: 700,
            observe: () => [ctx.locale],
            resolve: (captured) => [{
              id: 'deletePermanently',
              label: t('menu.delete'),
              icon: { key: ICON_KEY },
              danger: true,
              separatorBefore: true,
              ...(target === 'session' ? { afterContent: true } : {}),
              run: () => { requestDelete(captured) },
            }],
          }), `session-janitor: ${id}`)
        }
        registerMenu('session', 'session-janitor.delete')
        registerMenu('sessionHeader', 'session-janitor.delete-header')
      },
    }
  },
})
