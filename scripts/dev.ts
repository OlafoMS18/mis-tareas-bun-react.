import { join } from 'node:path';

const projectRoot = join(import.meta.dir, '..');

const children = [
  Bun.spawn([process.execPath, '--watch', 'server.ts'], {
    cwd: projectRoot,
    stdin: 'inherit',
    stdout: 'inherit',
    stderr: 'inherit',
  }),
  Bun.spawn([process.execPath, 'run', '--no-orphans', 'dev'], {
    cwd: projectRoot,
    stdin: 'inherit',
    stdout: 'inherit',
    stderr: 'inherit',
  }),
];

let shuttingDown = false;

async function shutdown(exitCode = 0) {
  if (shuttingDown) {
    return;
  }
  shuttingDown = true;

  for (const child of children) {
    try {
      if (child.exitCode === null) {
        child.kill();
      }
    } catch {
      // El proceso ya pudo haber terminado.
    }
  }

  await Promise.allSettled(children.map((child) => child.exited));
  process.exit(exitCode);
}

process.on('SIGINT', () => {
  void shutdown(0);
});

process.on('SIGTERM', () => {
  void shutdown(0);
});

const firstExit = await Promise.race(
  children.map(async (child) => ({ child, code: await child.exited })),
);

if (!shuttingDown) {
  console.error(
    `[dev] Un proceso finalizó con código ${firstExit.code}. Cerrando el entorno de desarrollo…`,
  );
  await shutdown(firstExit.code || 1);
}
