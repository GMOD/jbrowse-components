/**
 * @jest-environment node
 */

import fs from 'node:fs'
import path from 'node:path'

import fetch from '../../cliFetch.ts'
import { dataDir, readConf, runCommand, runInTmpDir } from '../../testUtils.ts'

const { copyFile, rename, chmod } = fs.promises

const testConfig = dataDir('test_config.json')

// extend setup to include the addition of a simple HTML index to serve statically
const testIndex = dataDir('simpleIndex.html')

function getPort(output: string) {
  const portMatch = /localhost:([0-9]{4})/.exec(output)
  const port = portMatch?.[1]
  if (!port) {
    throw new Error(`Port not found in "${JSON.stringify(output)}"`)
  }
  return port
}

function getAdminKey(output: string) {
  const keyMatch = /Admin key: ([a-zA-Z0-9]{10,})/.exec(output)
  const key = keyMatch?.[1]
  if (!key) {
    throw new Error(`Admin key not found in "${output}"`)
  }
  return key
}

async function killServer({ stdout }: { stdout: string }) {
  return fetch(`http://localhost:${getPort(stdout)}/shutdown`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ adminKey: getAdminKey(stdout) }),
  })
}

test('creates a default config', async () => {
  await runInTmpDir(async ctx => {
    await copyFile(testIndex, path.join(ctx.dir, path.basename(testIndex)))
    const { stdout } = await runCommand(['admin-server', '--port', '9091'])
    expect(readConf(ctx)).toMatchSnapshot()
    await killServer({ stdout })
  })
})

test('does not overwrite an existing config', async () => {
  await runInTmpDir(async ctx => {
    await copyFile(testConfig, path.join(ctx.dir, path.basename(testConfig)))

    await rename(
      path.join(ctx.dir, path.basename(testConfig)),
      path.join(ctx.dir, 'config.json'),
    )

    const { stdout } = await runCommand(['admin-server', '--port', '9092'])

    expect(readConf(ctx)).toMatchSnapshot()
    await killServer({ stdout })
  })
})

test('uses port 9090 if not specified', async () => {
  await runInTmpDir(async () => {
    const { stdout } = await runCommand(['admin-server'])
    expect(stdout).toMatch(/http:\/\/localhost:9090\?adminKey=[a-zA-Z0-9]{10,}/)
    await killServer({ stdout })
  })
})

test('serves the install directory given as a positional argument', async () => {
  await runInTmpDir(async ctx => {
    await fs.promises.mkdir(path.join(ctx.dir, 'site'))
    const { stdout } = await runCommand([
      'admin-server',
      'site',
      '--port',
      '9110',
    ])
    expect(fs.existsSync(path.join(ctx.dir, 'site', 'config.json'))).toBe(true)
    expect(fs.existsSync(path.join(ctx.dir, 'config.json'))).toBe(false)
    await killServer({ stdout })
  })
})

test('throws an error with a negative port', async () => {
  await runInTmpDir(async () => {
    const { error } = await runCommand(['admin-server', '--port', '-10'])
    expect(error?.message).toMatchSnapshot()
  })
})

test('throws an error with a port greater than 65535', async () => {
  await runInTmpDir(async () => {
    const { error } = await runCommand(['admin-server', '--port', '66666'])
    expect(error?.message).toMatchSnapshot()
  })
})

test('notifies the user if adminKey is incorrect', async () => {
  await runInTmpDir(async () => {
    const { stdout } = await runCommand(['admin-server', '--port', '9093'])
    const payload = { adminKey: 'badKey' }
    const response = await fetch('http://localhost:9093/updateConfig', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    })
    expect(response.status).toBe(401)
    expect(await response.text()).toBe('Error: Invalid admin key')
    await killServer({ stdout })
  })
})

test('writes the config to disk if adminKey is valid', async () => {
  await runInTmpDir(async ctx => {
    const { stdout } = await runCommand(['admin-server', '--port', '9094'])
    const adminKey = getAdminKey(stdout)
    const config = { foo: 'bar' }
    const response = await fetch(`http://localhost:9094/updateConfig`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ adminKey, config }),
    })

    expect(await response.text()).toBe('Config updated successfully')
    expect(readConf(ctx)).toEqual(config)
    await killServer({ stdout })
  })
})

