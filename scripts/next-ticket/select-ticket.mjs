#!/usr/bin/env node

import fs from 'node:fs';
import path from 'node:path';
import { run, gh, ghJson, log, printResult, sleepSync } from './lib.mjs';
import { blockedByRefs } from '../lib/blockedBy.mjs';

const args = process.argv.slice(2).filter((a) => a !== '--dry-run');
const dryRun = process.argv.includes('--dry-run');
const override = args[0] ? Number(args[0]) : null;

const gitCommonDir = run('git', ['rev-parse', '--git-common-dir']).trim();
const lockDir = path.join(gitCommonDir, 'next-ticket.lock');

function acquireLock() {
  let attempt = 1;
  while (attempt <= 12) {
    try {
      fs.mkdirSync(lockDir);
      fs.writeFileSync(path.join(lockDir, 'owner'), String(Math.floor(Date.now() / 1000)));
      return true;
    } catch (err) {
      if (err.code !== 'EEXIST') throw err;
      let ownerTs = 0;
      try {
        ownerTs = Number(fs.readFileSync(path.join(lockDir, 'owner'), 'utf8').trim());
      } catch {}
      const ageSec = Math.floor(Date.now() / 1000) - ownerTs;
      if (ageSec > 90) {
        log(`stale lock (${ageSec}s old), reclaiming`);
        fs.rmSync(lockDir, { recursive: true, force: true });
        continue;
      }
      log(`lock held, waiting (attempt ${attempt}/12)`);
      sleepSync(10_000);
      attempt++;
    }
  }
  return false;
}

function releaseLock() {
  try {
    fs.rmSync(lockDir, { recursive: true, force: true });
  } catch {}
}

function slugify(title) {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 50);
}

function isUnblocked(issue) {
  if (issue.assignees && issue.assignees.length > 0) return false;
  if ((issue.labels || []).some((l) => l.name === 'in-progress')) return false;
  const refs = blockedByRefs(issue.body);
  for (const n of refs) {
    let state;
    try {
      state = String(ghJson(['api', `repos/{owner}/{repo}/issues/${n}`]).state).toUpperCase();
    } catch {
      return false;
    }
    if (state !== 'CLOSED') return false;
  }
  return true;
}

if (!acquireLock()) {
  printResult({ status: 'lock-timeout' });
  process.exit(0);
}

function selectUnderLock() {
  const currentUser = ghJson(['api', 'user']).login;
  const openIssues = ghJson([
    'issue',
    'list',
    '--state',
    'open',
    '--limit',
    '1000',
    '--json',
    'number,title,body,assignees,labels,author',
  ]);
  if (openIssues.length >= 1000) log('1000 open issues listed; older tickets may be missed');
  const issues = openIssues
    .filter((issue) => issue.labels.some((l) => l.name === 'ready-for-agent'))
    .sort((a, b) => a.number - b.number);

  const isOwnTicket = (issue) => issue.author?.login === currentUser;

  let picked = null;
  if (override) {
    const issue = issues.find((i) => i.number === override);
    if (!issue) return { status: 'override-unavailable', reason: 'not-found' };
    if (!isOwnTicket(issue)) return { status: 'override-unavailable', reason: 'not-own-ticket' };
    if (issue.assignees?.length > 0 || issue.labels.some((l) => l.name === 'in-progress')) {
      return { status: 'override-unavailable', reason: 'assigned-or-in-progress' };
    }
    if (!isUnblocked(issue)) return { status: 'override-unavailable', reason: 'blocked' };
    picked = issue;
  } else {
    picked = issues.find((issue) => isOwnTicket(issue) && isUnblocked(issue)) ?? null;
  }

  if (!picked) return { status: 'no-ticket' };

  if (!dryRun) {
    gh([
      'issue',
      'edit',
      String(picked.number),
      '--add-assignee',
      '@me',
      '--add-label',
      'in-progress',
    ]);
  } else {
    log(`dry-run: would claim #${picked.number}`);
  }
  return {
    status: dryRun ? 'would-claim' : 'claimed',
    number: picked.number,
    title: picked.title,
    slug: slugify(picked.title),
  };
}

let result;
try {
  result = selectUnderLock();
} finally {
  releaseLock();
}
printResult(result);
