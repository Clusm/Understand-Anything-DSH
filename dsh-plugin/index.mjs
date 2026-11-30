/**
 * dsh-plugin-understand-anything — entry point.
 *
 * A skill-only plugin: it registers no model tools and no client modules. Its
 * entire surface is the ported Understand-Anything skill suite (9 skills),
 * mounted through an ISOLATED @deepseek-ai/dsh-skill-filesystem provider so the
 * skills:
 *   - appear in every session's skill catalog with hot reload on edit;
 *   - never shadow or duplicate what DSH's default `filesystem` provider
 *     discovers under the project and user skill roots;
 *   - disappear together with the plugin on uninstall.
 *
 * The skill dependency is imported dynamically inside skills.mjs: a host
 * without @deepseek-ai/dsh-skill-filesystem degrades to a warning instead of
 * failing the whole bundle.
 */

import { mountUnderstandSkills } from './skills.mjs';

export const name = 'understand-anything';
export const inject = [];

export const VERSION = '0.1.0';

export function apply(ctx, input = {}) {
  const enabled = input?.enabled !== false;
  ctx.provide('understandAnything', { version: VERSION, enabled });

  if (!enabled) {
    ctx.logger?.info('understand-anything: disabled by config; skills not mounted');
    return;
  }

  // Fire-and-forget by design: the skill mount degrades to a logged warning on
  // failure and can never take the bundle down with it.
  void mountUnderstandSkills(ctx);
}
