import {spawnSync} from 'node:child_process';
import {mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';

const cwd = fileURLToPath(new URL('.', import.meta.url));
const manifest = JSON.parse(readFileSync(new URL('package.json', import.meta.url), 'utf8'));
const checks = [
  ['components', ['test']],
  ['bundle', ['run', 'build']],
  ['dependencyGraph', ['ls', '--all']],
];
const results = checks.map(([name, args]) => {
  process.stdout.write(`\nChecking ${name}\n`);
  const result = spawnSync('npm', args, {cwd, stdio: 'inherit'});
  return {name, passed: result.status === 0, exitCode: result.status, error: result.error?.message};
});
const report = {
  checkedAt: new Date().toISOString(),
  node: process.version,
  dependencies: manifest.dependencies,
  checks: results,
  automatedGatePassed: results.every(result => result.passed),
  // Manual browser and full host acceptance are separate gates.
  browserVerified: false,
  productionHostVerified: false,
};
mkdirSync(new URL('artifacts/', import.meta.url), {recursive: true});
writeFileSync(new URL('artifacts/verification.json', import.meta.url), JSON.stringify(report, null, 2) + '\n');
process.stdout.write(`\nAutomated gate: ${report.automatedGatePassed ? 'PASS' : 'FAIL'}; see artifacts/verification.json\n`);
process.exitCode = report.automatedGatePassed ? 0 : 1;
