import type { Role, TaskStatus } from './domain.js';

/** The sample company shown in the demo. Days are counted from today, so the demo never looks old. */
export const SAMPLE_PEOPLE = {
  nikhil: { name: 'Nikhil Rao', role: 'FOUNDER', jobTitle: 'Founder', color: '#9A3412' },
  asha: { name: 'Asha Nair', role: 'ADMIN', jobTitle: 'Product lead', color: '#2733E6' },
  sofia: { name: 'Sofia Reyes', role: 'MANAGER', jobTitle: 'Customer success', color: '#FF8A1F' },
  grace: { name: 'Grace Liu', role: 'HR', jobTitle: 'People and culture', color: '#00835B' },
  ravi: { name: 'Ravi Menon', role: 'TEAM_LEAD', jobTitle: 'Engineer', color: '#00835B' },
  lena: { name: 'Lena Fischer', role: 'TEAM_LEAD', jobTitle: 'Marketing', color: '#7A35E8' },
  karan: { name: 'Karan Shah', role: 'TEAM_LEAD', jobTitle: 'Engineer', color: '#00B3CC' },
  daniel: { name: 'Daniel Okafor', role: 'EMPLOYEE', jobTitle: 'Engineer', color: '#9A3412' },
  maya: { name: 'Maya Fernandes', role: 'EMPLOYEE', jobTitle: 'Designer', color: '#FF5FA2' },
  tom: { name: 'Tom Whitfield', role: 'EMPLOYEE', jobTitle: 'Contract writer', color: '#52606D' },
} satisfies Record<string, { name: string; role: Role; jobTitle: string; color: string }>;
export type PersonKey = keyof typeof SAMPLE_PEOPLE;

/** Who the demo opens as for each role. */
export const DEMO_LOGIN: Record<Role, PersonKey> = { FOUNDER: 'nikhil', ADMIN: 'asha', HR: 'grace', MANAGER: 'sofia', TEAM_LEAD: 'ravi', EMPLOYEE: 'daniel' };

export const SAMPLE_PROJECTS: { key: string; name: string; color: string; lead: PersonKey; about: string; isPrivate?: boolean }[] = [
  { key: 'WEB', name: 'Website relaunch', color: '#00B3CC', lead: 'asha', about: 'Replace the old marketing site with one that loads fast, explains the product in a minute and sends better leads to sales.' },
  { key: 'MOB', name: 'Mobile app 2.0', color: '#00835B', lead: 'ravi', about: 'Rebuild the phone app around offline work, so field teams can update jobs without a signal.' },
  { key: 'ONB', name: 'Customer onboarding', color: '#FF5FA2', lead: 'sofia', about: 'Bring the time from signing to first live project down from three weeks to one.' },
  { key: 'CAM', name: 'Spring campaign', color: '#FF8A1F', lead: 'lena', about: 'One campaign across email, search and events to introduce the new site and app.' },
  { key: 'PAY', name: 'Payments upgrade', color: '#7A35E8', lead: 'karan', about: 'Move billing to the new payment provider without interrupting a single active customer.', isPrivate: true },
];

