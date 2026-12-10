#!/usr/bin/env node
// Keeps this skill the same in every project that has it.
//
//   node sync.mjs <other-project>          lists the files that differ from the other project's copy
//   node sync.mjs <other-project> --push   copies this copy over the other one
//
// The skill folder is compared whole: SKILL.md, scripts/ and references/. What differs between
// projects belongs in each project's eurostat-extract.project.md, next to the skill's folder, which
// is never copied. A project keeps its skills in .agents/skills or .claude/skills.
// Exits with 1 when the copies differ, so it can run as a check.

import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, unlinkSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const SKILL = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SKILL_DIRS = [join('.agents', 'skills'), join('.claude', 'skills')];
const NAME = 'eurostat-extract';
const PROJECT_FILE = `${NAME}.project.md`;

function files(root) {
  if (!existsSync(root)) return [];
  return readdirSync(root).flatMap((name) => {
    const path = join(root, name);
    return statSync(path).isDirectory() ? files(path) : [path];
  });
}

const [target, flag] = process.argv.slice(2);
if (!target) {
  console.error('Usage: node sync.mjs <other-project> [--push]');
  process.exit(2);
}

const skills = SKILL_DIRS.map((dir) => join(resolve(target), dir)).find((dir) => existsSync(dir)) ?? join(resolve(target), SKILL_DIRS[0]);
const other = join(skills, NAME);
if (resolve(other) === SKILL) {
  console.error('That is this project.');
  process.exit(2);
}

const here = new Set(files(SKILL).map((path) => relative(SKILL, path)));
const there = new Set(files(other).map((path) => relative(other, path)));
const changed = [...here].filter((path) => there.has(path) && !readFileSync(join(SKILL, path)).equals(readFileSync(join(other, path))));
const missing = [...here].filter((path) => !there.has(path));
const extra = [...there].filter((path) => !here.has(path));

if (!existsSync(join(skills, PROJECT_FILE))) console.log(`note: ${target} has no ${relative(resolve(target), join(skills, PROJECT_FILE))}`);

if (flag === '--push') {
  for (const path of [...changed, ...missing]) {
    mkdirSync(dirname(join(other, path)), { recursive: true });
    copyFileSync(join(SKILL, path), join(other, path));
  }
  for (const path of extra) unlinkSync(join(other, path));
  console.log(`pushed to ${other}: ${changed.length} changed, ${missing.length} added, ${extra.length} removed`);
  process.exit(0);
}

for (const path of changed) console.log(`differs  ${path}`);
for (const path of missing) console.log(`missing  ${path}   (only here)`);
for (const path of extra) console.log(`extra    ${path}   (only there)`);
if (changed.length + missing.length + extra.length === 0) console.log(`in sync with ${other}`);
process.exit(changed.length + missing.length + extra.length ? 1 : 0);
