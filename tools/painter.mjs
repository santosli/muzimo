// Finds an image generator on this machine and asks it for one picture.
// Today that is Codex: it draws inside the user's own plan, takes pictures as
// input, and needs no key. Anything else goes through the brief files instead,
// see tools/portrait.mjs.
import { spawn, spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdtempSync, readdirSync, rmSync, statSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import path from 'node:path';

const shell = process.platform === 'win32';
// MUZIMO_CODEX (formerly CHIBI_CODEX) names another executable. The tests use it, so that they can
// never reach the real one and spend somebody's allowance.
const codex = () => process.env.MUZIMO_CODEX || process.env.CHIBI_CODEX || 'codex';
const ask = (...args) => { const r = spawnSync(codex(), args, { encoding: 'utf8', shell, timeout: 20000 }); return { missing: !!r.error || r.status === 127 || (shell && r.status === 9009), ok: r.status === 0, text: `${r.stdout ?? ''}${r.stderr ?? ''}` }; };

// { ready, name, why }. `why` is a sentence for the user.
export function findPainter() {
  if (process.env.CODEX_THREAD_ID || process.env.CODEX_SANDBOX) return { ready: false, inside: true, why: 'You are running inside Codex, which can draw by itself.' };
  if (ask('--version').missing) return { ready: false, why: 'Codex is not installed on this machine.' };
  if (!ask('login', 'status').ok) return { ready: false, why: 'Codex is installed but not signed in. The user can run: codex login' };
  const features = ask('features', 'list');
  if (features.ok && /^image_generation\s.*\bfalse\s*$/m.test(features.text)) return { ready: false, why: 'Codex is installed, but its image generation is switched off.' };
  return { ready: true, name: 'Codex' };
}

// One request, one picture. It is never repeated by itself: every try costs
// the user part of their allowance.
export async function paint({ prompt, images, out, minutes = 6 }) {
  const known = ask('exec', '--help').text, room = mkdtempSync(path.join(tmpdir(), 'muzimo-'));
  // Read only, in an empty folder, without the user's own Codex settings: it
  // has nothing to do here but draw.
  const args = ['exec', '--json', '--skip-git-repo-check', '-s', 'read-only', ...['--ignore-user-config', '--ignore-rules'].filter((f) => known.includes(f)), ...images.flatMap((f) => ['-i', path.resolve(f)])];
  try {
    const { code, lines, errors, late } = await new Promise((done, fail) => {
      const child = spawn(codex(), args, { cwd: room, shell, stdio: ['pipe', 'pipe', 'pipe'] });
      let lines = '', errors = '', late = false;
      const clock = setTimeout(() => { late = true; child.kill(); }, minutes * 60000);
      child.stdout.on('data', (d) => (lines += d));
      child.stderr.on('data', (d) => (errors += d));
      child.on('error', fail);
      child.on('close', (code) => { clearTimeout(clock); done({ code, lines, errors, late }); });
      child.stdin.on('error', () => {});
      child.stdin.end(prompt);
    });
    const events = lines.split('\n').flatMap((l) => { try { return [JSON.parse(l)]; } catch { return []; } });
    const thread = events.find((e) => e.thread_id)?.thread_id, said = events.filter((e) => e.item?.type === 'agent_message').at(-1)?.item.text;
    const folder = path.join(process.env.CODEX_HOME || path.join(homedir(), '.codex'), 'generated_images', thread ?? '-');
    const made = existsSync(folder) ? readdirSync(folder).filter((f) => /\.(png|jpe?g|webp)$/i.test(f)).map((f) => path.join(folder, f)).sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs) : [];
    if (late) throw Error(`Codex did not finish within ${minutes} minutes.`);
    if (!made.length) throw Error(`Codex made no picture. ${said && !/^done\.?$/i.test(said.trim()) ? 'It said: ' + said.trim() : errors.trim().split('\n').at(-1) || `It stopped with code ${code}.`}`);
    copyFileSync(made[0], out);
    return out;
  } finally { rmSync(room, { recursive: true, force: true }); }
}
