import { createServer } from 'node:http';
import { writeFileSync, appendFileSync } from 'node:fs';
createServer((q, s) => { const c = []; q.on('data', d => c.push(d)); q.on('end', () => { const b = Buffer.concat(c); if (q.url === '/film') writeFileSync('out/film.mp4', b); else { console.log(b.toString()); appendFileSync('out/log.txt', b + '\n'); } if (q.url === '/done') writeFileSync('out/done', b); s.end(); }); }).listen(5200);
