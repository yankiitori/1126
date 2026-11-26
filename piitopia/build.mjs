import { cp, mkdir, rm } from 'node:fs/promises';
await rm('dist', { recursive: true, force: true });
await mkdir('dist', { recursive: true });
for (const file of ['index.html', 'style.css', 'main.js', 'color.js', 'customize.js', 'editor.js', 'material.js', 'assets']) {
  await cp(file, `dist/${file}`, { recursive: true });
}
console.log('PIITOPIA built in dist/');
