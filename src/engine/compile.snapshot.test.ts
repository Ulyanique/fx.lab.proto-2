import { describe, expect, it } from 'vitest';
import { compileParticles, compileVolume, indexGraph } from './compile';
import { getDef } from './nodes';
import { PRESETS } from './presets';

/**
 * Golden snapshots of the exact GLSL each preset compiles to.
 *
 * These pin the generated field functions, emit/sim code and uniform slot
 * layout. Any intentional compiler change shows up as a reviewable diff
 * (`npx vitest -u` regenerates); an accidental change fails CI.
 */
describe.each(PRESETS.map((p) => [p.id, p] as const))('golden GLSL: %s', (_id, p) => {
  const g = p.build();
  const gi = indexGraph(g);

  for (const v of g.nodes.filter((n) => getDef(n.type)?.sink === 'volume')) {
    it(`volume ${v.id}`, async () => {
      await expect(compileVolume(gi, v).code).toMatchFileSnapshot(`./__snapshots__/${p.id}.${v.id}.vol.glsl`);
    });
  }

  for (const r of g.nodes.filter((n) => getDef(n.type)?.sink === 'render')) {
    it(`particles ${r.id}`, async () => {
      const pg = compileParticles(gi, r);
      expect(pg).not.toBeNull();
      await expect([pg!.funcs, pg!.emitCode, pg!.simCode].join('\n')).toMatchFileSnapshot(`./__snapshots__/${p.id}.${r.id}.prt.glsl`);
    });
  }
});
