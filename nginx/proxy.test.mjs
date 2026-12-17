bbimport assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { test } from 'node:test'
import { randomBytes } from 'node:crypto'

const docker = (...args) => execFileSync('docker', args, { encoding: 'utf8' }).trim()

void test('Nginx refuses missing or unsafe tokens', () => {
  for (const token of ['', 'bad"token', 'bad\ntoken']) {
    assert.throws(() => execFileSync('docker', [
      'run', '--rm', '-e', `STRAPI_JETON=${token}`, 'tarpinfur-gateway:latest', 'nginx', '-t',
    ], { encoding: 'utf8', stdio: 'pipe' }), /Command failed/)
  }
})

void test('Nginx routes requests and injects the token only for event reads', async () => {
  const suffix = randomBytes(5).toString('hex')
  const network = `tarpinfur-proxy-test-${suffix}`
  const names = ['site', 'strapi', 'proxy'].map((name) => `${network}-${name}`)
  const mock = `require('http').createServer((req,res)=>{res.setHeader('content-type','application/json');res.end(JSON.stringify({service:process.env.SERVICE,path:req.url,authorization:req.headers.authorization}));}).listen(process.env.PORT,'0.0.0.0')`

  try {
    docker('network', 'create', network)
    for (const [index, alias, port] of [[0, 'app', '3000'], [1, 'strapi', '1337']]) {
      docker('run', '-d', '--name', names[index], '--network', network, '--network-alias', alias,
        '-e', `SERVICE=${alias}`, '-e', `PORT=${port}`, 'node:22-alpine', 'node', '-e', mock)
    }
    docker('run', '-d', '--name', names[2], '--network', network, '-p', '127.0.0.1::3000',
      '-e', 'STRAPI_JETON=test-token', '-e', 'NGINX_ENVSUBST_FILTER=^STRAPI_JETON$',
      'tarpinfur-gateway:latest')
    const port = docker('port', names[2], '3000/tcp').split(':').pop()
    const base = `http://127.0.0.1:${port}`
    let ready = false
    for (let i = 0; i < 100; i++) {
      try {
        const response = await fetch(`${base}/planning`)
        if (response.ok) { ready = true; break }
      } catch {
        // Wait for the container to start.
      }
      await new Promise((resolve) => setTimeout(resolve, 100))
    }
    assert.ok(ready, 'Nginx did not start')

    for (const [path, method, service, authorization, callerToken] of [
      ['/api/events?sort=Date:asc', 'GET', 'strapi', 'Bearer test-token', undefined],
      ['/api/events/abc?populate=Image', 'GET', 'strapi', 'Bearer test-token', 'Bearer caller'],
      ['/api/events', 'POST', 'strapi', undefined, undefined],
      ['/api/events', 'POST', 'strapi', 'Bearer caller', 'Bearer caller'],
      ['/api/events/abc/other', 'GET', 'strapi', undefined, undefined],
      ['/api/other', 'GET', 'strapi', undefined, undefined],
      ['/uploads/test.png', 'GET', 'strapi', undefined, undefined],
      ['/planning', 'GET', 'app', undefined, undefined],
    ]) {
      const headers = callerToken ? { authorization: callerToken } : {}
      const response = await fetch(base + path, { method, headers })
      assert.equal(response.status, 200, `${method} ${path}`)
      const body = await response.json()
      assert.equal(body.service, service)
      assert.equal(body.path, path)
      assert.equal(body.authorization, authorization)
    }
  } finally {
    for (const name of names) {
      try { docker('rm', '-f', name) } catch { /* Container was not created. */ }
    }
    try { docker('network', 'rm', network) } catch { /* Network was not created. */ }
  }
})
