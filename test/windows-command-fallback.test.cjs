'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const loadTs = require('./load-ts.cjs');

const { resolveCommand, resolveCommands, windowsFallbackCandidates } = loadTs('src/main/shellEnv.ts');
const { PtyManager } = loadTs('src/main/pty.ts');

const WINDOWS_ENV = {
  APPDATA: 'C:\\Users\\Tester\\AppData\\Roaming',
  LOCALAPPDATA: 'C:\\Users\\Tester\\AppData\\Local',
  USERPROFILE: 'C:\\Users\\Tester'
};

function genericCandidates(command, env = WINDOWS_ENV) {
  const appData = env.APPDATA ?? '';
  const localAppData = env.LOCALAPPDATA ?? '';
  const home = env.USERPROFILE ?? env.HOME ?? '';
  return [
    `${appData}\\npm\\${command}.cmd`,
    `${appData}\\npm\\${command}`,
    `${localAppData}\\Programs\\claude\\${command}.exe`,
    `${home}\\.claude\\local\\${command}.cmd`,
    `${home}\\.claude\\local\\${command}`
  ];
}

test('agy adds its official LOCALAPPDATA location after existing fallbacks', () => {
  assert.deepEqual(windowsFallbackCandidates('agy', WINDOWS_ENV), [
    ...genericCandidates('agy'),
    'C:\\Users\\Tester\\AppData\\Local\\agy\\bin\\agy.exe'
  ]);
});

test('Antigravity fallback lookup normalizes command case and an exe suffix', () => {
  for (const command of ['AGY', 'agy.exe', 'AGY.EXE']) {
    assert.equal(
      windowsFallbackCandidates(command, WINDOWS_ENV).at(-1),
      'C:\\Users\\Tester\\AppData\\Local\\agy\\bin\\agy.exe',
      command
    );
  }
});

test('fallbacks do not map agy to the unverified antigravity.cmd launcher', () => {
  assert.ok(
    windowsFallbackCandidates('agy', WINDOWS_ENV).every((candidate) => !candidate.endsWith('antigravity.cmd'))
  );
});

test('Codex and OpenCode retain the existing generic fallback order', () => {
  for (const command of ['codex', 'opencode']) {
    assert.deepEqual(windowsFallbackCandidates(command, WINDOWS_ENV), genericCandidates(command));
  }
});

test('Codex official VS Code native install resolves without PATH and chooses the newest verified extension', { skip: process.platform !== 'win32' }, async t => {
  const profile=fs.mkdtempSync(path.join(os.tmpdir(),'codex-discovery-'));
  const previous=Object.fromEntries(['USERPROFILE','PATH'].map(k=>[k,process.env[k]]));
  t.after(()=>{for(const [k,v] of Object.entries(previous))v===undefined?delete process.env[k]:process.env[k]=v;fs.rmSync(profile,{recursive:true,force:true});});
  const install=(version,publisher='openai')=>{const folder=path.join(profile,'.vscode/extensions/openai.chatgpt-'+version);fs.mkdirSync(path.join(folder,'bin/windows-x86_64'),{recursive:true});fs.writeFileSync(path.join(folder,'package.json'),JSON.stringify({name:'chatgpt',publisher,version}));const exe=path.join(folder,'bin/windows-x86_64/codex.exe');fs.writeFileSync(exe,'');return exe;};
  install('1.9.0');const expected=install('1.10.0');install('99.0.0','unknown');process.env.USERPROFILE=profile;process.env.PATH=path.join(process.env.SystemRoot??'C:\\Windows','System32');
  assert.equal(resolveCommand('codex'),expected);assert.equal((await resolveCommands(['codex'])).get('codex'),expected);assert.equal(new PtyManager().commandPath('codex'),expected);
});

test('Claude finds its native installer directory after the existing fallbacks', () => {
  for (const command of ['claude', 'CLAUDE', 'claude.exe', 'CLAUDE.EXE']) {
    assert.deepEqual(windowsFallbackCandidates(command, WINDOWS_ENV), [
      ...genericCandidates(command),
      'C:\\Users\\Tester\\.local\\bin\\claude.exe'
    ]);
  }
});

