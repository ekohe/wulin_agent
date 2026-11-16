import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp, mkdir, readFile, readdir, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join, resolve} from 'node:path';
import {spawnSync} from 'node:child_process';

const generator = resolve('script/create-chat-starter.mjs');
test('chat generation refuses an occupied target without touching user files', async () => {
  const root = await mkdtemp(join(tmpdir(), 'chat-generator-'));
  try {
    const target = join(root, 'existing'); await mkdir(target);
    await writeFile(join(target, 'user.txt'), 'Keep this configuration');
    const result = spawnSync(process.execPath, [generator, target, '--response-package', join(root, 'missing.tgz')], {encoding: 'utf8'});
    assert.equal(result.status, 1); assert.match(result.stderr, /Target is not empty/);
    assert.equal(await readFile(join(target, 'user.txt'), 'utf8'), 'Keep this configuration');
    assert.deepEqual(await readdir(target), ['user.txt']);
  } finally { await rm(root, {recursive: true, force: true}); }
});
test('an unpinned package fails before creating a generated target', async () => {
  const root = await mkdtemp(join(tmpdir(), 'chat-generator-'));
  try {
    const archive = join(root, 'wrong.tgz'); await writeFile(archive, 'Untrusted package bytes');
    const result = spawnSync(process.execPath, [generator, join(root, 'app'), '--response-package', archive], {encoding: 'utf8'});
    assert.equal(result.status, 1); assert.match(result.stderr, /differs from the template lockfile/);
    assert.deepEqual(await readdir(root), ['wrong.tgz']);
  } finally { await rm(root, {recursive: true, force: true}); }
});
