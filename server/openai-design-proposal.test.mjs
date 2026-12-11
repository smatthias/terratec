import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtemp, readFile, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {test} from 'node:test';
import {reviewDesignProposal} from '../shared/proposal-adapter.mjs';
import {proposeOpenAIWallMove} from './openai-design-proposal.mjs';

const config = {apiKey: 'fixture-key', model: 'fixture-model'};
const project = () => ({
  schemaVersion: 1, units: 'm', name: 'Private fixture name',
  room: {width: 6, depth: 4, height: 3}
});
const move = {wall: 'north', distance: 0.25, reason: 'Widen the room'};
const completed = content => Response.json({
  status: 'completed', output: [{type: 'message', role: 'assistant', content}]
});
const output = value => completed([{type: 'output_text', text: JSON.stringify(value)}]);

test('OpenAI producer sends only active wall geometry and returns a reviewed source-bound adapter', async () => {
  const source = project();
  const original = structuredClone(source);
  const adapter = await proposeOpenAIWallMove(source, 'Move the north wall outward by 25 cm', {
    ...config,
    async fetchImpl(url, options) {
      assert.equal(url, 'https://api.openai.com/v1/responses');
      assert.equal(options.headers.Authorization, 'Bearer fixture-key');
      assert.ok(options.signal instanceof AbortSignal);
      const body = JSON.parse(options.body);
      assert.equal(body.store, false);
      assert.equal(body.text.format.strict, true);
      assert.deepEqual(Object.keys(JSON.parse(body.input)).sort(), ['instruction', 'outline', 'walls']);
      assert.ok(!options.body.includes(source.name));
      return output(move);
    }
  });
  assert.deepEqual(source, original);
  const reviewed = await reviewDesignProposal(source, adapter);
  assert.deepEqual(reviewed.commands[0].command, {op: 'move-wall', wall: 'north', distance: 0.25});
  assert.equal(reviewed.commands[0].reason, move.reason);
  await assert.rejects(() => reviewDesignProposal({...source, name: 'Changed source'}, adapter), /does not match/);
});

test('OpenAI producer rejects incomplete, refused, malformed, oversized and out-of-scope responses', async () => {
  const cases = [
    [() => Response.json({status: 'incomplete', output: []}), /did not complete/],
    [() => completed([{type: 'refusal', refusal: 'Declined'}]), /declined/],
    [() => completed([{type: 'output_text', text: '{'}]), /invalid design proposal/],
    [() => completed([{type: 'output_text', text: 'x'.repeat(4001)}]), /invalid design proposal/],
    [() => output({...move, distance: 0.51}), /outside/],
    [() => output({...move, wall: 'missing'}), /outside/],
    [() => output({...move, operation: 'remove-wall'}), /outside/],
    [() => new Response('provider error', {status: 429}), /HTTP 429/],
    [() => { throw new DOMException('Timed out', 'TimeoutError'); }, /timed out/]
  ];
  for (const [fetchImpl, expected] of cases) {
    await assert.rejects(() => proposeOpenAIWallMove(project(), 'Move a wall', {...config, fetchImpl}), expected);
  }
  await assert.rejects(() => proposeOpenAIWallMove(project(), 'Move a wall', {
    ...config, apiKey: '', fetchImpl: () => assert.fail('Unexpected provider request')
  }), /Configure/);
});

test('operator CLI emits a reviewable proposal and leaves the input file intact', async t => {
  const temp = await mkdtemp(join(tmpdir(), 'terratec-openai-'));
  t.after(() => rm(temp, {recursive: true, force: true}));
  const cli = fileURLToPath(new URL('../scripts/propose-openai-wall-move.mjs', import.meta.url));
  const projectPath = join(temp, 'project.json');
  const mock = join(temp, 'provider.mjs');
  const source = project();
  const original = JSON.stringify(source);
  await writeFile(projectPath, original);
  await writeFile(mock, `
    globalThis.fetch = async (_, options) => {
      if (options.headers.Authorization !== 'Bearer fixture-key') throw Error('Wrong credentials');
      const body = JSON.parse(options.body);
      if (body.model !== 'fixture-model') throw Error('Wrong model');
      const instruction = JSON.parse(body.input).instruction;
      return Response.json({status: 'completed', output: [{type: 'message', role: 'assistant',
        content: instruction === 'Decline' ? [{type: 'refusal', refusal: 'fixture'}] :
          [{type: 'output_text', text: ${JSON.stringify(JSON.stringify(move))}}]
      }]});
    };
  `);
  const run = (instruction, apiKey = 'fixture-key') => spawnSync(process.execPath, [
    '--import', mock, cli, projectPath, instruction
  ], {cwd: temp, encoding: 'utf8', env: {...process.env, NODE_OPTIONS: '',
    TERRATEC_OPENAI_API_KEY: apiKey, TERRATEC_OPENAI_MODEL: 'fixture-model'
  }});

  const result = run('Move the north wall outward');
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stderr, '');
  assert.ok(!result.stdout.includes('fixture-key'));
  const verified = await reviewDesignProposal(source, result.stdout);
  assert.equal(verified.commands[0].command.distance, 0.25);
  assert.equal(await readFile(projectPath, 'utf8'), original);

  const refusal = run('Decline');
  assert.equal(refusal.status, 1);
  assert.equal(refusal.stdout, '');
  assert.match(refusal.stderr, /declined/);
  const missingKey = run('Move a wall', '');
  assert.equal(missingKey.status, 1);
  assert.equal(missingKey.stdout, '');
  assert.match(missingKey.stderr, /Configure/);
  await writeFile(projectPath, ' '.repeat(65537));
  assert.match(run('Move a wall').stderr, /project size limit/);
});
