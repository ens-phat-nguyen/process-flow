export const config = {
  schedule: '0 7 * * *',
  graceDays: 2,
  mail: { maxAttempts: 3, waitMs: 60000, from: 'desk@library.example' },
  sms: { enabled: process.env.SMS_REMINDERS === 'on' },
  librarian: 'head@library.example',
};