test('throws an error if unable to write to config.json', async () => {
  await runInTmpDir(async () => {
    const { stdout } = await runCommand(['admin-server', '--port', '9095'])
    await chmod('config.json', '444')
    const adminKey = getAdminKey(stdout)
    const config = { foo: 'bar' }
    const payload = { adminKey, config }
    const response = await fetch('http://localhost:9095/updateConfig', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    })
    expect(response.status).toBe(500)
    expect(await response.text()).toMatch(/Failed to update config/)
    await killServer({ stdout })
  })
})
test('throws an error if unable to write to config.json pt 2', async () => {
  await runInTmpDir(async () => {
    const { stdout } = await runCommand(['admin-server', '--port', '9096'])
    const adminKey = getAdminKey(stdout)
    const configPath = 'missing-dir/config.json'
    const config = { foo: 'bar' }
    const payload = { configPath, adminKey, config }
    const response = await fetch('http://localhost:9096/updateConfig?', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    })
    expect(response.status).toBe(500)
    expect(await response.text()).toMatch(/Failed to update config/)
    await killServer({ stdout })
  })
})

test('blocks relative path traversal attempts in updateConfig', async () => {
  await runInTmpDir(async () => {
    const { stdout } = await runCommand(['admin-server', '--port', '9097'])
    const adminKey = getAdminKey(stdout)
    const configPath = '../../../etc/passwd'
    const config = { foo: 'bar' }
    const payload = { configPath, adminKey, config }
    const response = await fetch('http://localhost:9097/updateConfig', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    })
    expect(response.status).toBe(400)
    expect(await response.text()).toMatch(/Cannot perform directory traversal/)
    await killServer({ stdout })
  })
})

test('refuses to write a configPath that is not a .json file', async () => {
  await runInTmpDir(async ctx => {
    const { stdout } = await runCommand(['admin-server', '--port', '9098'])
    const adminKey = getAdminKey(stdout)
    const response = await fetch('http://localhost:9098/updateConfig', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        configPath: 'notes.txt',
        adminKey,
        config: { foo: 'bar' },
      }),
    })
    expect(response.status).toBe(400)
    expect(await response.text()).toMatch(/must be a .json file/)
    expect(fs.existsSync(path.join(ctx.dir, 'notes.txt'))).toBe(false)
    await killServer({ stdout })
  })
})

test('allows valid configPath in updateConfig', async () => {
  await runInTmpDir(async ctx => {
    const { stdout } = await runCommand(['admin-server', '--port', '9099'])
    const adminKey = getAdminKey(stdout)
    const configPath = 'custom-config.json'
    const config = { foo: 'custom' }
    const payload = { configPath, adminKey, config }
    const response = await fetch('http://localhost:9099/updateConfig', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    })
    expect(response.status).toBe(200)
    expect(await response.text()).toBe('Config updated successfully')

    // Verify the file was created in the correct location
    const customConfigPath = path.join(ctx.dir, configPath)
    expect(fs.existsSync(customConfigPath)).toBe(true)

    // Verify the content
    const content = JSON.parse(fs.readFileSync(customConfigPath, 'utf8'))
    expect(content).toEqual(config)

    await killServer({ stdout })
  })
})

// the config payload used to be read before the key was checked, and express 5
// leaves req.body undefined when no JSON body was parsed — so an unauthorized
// request with no body threw a TypeError and got a 500 instead of a 401
test('rejects an unauthorized updateConfig with no body', async () => {
  await runInTmpDir(async () => {
    const { stdout } = await runCommand(['admin-server', '--port', '9100'])
    const response = await fetch('http://localhost:9100/updateConfig', {
      method: 'POST',
    })
    expect(response.status).toBe(401)
    expect(await response.text()).toBe('Error: Invalid admin key')
    await killServer({ stdout })
  })
})

