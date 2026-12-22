// Сборка без зависимостей: public + src → dist
import { cpSync, rmSync, mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('..', import.meta.url));
rmSync(root + 'dist', { recursive: true, force: true });
mkdirSync(root + 'dist');
cpSync(root + 'public', root + 'dist', { recursive: true });
cpSync(root + 'src', root + 'dist', { recursive: true });
writeFileSync(root + 'dist/.nojekyll', '');
