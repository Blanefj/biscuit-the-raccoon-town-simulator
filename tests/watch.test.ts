import { spawnSync } from 'node:child_process';
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/** Each look at his last save, in order. The last one goes on for ever. `null` is GitHub not answering. */
type Look = { author?: string; battery?: boolean; minutes: number } | null;
function watch(looks: Look[], stay = 60): { awake: boolean; again: boolean; looks: number } {
  const dir = mkdtempSync(join(tmpdir(), 'watch-'));
  try {
    const lines = looks.map((l) => (l ? `${l.author ?? 'mossbell-home'}|${l.author ?? 'mossbell-home'}${l.battery ? ' on battery' : ''}|${new Date(Date.now() - l.minutes * 60_000).toISOString()}` : ''));
    writeFileSync(join(dir, 'looks'), lines.join('\n') + '\n');
    writeFileSync(join(dir, 'n'), '');
    writeFileSync(join(dir, 'gh'), `#!/usr/bin/env bash\ncd "${dir}"; echo x >> n; i=$(wc -l < n); [ "$i" -gt ${looks.length} ] && i=${looks.length}\nline=$(sed -n "$i"p looks); [ -n "$line" ] && echo "$line"\n`);
    chmodSync(join(dir, 'gh'), 0o755);
    writeFileSync(join(dir, 'out'), '');
    const r = spawnSync('bash', ['server/watch.sh'], { env: { ...process.env, PATH: `${dir}:${process.env.PATH}`, GITHUB_OUTPUT: join(dir, 'out'), GITHUB_REPOSITORY: 'a/b', WATCH_EVERY: '0.05', WATCH_FOR: String(stay) }, timeout: 20_000 });
    expect(r.status).toBe(0);
    const out = readFileSync(join(dir, 'out'), 'utf8');
    expect(out).toMatch(/^awake=(true|false)$/m);
    return { awake: out.includes('awake=true'), again: out.includes('again=true'), looks: readFileSync(join(dir, 'n'), 'utf8').trim().split('\n').length };
  } finally { rmSync(dir, { recursive: true }); }
}

describe('whether GitHub has to look after him', () => {
  it('leaves him to a computer at home that is plugged in, straight away', () => {
    expect(watch([{ minutes: 10 }])).toEqual({ awake: true, again: false, looks: 1 });
  });
  it('takes over when nobody has saved him for a while, or GitHub was the last to', () => {
    expect(watch([{ minutes: 50 }]).awake).toBe(false);
    expect(watch([{ minutes: 50, battery: true }]).awake).toBe(false);
    expect(watch([{ minutes: 1, author: 'github-actions[bot]' }]).awake).toBe(false);
    expect(watch([null]).awake).toBe(false);
  });
  it('stays while the one at home is on battery, and takes over once it goes quiet', () => {
    expect(watch([{ minutes: 10, battery: true }, { minutes: 30, battery: true }, { minutes: 46, battery: true }])).toEqual({ awake: false, again: false, looks: 3 });
  });
  it('goes home once it is plugged in again', () => {
    expect(watch([{ minutes: 10, battery: true }, { minutes: 1 }])).toEqual({ awake: true, again: false, looks: 2 });
  });
  it('doesn’t mind GitHub not answering now and then', () => {
    expect(watch([{ minutes: 10, battery: true }, null, null, { minutes: 1 }])).toEqual({ awake: true, again: false, looks: 4 });
  });
  it('hands over to the next one before its time is up', () => {
    expect(watch([{ minutes: 10, battery: true }], 1)).toMatchObject({ awake: true, again: true });
  });
});
