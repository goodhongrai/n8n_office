#!/usr/bin/env node
import 'dotenv/config';
import { Command } from 'commander';
import { runCommand } from './commands/run.js';
import { listCommand } from './commands/list.js';
import { importCommand } from './commands/import.js';
import { logsCommand } from './commands/logs.js';
import { nodeCommand } from './commands/node.js';

const program = new Command();

program
  .name('n8n-cli')
  .description('n8n Wrapper CLI')
  .version('0.1.0');

program
  .command('run <workflow>')
  .description('워크플로우 실행 (Shell 인터페이스 경유)')
  .option('-i, --input <text>', '입력 텍스트')
  .option('-t, --type <type>', '입력 타입 (text|command)', 'text')
  .option('-u, --user <id>', '사용자 ID', 'cli-user')
  .option('--json', '결과를 JSON으로 출력')
  .action(runCommand);

program
  .command('list')
  .description('n8n 워크플로우 목록 조회')
  .option('--active', '활성 워크플로우만')
  .option('--tag <tag>', '태그 필터')
  .action(listCommand);

program
  .command('import [file]')
  .description('워크플로우 JSON 파일 import')
  .option('-d, --dir <dir>', '디렉토리 일괄 import')
  .action(importCommand);

program
  .command('logs [workflow]')
  .description('실행 로그 조회')
  .option('-n, --limit <n>', '조회 건수', '20')
  .option('--status <status>', '상태 필터 (success|error|running)')
  .action(logsCommand);

program
  .command('node')
  .description('커스텀 노드 관리')
  .option('--install <dir>', '노드 설치')
  .option('--list', '설치된 노드 목록')
  .action(nodeCommand);

program.parse();
