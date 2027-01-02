/**
 * Writes the copies of shared/fleetClasses.json that deploy to other repositories.
 * Run `npm run generate` after editing the class file; tests/generated.test.ts fails on drift.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));

export function generatedCopies(): Record<string, string> {
  const json = JSON.stringify(JSON.parse(readFileSync(`${root}shared/fleetClasses.json`, 'utf8')), null, 2);
  if (json.includes("'''") || json.includes('\\')) {
    throw new Error("fleetClasses.json must not contain backslashes or ''' (the Python copy is a raw string).");
  }
  const note = 'Generated from shared/fleetClasses.json by `npm run generate`. Do not edit.';
  return {
    'foundry/functions/src/fleetClasses.ts': `// ${note}\nexport const FLEET = ${json} as const;\n`,
    'foundry/transforms/fleet_classes.py': `# ${note}\nimport json\n\nFLEET = json.loads(r'''\n${json}\n''')\n`,
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  for (const [path, text] of Object.entries(generatedCopies())) {
    writeFileSync(root + path, text);
    console.log(`Wrote ${path}`);
  }
}
