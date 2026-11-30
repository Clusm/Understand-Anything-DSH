/**
 * Skill mounting for dsh-plugin-understand-anything.
 *
 * Ships the nine ported Understand-Anything skills inside the bundle by mounting
 * an ISOLATED @deepseek-ai/dsh-skill-filesystem provider that serves only this
 * plugin's own `skills/` directory (same proven pattern as
 * dsh-plugin-product-design and dsh-plugin-task-coordinator).
 *
 * The provider package is imported dynamically so that a missing skill
 * dependency can never break the bundle itself: failure degrades to a warning
 * and the plugin simply provides no skills.
 */

import { fileURLToPath } from 'node:url';

/** Provider name on `ctx.skills`; must not collide with DSH's own `filesystem`. */
export const SKILL_PROVIDER_NAME = 'understand-anything';

/** The bundled skills directory. */
export const SKILLS_DIR = fileURLToPath(new URL('./skills', import.meta.url));

export function buildSkillsConfig() {
  return {
    providerName: SKILL_PROVIDER_NAME,
    includeDefaultRoots: false,
    customSkillDirs: [SKILLS_DIR],
  };
}

/**
 * Mount the isolated skill provider on the plugin context.
 * @param {object} ctx cordis context
 * @returns {Promise<void>}
 */
export async function mountUnderstandSkills(
  ctx,
  loadProvider = () => import('@deepseek-ai/dsh-skill-filesystem'),
) {
  let skillFilesystem;
  try {
    skillFilesystem = await loadProvider();
  } catch (error) {
    ctx.logger?.warn(
      `understand-anything: skills not mounted, dsh-skill-filesystem unavailable (${error?.message ?? error})`,
    );
    return;
  }

  try {
    ctx.plugin(skillFilesystem, buildSkillsConfig());
  } catch (error) {
    ctx.logger?.warn(`understand-anything: skill mount failed (${error?.message ?? error})`);
  }
}