test('rejects an updateConfig with a valid key but no config', async () => {
  await runInTmpDir(async () => {
    const { stdout } = await runCommand(['admin-server', '--port', '9101'])
    const response = await fetch('http://localhost:9101/updateConfig', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ adminKey: getAdminKey(stdout) }),
    })
    expect(response.status).toBe(400)
    expect(await response.text()).toBe('Error: Missing config in request body')
    await killServer({ stdout })
  })
})

// `jbrowse add-track` puts BAM/CRAM/BigWig next to config.json, and the app
// fetches those by byte range. A 200 with the whole file, or a 206 with the
// wrong slice, is a corrupt read rather than a visible failure.
test('serves a byte range out of a file in the served directory', async () => {
  await runInTmpDir(async ctx => {
    const body = '0123456789abcdefghij'
    fs.writeFileSync(path.join(ctx.dir, 'data.txt'), body)
    const { stdout } = await runCommand(['admin-server', '--port', '9102'])
    const response = await fetch('http://localhost:9102/data.txt', {
      headers: { Range: 'bytes=5-9' },
    })
    expect(response.status).toBe(206)
    expect(response.headers.get('content-range')).toBe('bytes 5-9/20')
    expect(await response.text()).toBe('56789')
    await killServer({ stdout })
  })
})

test('serves the whole file when no range is asked for', async () => {
  await runInTmpDir(async ctx => {
    fs.writeFileSync(path.join(ctx.dir, 'data.txt'), 'hello')
    const { stdout } = await runCommand(['admin-server', '--port', '9103'])
    const response = await fetch('http://localhost:9103/data.txt')
    expect(response.status).toBe(200)
    expect(await response.text()).toBe('hello')
    await killServer({ stdout })
  })
})

// `/` is the JBrowse app when the directory holds one and the greeting only
// when it does not — an admin server pointed at a real install has to load the
// app, which is what `express.static` running before the routes used to give
test('/ serves index.html when the directory has one', async () => {
  await runInTmpDir(async ctx => {
    fs.writeFileSync(path.join(ctx.dir, 'index.html'), '<h1>JBrowse</h1>')
    const { stdout } = await runCommand(['admin-server', '--port', '9104'])
    const response = await fetch('http://localhost:9104/')
    expect(await response.text()).toBe('<h1>JBrowse</h1>')
    await killServer({ stdout })
  })
})

test('/ greets when the directory has no index.html', async () => {
  await runInTmpDir(async () => {
    const { stdout } = await runCommand(['admin-server', '--port', '9105'])
    const response = await fetch('http://localhost:9105/')
    expect(await response.text()).toBe('JBrowse Admin Server')
    await killServer({ stdout })
  })
})

test('a body over the size limit is refused rather than buffered', async () => {
  await runInTmpDir(async () => {
    const { stdout } = await runCommand([
      'admin-server',
      '--port',
      '9106',
      '--bodySizeLimit',
      '1kb',
    ])
    const response = await fetch('http://localhost:9106/updateConfig', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        adminKey: getAdminKey(stdout),
        config: { padding: 'x'.repeat(2000) },
      }),
    })
    expect(response.status).toBe(413)
    await killServer({ stdout })
  })
})

test('a malformed JSON body is a 400, not a 500', async () => {
  await runInTmpDir(async () => {
    const { stdout } = await runCommand(['admin-server', '--port', '9107'])
    const response = await fetch('http://localhost:9107/updateConfig', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{ not json',
    })
    expect(response.status).toBe(400)
    await killServer({ stdout })
  })
})

test('a bad --bodySizeLimit is reported instead of silently defaulting', async () => {
  await runInTmpDir(async () => {
    const { error } = await runCommand([
      'admin-server',
      '--port',
      '9108',
      '--bodySizeLimit',
      'twenty megabytes',
    ])
    expect(error?.message).toMatch(/not a valid body size limit/)
  })
})

