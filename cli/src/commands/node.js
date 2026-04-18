import { execSync } from 'child_process';
import fs from 'fs';
import path from 'path';
import chalk from 'chalk';

export async function nodeCommand(options) {
  if (options.list) {
    const customDir = path.resolve('custom-nodes');
    if (!fs.existsSync(customDir)) {
      console.log(chalk.yellow('custom-nodes 디렉토리가 없습니다.'));
      return;
    }
    const nodes = fs.readdirSync(customDir).filter(d => {
      const pkg = path.join(customDir, d, 'package.json');
      return fs.existsSync(pkg) && !d.startsWith('_');
    });

    if (!nodes.length) {
      console.log(chalk.yellow('설치된 커스텀 노드가 없습니다.'));
      return;
    }

    nodes.forEach(n => {
      const pkg = JSON.parse(fs.readFileSync(path.join(customDir, n, 'package.json'), 'utf-8'));
      console.log(`  ${chalk.cyan(pkg.name)}  ${chalk.gray(pkg.version || '0.0.0')}`);
    });
    return;
  }

  if (options.install) {
    const scriptPath = path.resolve('scripts/install-node.sh');
    if (!fs.existsSync(scriptPath)) {
      console.error(chalk.red('scripts/install-node.sh 를 찾을 수 없습니다.'));
      process.exit(1);
    }
    try {
      execSync(`bash ${scriptPath} ${options.install}`, { stdio: 'inherit' });
    } catch {
      process.exit(1);
    }
    return;
  }

  console.log('옵션을 지정하세요: --list 또는 --install <dir>');
}
