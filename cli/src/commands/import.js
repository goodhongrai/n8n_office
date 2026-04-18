import fs from 'fs';
import path from 'path';
import chalk from 'chalk';
import ora from 'ora';
import { api } from '../api.js';

async function importFile(filePath) {
  const name = path.basename(filePath, '.json');
  const spinner = ora(`  importing: ${name}`).start();
  try {
    const content = JSON.parse(fs.readFileSync(filePath, 'utf-8'));
    await api.post('/workflows', content);
    spinner.succeed(chalk.green(`  ✓ ${name}`));
  } catch (err) {
    const msg = err.response?.data?.message || err.message;
    spinner.fail(chalk.yellow(`  ✗ ${name} — ${msg}`));
  }
}

export async function importCommand(file, options) {
  if (options.dir) {
    const dir = path.resolve(options.dir);
    if (!fs.existsSync(dir)) {
      console.error(chalk.red(`디렉토리 없음: ${dir}`));
      process.exit(1);
    }
    const files = fs.readdirSync(dir).filter(f => f.endsWith('.json'));
    if (!files.length) {
      console.log(chalk.yellow('JSON 파일이 없습니다.'));
      return;
    }
    console.log(`${files.length}개 파일 import 중...`);
    for (const f of files) {
      await importFile(path.join(dir, f));
    }
    return;
  }

  if (file) {
    await importFile(path.resolve(file));
    return;
  }

  console.error(chalk.red('파일 또는 --dir 옵션이 필요합니다.'));
  process.exit(1);
}
