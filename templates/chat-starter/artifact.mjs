import {readFile} from 'node:fs/promises';
import {dirname, resolve} from 'node:path';

// Artifact location is host configuration; the generator's lockfile remains the
// authority for content integrity. Credentials/config are never copied to output.
export async function readArtifact(configPath, {fetch: request = globalThis.fetch} = {}) {
  const config = JSON.parse(await readFile(configPath, 'utf8'));
  if (!config || config.version !== 1 || Object.keys(config).some(key => !['version', 'path', 'url'].includes(key)) ||
      ['path', 'url'].filter(key => Object.hasOwn(config, key)).length !== 1 ||
      (Object.hasOwn(config, 'path') ? typeof config.path !== 'string' : typeof config.url !== 'string')) throw new Error('Use artifact config version 1 with exactly one path or url');
  if (typeof config.path === 'string') {
    if (!config.path.trim()) throw new Error('Artifact path is empty');
    return readFile(resolve(dirname(resolve(configPath)), config.path));
  }
  const url = new URL(config.url);
  if (url.username || url.password || (url.protocol !== 'https:' && !(url.protocol === 'http:' && url.hostname === '127.0.0.1'))) throw new Error('Artifact URL requires HTTPS (loopback HTTP is allowed for development)');
  let response;
  try { response = await request(url, {redirect: 'error', signal: AbortSignal.timeout(30000)}); }
  catch { throw new Error('Artifact download failed; check the configured trusted channel'); }
  if (!response.ok) throw new Error(`Artifact download failed: HTTP ${response.status}`);
  const chunks = []; let size = 0;
  for await (const chunk of response.body) {
    size += chunk.byteLength;
    if (size > 20 * 1024 * 1024) throw new Error('Artifact exceeds the profile download limit');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}
