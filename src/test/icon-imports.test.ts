import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { iconFiles, importIconsByFile } from '@/build/icon-imports-plugin';

const files = iconFiles(readFileSync('node_modules/lucide-react/dist/esm/lucide-react.js', 'utf8'));

it('finds the file of every icon name, old names too', () => {
  expect(files.size).toBeGreaterThan(3000);
  expect(files.get('Play')).toBe('play');
  expect(files.get('AlertCircle')).toBe(files.get('CircleAlert'));
});

it('imports each icon from its own file and leaves the rest alone', () => {
  expect(importIconsByFile('import { Play, X as Close, createLucideIcon } from "lucide-react";\nrun(Play);', files)).toBe(
    'import Play from "lucide-react/dist/esm/icons/play.js";import Close from "lucide-react/dist/esm/icons/x.js";import { createLucideIcon } from "lucide-react";\nrun(Play);',
  );
  expect(importIconsByFile('import { createLucideIcon } from "lucide-react";', files)).toBeNull();
  expect(importIconsByFile('import { Play } from "./icons";', files)).toBeNull();
});
