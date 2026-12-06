import { cp, mkdir, rm, stat } from 'node:fs/promises';
import { resolve } from 'node:path';
const root = resolve(import.meta.dirname, '..');
const source = resolve(root, 'site');
await stat(resolve(source, 'index.html'));
await rm(resolve(root, 'dist'), { recursive: true, force: true });
await mkdir(resolve(root, 'dist'), { recursive: true });
await cp(source, resolve(root, 'dist'), { recursive: true });
console.log('Build concluído. Publique a pasta dist. Nenhum dado bruto foi incluído.');