test('serves symlinked data files, and index.html without dropping its query', async () => {
  await runInTmpDir(async ctx => {
    await copyFile(testIndex, path.join(ctx.dir, 'index.html'))
    fs.symlinkSync(testConfig, path.join(ctx.dir, 'linked.json'))
    const { stdout } = await runCommand(['admin-server', '--port', '9111'])
    const get = (p: string) =>
      fetch(`http://localhost:9111${p}`, { redirect: 'manual' })
    const html = fs.readFileSync(testIndex, 'utf8')

    const linked = await get('/linked.json')
    expect(await linked.text()).toBe(fs.readFileSync(testConfig, 'utf8'))
    await fs.promises.mkdir(path.join(ctx.dir, 'real'))
    fs.writeFileSync(path.join(ctx.dir, 'real', 'a.txt'), 'a')
    fs.symlinkSync('real', path.join(ctx.dir, 'linkdir'))
    expect(await (await get('/linkdir/a.txt')).text()).toBe('a')
    const toDir = await get('/linkdir?adminKey=x')
    expect(toDir.status).toBe(301)
    expect(toDir.headers.get('location')).toBe('/linkdir/?adminKey=x')
    expect((await get('/linkdir/')).status).toBe(404)
    for (const page of ['/?adminKey=x', '/index.html?adminKey=x']) {
      const response = await get(page)
      expect(response.status).toBe(200)
      expect(await response.text()).toBe(html)
    }
    await killServer({ stdout })
  })
})

test('the startup URL names a config other than config.json, and saves land in it', async () => {
  await runInTmpDir(async ctx => {
    await fs.promises.mkdir(path.join(ctx.dir, 'site'))
    const staging = path.join(ctx.dir, 'site', 'my staging.json')
    await copyFile(testConfig, staging)
    const { stdout } = await runCommand([
      'admin-server',
      'site/my staging.json',
      '--port',
      '9112',
    ])
    const url = new URL(/http:\/\/localhost:9112\S+/.exec(stdout)![0])
    const configPath = url.searchParams.get('config')
    const config = { foo: 'staging' }
    const response = await fetch('http://localhost:9112/updateConfig', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        adminKey: url.searchParams.get('adminKey'),
        configPath,
        config,
      }),
    })
    await killServer({ stdout })

    expect(configPath).toBe('my staging.json')
    expect(response.status).toBe(200)
    expect(JSON.parse(fs.readFileSync(staging, 'utf8'))).toEqual(config)
  })
})

test('refuses an unreadable file, a range past the end, a path out of the directory and a foreign origin', async () => {
  await runInTmpDir(async ctx => {
    fs.writeFileSync(path.join(ctx.dir, 'data.txt'), '0123456789')
    fs.writeFileSync(path.join(ctx.dir, 'secret.txt'), 'x', { mode: 0o000 })
    const { stdout } = await runCommand(['admin-server', '--port', '9113'])
    const get = (p: string, headers: Record<string, string> = {}) =>
      fetch(`http://localhost:9113${p}`, { headers })

    expect((await get('/secret.txt')).status).toBe(403)
    const past = await get('/data.txt', { Range: 'bytes=10-' })
    expect(past.status).toBe(416)
    expect(past.headers.get('content-range')).toBe('bytes */10')
    expect(await (await get('/data.txt', { Range: 'bytes=-3' })).text()).toBe(
      '789',
    )
    const head = await fetch('http://localhost:9113/data.txt', {
      method: 'HEAD',
    })
    expect(head.headers.get('content-length')).toBe('10')
    expect((await get('/..%2f..%2fetc%2fpasswd')).status).toBe(400)
    expect((await get('//')).status).toBe(200)
    const preflight = await fetch('http://localhost:9113/updateConfig', {
      method: 'OPTIONS',
      headers: { Origin: 'https://example.com' },
    })
    expect(preflight.headers.get('access-control-allow-origin')).toBe('*')

    const foreign = await get('/data.txt', { Origin: 'https://example.com' })
    expect(foreign.headers.get('access-control-allow-origin')).toBeNull()
    const local = await get('/data.txt', { Origin: 'http://localhost:3000' })
    expect(local.headers.get('access-control-allow-origin')).toBe(
      'http://localhost:3000',
    )
    await killServer({ stdout })
  })
})
