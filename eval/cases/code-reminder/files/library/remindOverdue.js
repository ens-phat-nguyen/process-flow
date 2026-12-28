import { config } from './config.js';
import { db } from './db.js';
import { mailer, texter } from './providers.js';
import { withRetry } from './retry.js';

const DAY = 24 * 60 * 60 * 1000;

export async function remindOverdue(today) {
  const loans = await db.loans.open();
  const late = loans.filter((loan) => (today - loan.due) / DAY > config.graceDays);
  const missed = [];

  for (const loan of late) {
    const member = await db.members.get(loan.memberId);
    try {
      await withRetry(() => mailer.send({ to: member.email, subject: `Please return: ${loan.title}` }), config.mail);
      await db.loans.markReminded(loan.id, today);
    } catch {
      missed.push(loan);
      continue;
    }
    if (config.sms.enabled && member.phone) {
      await texter.send(member.phone, `${loan.title} is overdue`);
    }
  }

  try {
    await mailer.send({ to: config.librarian, subject: `${late.length} overdue, ${missed.length} not reached`, rows: missed });
  } catch (error) {
    console.warn('summary not sent', error.message);
  }
}
