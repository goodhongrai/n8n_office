import chalk from 'chalk';
import { table } from 'table';
import { api } from '../api.js';

const STATUS_COLOR = {
  success: chalk.green,
  error: chalk.red,
  running: chalk.yellow,
  waiting: chalk.blue,
};

export async function logsCommand(workflow, options) {
  try {
    const params = { limit: options.limit };
    if (options.status) params.status = options.status;

    const { data } = await api.get('/executions', { params });
    let executions = data.data || [];

    if (workflow) {
      executions = executions.filter(e =>
        e.workflowData?.name?.toLowerCase().includes(workflow.toLowerCase())
      );
    }

    if (!executions.length) {
      console.log(chalk.yellow('실행 내역이 없습니다.'));
      return;
    }

    const rows = [
      [chalk.bold('ID'), chalk.bold('워크플로우'), chalk.bold('상태'), chalk.bold('시작'), chalk.bold('소요시간')],
      ...executions.map(e => {
        const status = e.status || 'unknown';
        const color = STATUS_COLOR[status] || chalk.white;
        const elapsed = e.stoppedAt
          ? `${((new Date(e.stoppedAt) - new Date(e.startedAt)) / 1000).toFixed(1)}s`
          : '-';
        return [
          e.id,
          e.workflowData?.name || '-',
          color(status),
          new Date(e.startedAt).toLocaleString('ko-KR'),
          elapsed,
        ];
      }),
    ];

    console.log(table(rows));
    console.log(`총 ${executions.length}건`);
  } catch (err) {
    console.error(chalk.red('로그 조회 실패:'), err.response?.data?.message || err.message);
    process.exit(1);
  }
}
