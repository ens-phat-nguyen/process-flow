import { schedule } from './scheduler.js';
import { config } from './config.js';
import { remindOverdue } from './remindOverdue.js';

schedule(config.schedule, () => remindOverdue(new Date()));