/** project, status, title, assignee, priority, start, due, label, steps done, steps in total, waits for (position in the same project) */
export type TaskRow = [string, TaskStatus, string, PersonKey, number, number, number, string, number, number, number?];
export const SAMPLE_TASKS: TaskRow[] = [
  ['WEB', 'DONE', 'Agree goals and audience', 'asha', 3, -32, -27, 'Planning', 3, 3],
  ['WEB', 'DONE', 'Map every page to keep, merge or drop', 'tom', 2, -28, -21, 'Content', 4, 4, 0],
  ['WEB', 'DONE', 'Wireframes for the five main pages', 'maya', 3, -24, -14, 'Design', 5, 5, 1],
  ['WEB', 'DONE', 'Choose hosting and set up staging', 'daniel', 2, -20, -13, 'Engineering', 2, 2],
  ['WEB', 'IN_REVIEW', 'Visual design for home and pricing', 'maya', 3, -13, -1, 'Design', 3, 4, 2],
  ['WEB', 'IN_PROGRESS', 'Write home page copy', 'asha', 3, -8, -2, 'Content', 2, 5, 1],
  ['WEB', 'IN_PROGRESS', 'Build page templates', 'daniel', 3, -5, 6, 'Engineering', 2, 6, 4],
  ['WEB', 'IN_PROGRESS', 'Collect three customer stories', 'sofia', 2, -4, 5, 'Content', 1, 3],
  ['WEB', 'TODO', 'Redirect old links to new pages', 'daniel', 2, 6, 10, 'Engineering', 0, 3, 6],
  ['WEB', 'TODO', 'Test on phones and slow connections', 'karan', 3, 9, 14, 'Quality', 0, 4, 6],
  ['WEB', 'TODO', 'Review and approve final pages', 'asha', 3, 13, 16, 'Planning', 0, 2, 9],
  ['WEB', 'TODO', 'Switch the domain and launch', 'daniel', 3, 19, 20, 'Engineering', 0, 3, 10],
  ['MOB', 'DONE', 'Interview eight field teams', 'asha', 3, -40, -30, 'Research', 8, 8],
  ['MOB', 'DONE', 'Offline storage prototype', 'ravi', 3, -31, -17, 'Engineering', 3, 3, 0],
  ['MOB', 'DONE', 'New navigation design', 'maya', 2, -27, -15, 'Design', 4, 4, 0],
  ['MOB', 'IN_PROGRESS', 'Sync changes after reconnecting', 'ravi', 3, -14, -3, 'Engineering', 2, 5, 1],
  ['MOB', 'IN_PROGRESS', 'Job detail screen', 'karan', 2, -7, 4, 'Engineering', 2, 4, 2],
  ['MOB', 'IN_REVIEW', 'Photo upload with weak signal', 'karan', 2, -9, -4, 'Engineering', 3, 3, 1],
  ['MOB', 'TODO', 'Approve beta scope', 'asha', 3, 1, 3, 'Planning', 0, 1],
  ['MOB', 'TODO', 'Push notifications', 'ravi', 1, 4, 13, 'Engineering', 0, 4, 3],
  ['MOB', 'TODO', 'Beta with two field teams', 'sofia', 3, 14, 28, 'Research', 0, 3, 7],
  ['MOB', 'TODO', 'App store pages', 'lena', 1, 20, 27, 'Content', 0, 2],
  ['ONB', 'DONE', 'Time each step for ten customers', 'sofia', 3, -26, -18, 'Research', 10, 10],
  ['ONB', 'DONE', 'Cut the setup form to six questions', 'maya', 2, -17, -9, 'Design', 2, 2, 0],
  ['ONB', 'DONE', 'Import from a spreadsheet', 'karan', 3, -15, -3, 'Engineering', 5, 5],
  ['ONB', 'IN_PROGRESS', 'Welcome email series', 'lena', 2, -4, 3, 'Content', 3, 5, 1],
  ['ONB', 'IN_PROGRESS', 'Checklist inside the app', 'daniel', 2, -2, 8, 'Engineering', 1, 4, 1],
  ['ONB', 'TODO', 'Train the support team', 'sofia', 2, 7, 11, 'Planning', 0, 3, 4],
  ['ONB', 'TODO', 'Review results with first ten customers', 'asha', 2, 17, 24, 'Research', 0, 2, 5],
  ['CAM', 'DONE', 'Set budget and targets', 'lena', 3, -12, -7, 'Planning', 2, 2],
  ['CAM', 'IN_PROGRESS', 'Campaign message and themes', 'lena', 3, -6, 2, 'Content', 2, 4, 0],
  ['CAM', 'IN_PROGRESS', 'Approve campaign budget split', 'asha', 2, -1, 0, 'Planning', 1, 2, 0],
  ['CAM', 'TODO', 'Email templates', 'maya', 2, 3, 10, 'Design', 0, 3, 1],
  ['CAM', 'TODO', 'Search ads', 'lena', 2, 5, 15, 'Content', 0, 4, 1],
  ['CAM', 'TODO', 'Book the April event', 'tom', 1, 8, 18, 'Planning', 0, 2],
  ['CAM', 'TODO', 'Report template', 'asha', 1, 18, 25, 'Research', 0, 1],
  ['PAY', 'DONE', 'Compare providers', 'karan', 3, -36, -28, 'Research', 4, 4],
  ['PAY', 'DONE', 'Security review', 'ravi', 3, -27, -19, 'Quality', 6, 6, 0],
  ['PAY', 'IN_REVIEW', 'Connect the new checkout', 'karan', 3, -18, -6, 'Engineering', 6, 6, 1],
  ['PAY', 'IN_PROGRESS', 'Move saved customers across', 'karan', 3, -10, -2, 'Engineering', 1, 4, 2],
  ['PAY', 'IN_PROGRESS', 'Invoice layout', 'maya', 1, -3, 2, 'Design', 1, 2],
  ['PAY', 'TODO', 'Failed payment reminders', 'ravi', 2, 0, 7, 'Engineering', 0, 3, 2],
  ['PAY', 'TODO', 'Run both systems side by side', 'karan', 3, 3, 13, 'Quality', 0, 3, 3],
  ['PAY', 'TODO', 'Turn off the old system', 'karan', 2, 16, 21, 'Engineering', 0, 2, 6],
];
export const SAMPLE_STEPS = ['Agree what done looks like', 'Make a first version', 'Share for feedback', 'Apply changes', 'Check on a phone', 'Final check', 'Update the notes', 'Tell the team', 'File the results', 'Close out'];
