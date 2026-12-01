import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const output = execSync('pnpm exec turbo ls --output=json --filter="./apps/*"').toString();
const { packages } = JSON.parse(output);

const matrix = packages.items
  .map((pkg) => {
    const pkgJson = JSON.parse(fs.readFileSync(path.join(pkg.path, 'package.json'), 'utf8'));
    return { service: pkg.name, dockerfile: pkgJson.dockerfile, version: pkgJson.version };
  })
  .filter((item) => item.dockerfile);

console.log(JSON.stringify(matrix));
