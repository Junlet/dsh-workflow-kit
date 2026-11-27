/**
 * dsh-workflow-kit — Host half.
 *
 * Each feature's host module is kept verbatim under its own folder and mounted
 * here, so upstream fixes to either half can be copied in without re-merging.
 */
export { apply as applyTurnPrompt } from './turn-prompt/index.js'
export { apply as applySessionLink } from './session-link/index.js'

import { apply as applyTurnPromptImpl } from './turn-prompt/index.js'
import { apply as applySessionLinkImpl } from './session-link/index.js'

/** Plugin display name. */
export const name = 'dsh-workflow-kit'

/**
 * Mount both halves.
 * @param ctx - Host context.
 */
export function apply(ctx) {
  const disposers = []
  for (const [label, mount] of [['turn-prompt', applyTurnPromptImpl], ['session-link', applySessionLinkImpl]]) {
    try {
      const dispose = typeof mount === 'function' ? mount(ctx) : undefined
      if (typeof dispose === 'function') disposers.push(dispose)
    } catch (error) {
      console.warn('[dsh-workflow-kit] ' + label + ' host half failed', error)
    }
  }
  return () => {
    for (const dispose of disposers) {
      try { dispose() } catch { /* ignore */ }
    }
  }
}
