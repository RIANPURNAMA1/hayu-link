// Server MariaDB sekali pakai untuk uji beban: folder data, port, dan memorinya terpisah dari MySQL yang sedang dipakai.
import { spawn } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { connect } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';

const windows = process.platform === 'win32';
const binary = (name) => path.join(process.env.MYSQL_BIN_DIR || '', name);
const listening = (port) =>
  new Promise((resolve) => {
    const socket = connect({ port, host: '127.0.0.1' }, () => (socket.destroy(), resolve(true)));
    socket.on('error', () => resolve(false));
  });

export async function startTemporaryDatabase(port) {
  if (await listening(port)) throw new Error(`Port ${port} sedang dipakai.`);
  const directory = await mkdtemp(path.join(tmpdir(), 'hayuk-uji-'));
  const datadir = path.join(directory, 'data');
  let server;
  const stop = async () => {
    if (server && server.exitCode === null && server.signalCode === null) {
      await new Promise((resolve) => (server.once('close', resolve), server.kill()));
    }
    await rm(directory, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 });
  };
  try {
    const args = windows ? [`--datadir=${datadir}`, '--silent'] : ['--no-defaults', `--datadir=${datadir}`, '--auth-root-authentication-method=normal'];
    await new Promise((resolve, reject) =>
      spawn(binary('mariadb-install-db'), args, { stdio: ['ignore', 'ignore', 'inherit'] })
        .on('error', (err) => reject(new Error(`mariadb-install-db tidak bisa dijalankan: ${err.message}`)))
        .on('close', (code) => (code ? reject(new Error(`mariadb-install-db berhenti dengan kode ${code}.`)) : resolve())),
    );
    let log = '';
    let failed = false;
    server = spawn(
      binary('mariadbd'),
      ['--no-defaults', `--datadir=${datadir}`, `--port=${port}`, '--bind-address=127.0.0.1', ...(windows ? ['--console'] : [`--socket=${directory}/s.sock`]),
        '--innodb-buffer-pool-size=512M', '--innodb-log-file-size=256M', '--innodb-flush-log-at-trx-commit=1', '--character-set-server=utf8mb4'],
      { stdio: ['ignore', 'ignore', 'pipe'] },
    );
    server.stderr.on('data', (d) => (log = (log + d).slice(-2000)));
    server.on('error', (err) => ((failed = true), (log += err.message)));
    for (let i = 0; !(await listening(port)); i++) {
      if (failed || server.exitCode !== null || i > 150) throw new Error(`MariaDB sementara tidak menyala:\n${log}`);
      await sleep(200);
    }
    return { url: `mysql://root@127.0.0.1:${port}/`, stop };
  } catch (err) {
    await stop();
    throw err;
  }
}
