// Run after docker compose build. All writes target a disposable, isolated MySQL instance.
import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { setTimeout as wait } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'

const network = 'mshd-test-' + randomUUID()
const containers = []
const password = randomUUID()
const roles = ['admin', 'coder', 'reader', 'decision', 'reporter', 'analyst']
const clients = {}
const example = '632626200206202105220204001010302001'
const event = example.slice(0, 26)
const endpoint = '/disaster-data'
let mysql, backend, proxy, base

function docker(...args) {
  return execFileSync('docker', args, { encoding: 'utf8', timeout: 60000, stdio: 'pipe' }).trim()
}

function start(...args) {
  const id = docker('run', '--rm', '-d', '--network', network, ...args)
  containers.unshift(id)
  return id
}

function sql(query) {
  return docker('exec', '-e', 'MYSQL_PWD=' + password, mysql, 'mysql', '--host=127.0.0.1', '-utester',
    '--default-character-set=utf8mb4', '-BN', 'mshd_test', '-e', query)
}

async function ready(check) {
  for (let i = 0; i < 90; i++) {
    try { if (await check()) return } catch { /* waiting for service startup */ }
    await wait(500)
  }
  throw new Error('Service did not become ready')
}

async function login(role) {
  let cookie = ''
  let token
  async function request(path, options = {}) {
    const headers = { cookie, ...options.headers }
    if (token && options.method) headers[token.headerName] = token.token
    const res = await fetch(base + path, { ...options, headers, redirect: 'manual' })
    const set = res.headers.get('set-cookie')
    if (set) cookie = set.split(';')[0]
    return res
  }
  token = await (await request('/csrf')).json()
  const body = new URLSearchParams({ username: role, password: password + role })
  const user = await json(await request('/login', { method: 'POST', body }))
  assert.equal(user.role, role.toUpperCase())
  token = await (await request('/csrf')).json()
  return request
}

async function json(response, status = 200) {
  const body = await response.text()
  assert.equal(response.status, status, body.slice(0, 300))
  return JSON.parse(body)
}

async function sessions() {
  await ready(async () => (await (await fetch(base + '/health')).json()).database === 'UP')
  await ready(() => sql('SELECT COUNT(*) FROM app_user') === '6')
  for (const role of roles) clients[role] = await login(role)
}

before(async () => {
  docker('network', 'create', network)
  mysql = start('--network-alias', 'mysql', '-e', 'MYSQL_RANDOM_ROOT_PASSWORD=yes',
    '-e', 'MYSQL_USER=tester', '-e', 'MYSQL_PASSWORD=' + password, '-e', 'MYSQL_DATABASE=mshd_test',
    'mysql:8.4', '--character-set-server=utf8mb4', '--collation-server=utf8mb4_0900_ai_ci')
  await ready(() => sql('SELECT 1') === '1')
  backend = start('--network-alias', 'backend', '-e', 'TZ=Asia/Shanghai',
    '-e', 'SPRING_DATASOURCE_URL=jdbc:mysql://mysql:3306/mshd_test?serverTimezone=Asia/Shanghai&useSSL=false&allowPublicKeyRetrieval=true',
    '-e', 'SPRING_DATASOURCE_USERNAME=tester', '-e', 'SPRING_DATASOURCE_PASSWORD=' + password,
    ...roles.flatMap(role => ['-e', 'MSHD_PASSWORD_' + role.toUpperCase() + '=' + password + role]),
    'mshd-backend:dev')
  proxy = start('-p', '127.0.0.1::80', 'mshd-frontend:dev')
  base = 'http://' + docker('port', proxy, '80/tcp') + '/api'
  await sessions()
})

after(() => {
  for (const id of containers) {
    if (docker('ps', '-q', '--filter', 'id=' + id)) docker('stop', '-t', '5', id)
  }
  docker('network', 'rm', network)
})

function submit(fields, files = []) {
  const body = new FormData()
  for (const [key, value] of Object.entries(fields)) body.append(key, value)
  for (const [name, bytes] of files) body.append('file', new Blob([bytes]), name)
  return clients.reporter(endpoint, { method: 'POST', body })
}