test('Claude native fallback requires an absolute user profile', () => {
  for (const userProfile of [undefined, '', 'relative-profile', '\\Users\\Tester', '/c/Users/Tester']) {
    const env = { ...WINDOWS_ENV, USERPROFILE: userProfile };
    assert.deepEqual(windowsFallbackCandidates('claude', env), genericCandidates('claude', env));
  }
});

test('Claude native fallback keeps spaces and Unicode in the user profile', () => {
  for (const userProfile of ['C:\\Users\\Test User', 'C:\\Users\\使用者', '\\\\server\\share\\Profile']) {
    assert.equal(
      windowsFallbackCandidates('claude', { ...WINDOWS_ENV, USERPROFILE: userProfile }).at(-1),
      path.win32.join(userProfile, '.local', 'bin', 'claude.exe')
    );
  }
});

test('Claude native install resolves for detection and PTY launch without PATH', { skip: process.platform !== 'win32' }, async (t) => {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'munder-claude-native-'));
  const executable = path.join(profile, '.local', 'bin', 'claude.exe');
  const previous = Object.fromEntries(['USERPROFILE', 'APPDATA', 'LOCALAPPDATA', 'PATH'].map((key) => [key, process.env[key]]));
  t.after(() => {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
    fs.rmSync(profile, { recursive: true, force: true });
  });
  fs.mkdirSync(path.dirname(executable), { recursive: true });
  fs.writeFileSync(executable, '');
  process.env.USERPROFILE = profile;
  process.env.APPDATA = path.join(profile, 'AppData', 'Roaming');
  process.env.LOCALAPPDATA = path.join(profile, 'AppData', 'Local');
  process.env.PATH = path.join(process.env.SystemRoot ?? 'C:\\Windows', 'System32');

  assert.equal(resolveCommand('claude'), executable);
  assert.equal((await resolveCommands(['claude'])).get('claude'), executable);
  assert.equal(new PtyManager().commandPath('claude'), executable);
});

test('missing or invalid LOCALAPPDATA does not add an Antigravity candidate', () => {
  for (const localAppData of [
    undefined,
    '',
    'relative-path',
    '\\Users\\Tester\\AppData\\Local',
    '/c/Users/Tester/AppData/Local'
  ]) {
    const env = { ...WINDOWS_ENV, LOCALAPPDATA: localAppData };
    assert.deepEqual(windowsFallbackCandidates('agy', env), genericCandidates('agy', env));
  }
});

test('Antigravity fallback preserves spaces and Unicode in LOCALAPPDATA', () => {
  for (const localAppData of [
    'C:\\Users\\Test User\\AppData\\Local',
    'C:\\使用者\\測試\\AppData\\Local',
    '\\\\server\\share\\Profile'
  ]) {
    const candidates = windowsFallbackCandidates('agy', { ...WINDOWS_ENV, LOCALAPPDATA: localAppData });
    assert.equal(candidates.at(-1), path.win32.join(localAppData, 'agy', 'bin', 'agy.exe'));
  }
});

test('resolveCommand finds agy in its Windows LOCALAPPDATA install location', { skip: process.platform !== 'win32' }, (t) => {
  const localAppData = fs.mkdtempSync(path.join(os.tmpdir(), 'munder-agy-'));
  const executable = path.join(localAppData, 'agy', 'bin', 'agy.exe');
  const previousLocalAppData = process.env.LOCALAPPDATA;
  const previousPath = process.env.PATH;

  t.after(() => {
    if (previousLocalAppData === undefined) delete process.env.LOCALAPPDATA;
    else process.env.LOCALAPPDATA = previousLocalAppData;
    if (previousPath === undefined) delete process.env.PATH;
    else process.env.PATH = previousPath;
    fs.rmSync(localAppData, { recursive: true, force: true });
  });

  fs.mkdirSync(path.dirname(executable), { recursive: true });
  fs.writeFileSync(executable, '');
  process.env.LOCALAPPDATA = localAppData;
  process.env.PATH = path.join(process.env.SystemRoot ?? 'C:\\Windows', 'System32');

  assert.equal(resolveCommand('agy'), executable);
  assert.equal(new PtyManager().commandPath('agy'), executable);
});
