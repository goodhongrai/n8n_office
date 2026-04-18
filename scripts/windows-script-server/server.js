/**
 * Windows Script Executor Server
 *
 * WSL2 호스트에서 실행되는 HTTP 서비스.
 * Docker 내 n8n의 WindowsScript 노드가 이 서비스에 HTTP 요청을 보내면
 * WSL2 interop을 통해 Windows PowerShell/CMD 스크립트를 실행합니다.
 *
 * 실행 방법 (WSL2 터미널에서):
 *   cd /mnt/d/myspace/n8n/scripts/windows-script-server
 *   node server.js
 *
 * 또는 백그라운드 실행:
 *   nohup node server.js > server.log 2>&1 &
 *
 * 포트: 9999 (WindowsScript 노드의 기본값)
 */

const http = require('http');
const { spawn, exec } = require('child_process');
const os = require('os');

const PORT = process.env.SCRIPT_SERVER_PORT || 9999;
const ALLOWED_ORIGINS = process.env.ALLOWED_ORIGINS || '*';

// PowerShell/CMD 실행파일 경로 (WSL2에서 Windows 실행파일 접근)
const EXECUTABLES = {
  powershell: '/mnt/c/Windows/System32/WindowsPowerShell/v1.0/powershell.exe',
  cmd: '/mnt/c/Windows/System32/cmd.exe',
  vbscript: '/mnt/c/Windows/System32/cscript.exe',
  python: 'python3',
};

function buildCommand(scriptType, executeMode, scriptContent, scriptPath, args, encoding) {
  const isWindows = os.platform() === 'win32';
  const ps = isWindows ? 'powershell.exe' : EXECUTABLES.powershell;
  const cmd = isWindows ? 'cmd.exe' : EXECUTABLES.cmd;

  if (scriptType === 'powershell') {
    if (executeMode === 'inline') {
      // 인라인 스크립트: Base64 인코딩으로 전달 (인코딩 문제 방지)
      const encoded = Buffer.from(scriptContent, 'utf16le').toString('base64');
      return { cmd: ps, args: ['-NoProfile', '-NonInteractive', '-EncodedCommand', encoded] };
    } else {
      // 파일 실행
      const fileArgs = ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', scriptPath];
      if (args) fileArgs.push(...args.split(' ').filter(Boolean));
      return { cmd: ps, args: fileArgs };
    }
  } else if (scriptType === 'cmd') {
    if (executeMode === 'inline') {
      return { cmd: cmd, args: ['/c', scriptContent] };
    } else {
      return { cmd: cmd, args: ['/c', scriptPath, ...(args ? args.split(' ').filter(Boolean) : [])] };
    }
  } else if (scriptType === 'vbscript') {
    const cscript = isWindows ? 'cscript.exe' : EXECUTABLES.vbscript;
    return {
      cmd: cscript,
      args: ['//NoLogo', scriptPath, ...(args ? args.split(' ').filter(Boolean) : [])],
    };
  } else if (scriptType === 'python') {
    if (executeMode === 'inline') {
      return { cmd: EXECUTABLES.python, args: ['-c', scriptContent] };
    } else {
      return { cmd: EXECUTABLES.python, args: [scriptPath, ...(args ? args.split(' ').filter(Boolean) : [])] };
    }
  }

  throw new Error(`지원하지 않는 스크립트 타입: ${scriptType}`);
}

function executeScript(body) {
  return new Promise((resolve, reject) => {
    const { scriptType, executeMode, scriptContent, scriptPath, arguments: args, workingDirectory, timeout, encoding, scriptInput } = body;

    const timeoutMs = (Number(timeout) || 60) * 1000;
    const startTime = Date.now();

    let cmdConfig;
    try {
      cmdConfig = buildCommand(scriptType, executeMode, scriptContent, scriptPath, args, encoding);
    } catch (err) {
      return reject(err);
    }

    const options = {
      cwd: workingDirectory ? convertWindowsPath(workingDirectory) : undefined,
      timeout: timeoutMs,
      maxBuffer: 10 * 1024 * 1024, // 10MB
    };

    const child = spawn(cmdConfig.cmd, cmdConfig.args, options);

    if (scriptInput !== undefined) {
      child.stdin.write(String(scriptInput));
      child.stdin.end();
    }

    let stdout = '';
    let stderr = '';

    const decoder = encoding === 'cp949'
      ? (buf) => buf.toString('latin1') // WSL2에서 CP949 근사 처리
      : (buf) => buf.toString('utf8');

    child.stdout.on('data', (data) => { stdout += decoder(data); });
    child.stderr.on('data', (data) => { stderr += decoder(data); });

    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      child.kill('SIGTERM');
    }, timeoutMs);

    child.on('close', (exitCode) => {
      clearTimeout(timer);
      resolve({
        exitCode: timedOut ? -1 : (exitCode || 0),
        stdout: stdout.trim(),
        stderr: timedOut ? `타임아웃 (${timeout}초 초과)` : stderr.trim(),
        executionTime: Date.now() - startTime,
        timedOut,
      });
    });

    child.on('error', (err) => {
      clearTimeout(timer);
      reject(err);
    });
  });
}

function convertWindowsPath(winPath) {
  // C:\Users\... → /mnt/c/Users/...
  return winPath.replace(/^([A-Za-z]):\\/, (_, drive) => `/mnt/${drive.toLowerCase()}/`).replace(/\\/g, '/');
}

const server = http.createServer(async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', ALLOWED_ORIGINS);
  res.setHeader('Access-Control-Allow-Methods', 'POST, GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('Content-Type', 'application/json');

  if (req.method === 'OPTIONS') {
    res.writeHead(200);
    res.end();
    return;
  }

  if (req.method === 'GET' && req.url === '/health') {
    res.writeHead(200);
    res.end(JSON.stringify({ status: 'ok', platform: os.platform(), uptime: process.uptime() }));
    return;
  }

  if (req.method === 'POST' && req.url === '/execute') {
    let body = '';
    req.on('data', (chunk) => { body += chunk; });
    req.on('end', async () => {
      try {
        const parsed = JSON.parse(body);
        console.log(`[${new Date().toISOString()}] 실행 요청: ${parsed.scriptType}/${parsed.executeMode}`);

        const result = await executeScript(parsed);

        console.log(`[${new Date().toISOString()}] 완료: exitCode=${result.exitCode}, time=${result.executionTime}ms`);

        res.writeHead(200);
        res.end(JSON.stringify(result));
      } catch (err) {
        console.error(`[${new Date().toISOString()}] 오류:`, err.message);
        res.writeHead(500);
        res.end(JSON.stringify({ error: err.message, exitCode: -1, stdout: '', stderr: err.message }));
      }
    });
    return;
  }

  res.writeHead(404);
  res.end(JSON.stringify({ error: '지원하지 않는 엔드포인트' }));
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`Windows Script Executor 서버 시작`);
  console.log(`포트: ${PORT}`);
  console.log(`헬스체크: http://localhost:${PORT}/health`);
  console.log(`실행 엔드포인트: POST http://localhost:${PORT}/execute`);
  console.log(`플랫폼: ${os.platform()}`);
  console.log('');
  console.log('Docker에서 접근 URL: http://host.docker.internal:' + PORT);
});

process.on('SIGINT', () => {
  console.log('\n서버 종료');
  server.close();
  process.exit(0);
});
