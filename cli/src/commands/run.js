import chalk from 'chalk';
import ora from 'ora';
import { webhookCall } from '../api.js';

export async function runCommand(workflow, options) {
  const input = options.input || '';
  if (!input) {
    console.error(chalk.red('오류: --input 옵션이 필요합니다.'));
    console.error('예시: n8n-cli run shell --input "안녕하세요"');
    process.exit(1);
  }

  const spinner = ora(`워크플로우 실행 중: ${workflow}`).start();

  try {
    const payload = {
      input,
      type: options.type,
      user_id: options.user,
      session_id: `cli-${Date.now()}`,
    };

    const { data } = await webhookCall.post(`/webhook/${workflow}`, payload);

    spinner.succeed('완료');

    if (options.json) {
      console.log(JSON.stringify(data, null, 2));
    } else {
      const content = data?.output?.content ?? JSON.stringify(data, null, 2);
      console.log(chalk.cyan('\n결과:'));
      console.log(content);
    }
  } catch (err) {
    spinner.fail('실행 실패');
    const msg = err.response?.data?.message || err.message;
    console.error(chalk.red(msg));
    process.exit(1);
  }
}
