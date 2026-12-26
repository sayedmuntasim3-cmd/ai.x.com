import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';

test('part and repair join install a pinned Python before the shared isolated environment', () => {
  const workflow = readFileSync(new URL('../.github/workflows/render-chunked.yml',import.meta.url),'utf8');
  const part = workflow.match(/- uses: actions\/setup-python@v5\s+with:\s+python-version: '3\.12'\s+- name: Install the depth camera \(Python\)\s+run: bash \.github\/scripts\/render-python\.sh/);
  const joiner = workflow.match(/- uses: actions\/setup-python@v5\s+if: inputs\.autofix > 0\s+with:\s+python-version: '3\.12'\s+- name: Install the depth camera \(only when a part may be drawn again\)\s+if: inputs\.autofix > 0\s+run: bash \.github\/scripts\/render-python\.sh/);
  assert.ok(part && joiner);
  const clip = workflow.slice(workflow.indexOf('- name: Install the clip window picker'),workflow.indexOf('# The designed graphics'));
  assert.ok(!clip.includes('--break-system-packages') && !clip.includes('--user'));
  assert.ok(clip.includes('torch==2.7.1'));
});

for (const fail of [false,true]) test('venv installs and isolated imports use the next steps’ interpreter (failure='+fail+')', () => {
  const root=mkdtempSync(join(tmpdir(),'render-python-'));
  try {
    const mock=join(root,'mock'); mkdirSync(mock);
    const log=join(root,'commands'), pathFile=join(root,'path');
    writeFileSync(join(mock,'python3'),`#!/usr/bin/env bash
set -eu
test "$1 $2" = "-m venv"
mkdir -p "$3/bin"
cat > "$3/bin/python3" <<'MOCK'
#!/usr/bin/env bash
printf '%s\\n' "$*" >> "$COMMAND_LOG"
if [ "$SIMULATE_FAIL" = true ] && [ "$1" = -I ] && [[ "$*" == *onnxruntime* ]]; then exit 1; fi
MOCK
chmod +x "$3/bin/python3"
`, {mode:0o755});
    const script=new URL('../.github/scripts/render-python.sh',import.meta.url);
    const result=spawnSync('bash',[script.pathname],{encoding:'utf8',env:{...process.env,PATH:mock+':'+process.env.PATH,RUNNER_TEMP:root,GITHUB_PATH:pathFile,COMMAND_LOG:log,SIMULATE_FAIL:String(fail)}});
    assert.equal(result.status,0,result.stderr);
    assert.equal(readFileSync(pathFile,'utf8').trim(),join(root,'zupona-render-python','bin'));
    assert.deepEqual(readFileSync(log,'utf8').trim().split('\n'),['-m pip install -q numpy pillow onnxruntime','-I -c import numpy, PIL, onnxruntime','-m pip install -q onnx','-I -c import onnx']);
    assert.equal(result.stdout.includes('The depth camera is off'),fail);
  } finally {rmSync(root,{recursive:true,force:true});}
});