function put(client, path, data) {
  return client(path, { method: 'PUT', body: JSON.stringify(data), headers: { 'Content-Type': 'application/json' } })
}

test('U1/U4 R1 R2 R4 R6 R7: course example, validation, concurrent insert and decode', async () => {
  const data = { code: example, content: '500平方米', collectedAt: '2021-05-22T03:00:00+08:00' }
  for (const input of [
    { ...data, content: '  ' }, { ...data, code: example.slice(1) },
    { ...data, code: event + '9990302001' }, { ...data, code: event + '1010302005' },
    { ...data, collectedAt: 'not-a-date' }
  ]) await json(await submit(input), 400)
  const race = await Promise.all(Array.from({ length: 6 }, () => submit(data)))
  assert.deepEqual(race.map(r => r.status).sort(), [201, 409, 409, 409, 409, 409])
  await json(await submit({ ...data, content: '新内容' }), 409)
  const result = await json(await clients.analyst(endpoint + '/' + example))
  assert.equal(result.region.name, '青海省')
  assert.equal(result.source.name, '后方地震应急指挥部')
  assert.equal(result.subtype.name, '砖木')
  assert.equal(result.indicator.name, '一般损坏面积')
  assert.equal(result.content, data.content)
  assert.equal(result.occurredAt, '2021-05-22T02:04:00+08:00')
  assert.equal(result.collectedAt, data.collectedAt)
  await json(await clients.reader(endpoint + '/' + event + '1010302002'), 404)
  await json(await clients.reader(endpoint + '?size=101'), 400)
  await json(await clients.reader(endpoint + '?region=123'), 400)
})

const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64')
const photo = event + '1011302001'
const filePath = endpoint + '/' + photo + '/file'

test('U5/U9 R3 R5 N2: rollback, file detection, request limits and binary download', async () => {
  const file = [photo + '.png', png]
  for (const [fields, files] of [
    [{ code: photo }, []], [{ content: '混传' }, [file]], [{ code: example }, [file]], [{}, [file, file]],
    [{}, [[photo + '.png', 'invalid']]], [{}, [[photo + '.mp3', png]]], [{}, [[photo + '.png', '']]]
  ]) await json(await submit(fields, files), 400)
  for (const mb of [10, 11]) {
    await json(await submit({}, [[photo + '.png', Buffer.alloc(mb * 1024 * 1024 + 1)]]), 413)
  }
  sql("ALTER TABLE attachment ADD CONSTRAINT test_failure CHECK (extension <> 'png')")
  try {
    await json(await submit({}, [file]), 500)
    await json(await clients.reader(endpoint + '/' + photo), 404)
  } finally {
    sql('ALTER TABLE attachment DROP CHECK test_failure')
  }
  await json(await submit({}, [file]), 201)
  const download = await clients.reader(filePath)
  assert.equal(download.headers.get('content-type'), 'image/png')
  assert.deepEqual(Buffer.from(await download.arrayBuffer()), png)
})

test('U2/U7/U8 N4: dictionary update, disabling and drill-down', async () => {
  for (const [kind, count] of Object.entries({ source: 17, carrier: 5, subtype: 23, indicator: 16 })) {
    assert.equal((await json(await clients.reporter('/dictionaries/' + kind))).length, count)
  }
  const source = { name: '新增数据源', enabled: true }
  await json(await put(clients.coder, '/dictionaries/source/401', source))
  await json(await put(clients.coder, '/dictionaries/indicator/5004', { name: '受影响道路', enabled: true }))
  const rows = ['4010504002', '4010504004'].map(suffix => ({ code: event + suffix, content: '示例' }))
  const responses = await Promise.all(rows.map(row => submit(row)))
  for (const response of responses) await json(response, 201)
  const filter = '?eventCode=' + event + '&category=5&source=401&carrier=0&region=63'
  const stats = await json(await clients.decision('/statistics' + filter))
  const page = await json(await clients.analyst(endpoint + filter + '&size=1&page=2'))
  assert.equal(stats.total, 2)
  assert.equal(page.total, stats.categories[0].count)
  assert.equal(stats.sources[0].name, source.name)
  const first = await json(await clients.analyst(endpoint + filter + '&size=1&page=1'))
  const byCode = new Map([...first.items, ...page.items].map(row => [row.code, row.indicator.name]))
  assert.equal(byCode.get(rows[0].code), '灾害范围')
  assert.equal(byCode.get(rows[1].code), '受影响道路')
  const boundary = encodeURIComponent(page.items[0].receivedAt)
  assert.equal((await json(await clients.analyst(endpoint + filter + '&to=' + boundary))).total, 0)
  await json(await put(clients.coder, '/dictionaries/source/401', { ...source, enabled: false }))
  await json(await submit({ code: event + '4010504001', content: '停用' }), 400)
  assert.equal((await json(await clients.reader(endpoint + '/' + rows[1].code))).indicator.name, '受影响道路')
})

