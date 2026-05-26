const { spawn } = require('child_process');
const path = require('path');

function run(cmd, args, cwd, color) {
  const prefix = color === 'blue' ? '\x1b[34m[server]\x1b[0m' : '\x1b[32m[client]\x1b[0m';
  const proc = spawn(cmd, args, { cwd, shell: true, env: process.env });
  proc.stdout.on('data', d => process.stdout.write(`${prefix} ${d}`));
  proc.stderr.on('data', d => process.stderr.write(`${prefix} ${d}`));
  proc.on('exit', code => { if (code !== null) process.exit(code); });
  return proc;
}

const root = path.join(__dirname, '..');
run('npm', ['run', 'dev'], path.join(root, 'server'), 'blue');
run('npm', ['run', 'dev'], path.join(root, 'client'), 'green');

process.on('SIGINT', () => process.exit(0));
