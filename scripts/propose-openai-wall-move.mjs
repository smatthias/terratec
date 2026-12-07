import {constants} from 'node:fs';
import {open} from 'node:fs/promises';
import {MAX_PROJECT_BYTES, parseProjectJson} from '../shared/project-json.mjs';
import {proposeOpenAIWallMove} from '../server/openai-design-proposal.mjs';

const usage = 'node scripts/propose-openai-wall-move.mjs PROJECT.json "WALL MOVE INSTRUCTION"';

async function readProject(path) {
  const file = await open(path, constants.O_RDONLY | constants.O_NONBLOCK);
  try {
    const stat = await file.stat();
    const {size} = stat;
    if (!stat.isFile() || size > MAX_PROJECT_BYTES) {
      throw Error('Project must be a regular file within the project size limit');
    }
    const data = Buffer.alloc(size + 1);
    let offset = 0;
    while (offset < data.length) {
      const {bytesRead} = await file.read(data, offset, data.length - offset, offset);
      if (!bytesRead) break;
      offset += bytesRead;
    }
    if (offset !== size) throw Error('Project file changed size while reading');
    return parseProjectJson(data.subarray(0, offset).toString('utf8'));
  } finally {
    await file.close();
  }
}

try {
  const [projectPath, instruction, ...extra] = process.argv.slice(2);
  if (projectPath === '--help' && instruction === undefined) {
    console.log(usage);
  } else {
    if (!projectPath || !instruction?.trim() || extra.length) {
      process.exitCode = 2;
      throw Error('Usage: ' + usage);
    }
    const proposal = await proposeOpenAIWallMove(await readProject(projectPath), instruction, {
      apiKey: process.env.TERRATEC_OPENAI_API_KEY,
      model: process.env.TERRATEC_OPENAI_MODEL
    });
    process.stdout.write(proposal);
  }
} catch (error) {
  console.error(error.message);
  process.exitCode ??= 1;
}