test('U10 N3: roles, CSRF, logout and session invalidation', async () => {
  assert.equal((await fetch(base + filePath)).status, 401)
  await json(await clients.reporter(filePath), 403)
  await json(await clients.reader('/statistics'), 403)
  await json(await clients.analyst('/users'), 403)
  const accounts = await json(await clients.admin('/users'))
  assert.ok(accounts.every(a => !Object.keys(a).some(k => k.startsWith('password'))))
  const path = '/users/' + accounts.find(a => a.username === 'decision').id + '/role'
  await json(await put(clients.admin, path, { role: 'READER' }))
  await json(await clients.decision('/statistics'), 401)
  await json(await put(clients.admin, path, { role: 'DECISION' }))
  assert.equal((await clients.coder('/logout', { method: 'POST' })).status, 204)
  await json(await clients.coder('/dictionaries/source'), 401)
  assert.equal((await fetch(base + '/login', { method: 'POST' })).status, 403)
})

test('N2: data and files survive database and application restart', async () => {
  docker('restart', mysql)
  await ready(() => sql('SELECT 1') === '1')
  docker('restart', backend)
  await sessions()
  assert.equal((await json(await clients.analyst(endpoint + '/' + example))).content, '500平方米')
  assert.deepEqual(Buffer.from(await (await clients.reader(filePath)).arrayBuffer()), png)
})

test('Java unit tests and N5: four read paths at expiry under a fixed clock', () => {
  const backendPath = fileURLToPath(new URL('../../', import.meta.url))
  execFileSync('docker', ['run', '--rm', '--network', network,
    '-e', 'MSHD_TEST_PASSWORD', '-v', backendPath + ':/workspace:ro',
    '--tmpfs', '/workspace/target', '-w', '/workspace', '-v', 'mshd_maven_cache:/root/.m2',
    'maven:3.9.9-eclipse-temurin-17', 'mvn', '-B', '-ntp', '-Dtest=*Test,ExpirationIT', 'test'],
    { stdio: 'inherit', timeout: 300000, env: { ...process.env, MSHD_TEST_PASSWORD: password } })
})

test('U6 N5 R8: hide before cleanup, rollback replacement, cascade and reclaim', async () => {
  await json(await put(clients.admin, '/retention/1', { days: 1.9 }), 400)
  assert.equal((await json(await clients.admin('/retention/1'))).days, 30)
  const policy = await json(await put(clients.admin, '/retention/1', { days: 2 }))
  assert.equal(policy.days, 2)
  sql("UPDATE disaster_data SET received_at = '2021-05-22', expires_at = '2021-05-23' WHERE code = '" + photo + "'")
  for (const path of [endpoint + '/' + photo, filePath]) await json(await clients.reader(path), 404)
  assert.equal((await json(await clients.analyst(endpoint + '?carrier=1'))).total, 0)
  assert.equal((await json(await clients.analyst('/statistics?carrier=1'))).total, 0)
  sql("ALTER TABLE attachment ADD CONSTRAINT prevent_second_copy CHECK (extension <> 'png' OR byte_count = " + png.length + ")")
  try {
    const modified = Buffer.concat([png, Buffer.of(0)])
    await json(await submit({}, [[photo + '.png', modified]]), 500)
    assert.equal(Number(sql('SELECT byte_count FROM attachment')), png.length)
  } finally {
    sql('ALTER TABLE attachment DROP CHECK prevent_second_copy')
  }
  const receipt = await json(await submit({}, [[photo + '.png', png]]), 201)
  assert.equal(Date.parse(receipt.expiresAt) - Date.parse(receipt.receivedAt), 2 * 86400000)
  sql("UPDATE disaster_data SET received_at = '2021-05-22', expires_at = '2021-05-23'")
  const result = await json(await clients.admin('/retention/cleanup', { method: 'POST' }))
  assert.equal(result.deleted, 4)
  assert.equal(sql('SELECT COUNT(*) FROM attachment'), '0')
})

