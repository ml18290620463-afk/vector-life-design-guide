// Run against an isolated production installation. No real model or diary data.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { setTimeout as delay } from 'node:timers/promises';
import { randomUUID } from 'node:crypto';
const port = process.env.TEST_PORT || '3891';
const origin = 'http://127.0.0.1:' + port;
const route = origin + '/api/v1/avatar/growth-preview';
for (const token of ['', randomUUID()]) {
  const server = spawn(process.execPath, ['server.mjs'], {
    cwd: process.argv[2],
    env: {
      NODE_ENV: 'production',
      HOST: '127.0.0.1',
      PORT: port,
      AI_ACCESS_TOKEN: token,
      AI_RATE_LIMIT_MAX: '1',
    },
    stdio: 'inherit',
  });
  const finished = once(server, 'exit');
  try {
    for (let i = 0; i < 100; i++) {
      assert.equal(server.exitCode, null);
      if (
        await fetch(origin + '/api/health').then(
          (r) => r.ok,
          () => false,
        )
      )
        break;
      await delay(100);
    }
    assert.equal(server.exitCode, null);
    assert.equal((await fetch(origin + '/api/health')).status, 200);
    assert.match(await (await fetch(origin)).text(), /<html/i);
    const post = async (credential, expected) => {
      const headers = { 'content-type': 'application/json', origin };
      if (credential) headers.authorization = 'Bearer ' + credential;
      const response = await fetch(route, { method: 'POST', headers, body: '{}' });
      assert.equal(response.status, expected);
    };
    await post('', token ? 401 : 503);
    if (token) {
      await post(randomUUID(), 401);
      await post(token, 400);
      await post(token, 429);
    }
    console.log(
      token
        ? 'PASS authenticated validation and rate limiting'
        : 'PASS unconfigured proxy disabled',
    );
  } finally {
    server.kill();
    await finished;
  }
}
