import chalk from 'chalk';
import { table } from 'table';
import { api } from '../api.js';

export async function listCommand(options) {
  try {
    const { data } = await api.get('/workflows');
    let workflows = data.data || [];

    if (options.active) {
      workflows = workflows.filter(w => w.active);
    }
    if (options.tag) {
      workflows = workflows.filter(w =>
        w.tags?.some(t => t.name === options.tag)
      );
    }

    if (!workflows.length) {
      console.log(chalk.yellow('워크플로우가 없습니다.'));
      return;
    }

    const rows = [
      [chalk.bold('ID'), chalk.bold('이름'), chalk.bold('상태'), chalk.bold('태그'), chalk.bold('수정일')],
      ...workflows.map(w => [
        w.id,
        w.name,
        w.active ? chalk.green('활성') : chalk.gray('비활성'),
        w.tags?.map(t => t.name).join(', ') || '-',
        new Date(w.updatedAt).toLocaleString('ko-KR'),
      ]),
    ];

    console.log(table(rows));
    console.log(`총 ${workflows.length}개`);
  } catch (err) {
    console.error(chalk.red('목록 조회 실패:'), err.response?.data?.message || err.message);
    process.exit(1);
  }
}
