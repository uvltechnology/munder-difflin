// Process-local runner; no PowerShell policy, registry or global PATH changes.
const fs = require('node:fs');
const path = require('node:path');
const {spawn} = require('node:child_process');
const root = __dirname;
let config;
try { config = JSON.parse(fs.readFileSync(path.join(root, 'toolchain.json'), 'utf8').replace(/^\uFEFF/, '')); }
catch { console.error('Video toolchain.json is missing or unreadable beside this runner.'); process.exit(2); }
const bin = config.ffmpeg.directory;
const whisper = path.join(root, 'runtime', 'whisper-cpp-v1.8.2', 'Release');
const python = path.join(root, config.python.venv, 'Scripts', 'python.exe');
const executables = {
  python,
  ffmpeg: path.join(bin, 'ffmpeg.exe'),
  ffprobe: path.join(bin, 'ffprobe.exe'),
  'whisper-cli': path.join(whisper, 'whisper-cli.exe'),
  node: process.execPath,
};
const name = process.argv[2];
if (!Object.hasOwn(executables, name)) {
  console.error('Usage: node environment.cjs <python|ffmpeg|ffprobe|whisper-cli|node> [arguments...]');
  process.exit(2);
}
const env = {...process.env, LOGICA_VIDEO_ROOT: root, LOGICA_VIDEO_PYTHON: python, PYTHONUTF8: '1'};
for (const key of Object.keys(env)) if (key.toLowerCase() === 'path') delete env[key];
env.PATH = [bin, whisper, process.env.PATH || process.env.Path || ''].join(path.delimiter);
const child = spawn(executables[name], process.argv.slice(3), {env, stdio:'inherit', shell:false, windowsHide:true});
child.on('error', (error) => { console.error(`Video tool could not start: ${error.code || 'unknown error'}`); process.exitCode = 1; });
child.on('exit', (code) => { process.exitCode = code === null ? 1 : code; });