test('N1: 10 concurrent readers, 1000 requests per query over 10000 reports', async t => {
  sql(`INSERT INTO quake_event (code, region_code, occurred_at)
       WITH RECURSIVE seq(n) AS (SELECT 0 UNION ALL SELECT n+1 FROM seq WHERE n < 99)
       SELECT CONCAT(890000000000 + a.n * 100 + b.n, '20210522020400'),
              890000000000 + a.n * 100 + b.n, '2021-05-22 02:04:00'
       FROM seq a CROSS JOIN seq b`)
  sql(`INSERT INTO disaster_data (code,event_code,source_code,carrier_code,class_code,
          subtype_code,indicator_code,content,received_at,expires_at)
       SELECT CONCAT(code, '1010302001'),code,'101','0','3','02','001','500平方米',
              '2021-05-22 02:05:00','2099-01-01'
       FROM quake_event WHERE code LIKE '89%'`)
  const users = await Promise.all(Array.from({length: 10}, () => login('analyst')))
  for (const list of [false, true]) {
    const durations = []
    await Promise.all(users.map(async (user, index) => {
      for (let i = 0; i < 100; i++) {
        const code = String(890000000000 + index * 100 + i) + '202105220204001010302001'
        const start = performance.now()
        const row = await json(await user(list ? endpoint : endpoint + '/' + code))
        durations.push(performance.now() - start)
        if (list) {
          assert.equal(row.total, 10000)
          assert.equal(row.items.length, 20)
        } else assert.equal(row.code, code)
      }
    }))
    const p95 = durations.sort((a, b) => a - b)[949]
    t.diagnostic((list ? 'list' : 'detail') + ' p95: ' + p95.toFixed(1) + ' ms')
    assert.ok(p95 <= 1000)
  }
})

test('U5: JPEG, MP3, MP4 and PDF decoded by content with original bytes intact', async () => {
  const generate = (input, ...options) => execFileSync('ffmpeg',
    ['-v', 'error', '-f', 'lavfi', '-i', input, '-t', '0.25', ...options, 'pipe:1'])
  const media = [
    ['1', 'jpeg', 'image/jpeg', generate('color=size=32x32', '-frames:v', '1', '-f', 'mjpeg')],
    ['2', 'mp3', 'audio/mpeg', generate('sine=frequency=440', '-f', 'mp3')],
    ['3', 'mp4', 'video/mp4', generate('color=size=32x32', '-movflags', 'frag_keyframe+empty_moov', '-f', 'mp4')],
    ['4', 'pdf', 'application/pdf', Buffer.from('%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\n%%EOF\n')]
  ]
  const mov = generate('color=size=32x32', '-movflags', 'frag_keyframe+empty_moov', '-f', 'mov')
  await json(await submit({}, [[event + '1013302002.mp4', mov]]), 400)
  for (const [carrier, extension, type, bytes] of media) {
    const code = event + '101' + carrier + '302002'
    const name = code + '.' + extension
    await json(await submit({ code }, [[name, bytes]]), 201)
    const row = await json(await clients.reader(endpoint + '/' + code))
    assert.equal(row.file.name, name)
    assert.equal(row.file.bytes, bytes.length)
    assert.equal(row.file.mediaType, type)
    const response = await clients.reader(row.file.url.slice('/api'.length))
    assert.deepEqual(Buffer.from(await response.arrayBuffer()), bytes)
  }
})
