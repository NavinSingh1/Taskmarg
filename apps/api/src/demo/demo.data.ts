import type { PersonKey } from '@trestle/shared';

/** What the sample people have written and done. The people, projects and tasks themselves are in packages/shared, because the website shows them too. */
export const DESCRIPTIONS: Record<string, string> = {
  'WEB-6': 'The first screen should say who the product is for and what changes for them. Keep it under 40 words and avoid feature names.',
  'MOB-4': 'When two people edit the same job offline, keep both changes and ask the job owner to choose.',
};
/** task, author, text, minutes ago */
export const COMMENTS: [string, PersonKey, string, number][] = [
  ['WEB-6', 'lena', 'The second option is clearest. Can we lead with the time saved?', 120],
  ['WEB-6', 'tom', 'Shortened the intro to 34 words. Ready for another look.', 40],
  ['WEB-5', 'maya', 'Pricing page is ready for review. Home needs the final headline first.', 1500],
  ['MOB-4', 'ravi', 'Conflicts work for text. Photos still overwrite each other, so I need two more days.', 180],
  ['PAY-4', 'karan', 'Waiting for the export from the old provider.', 1600],
];
/** author, text, task, minutes ago */
export const ACTIVITY: [PersonKey, string, string, number][] = [
  ['tom', 'commented on', 'WEB-6', 40], ['karan', 'moved to In review:', 'PAY-3', 65], ['ravi', 'commented on', 'MOB-4', 180],
  ['daniel', 'finished a step in', 'WEB-7', 1450], ['sofia', 'finished', 'ONB-1', 1500], ['lena', 'started', 'CAM-2', 2900],
];
/** person, actor, type, text, task, minutes ago, already read */
export const NOTICES: [PersonKey, PersonKey, string, string, string, number, boolean][] = [
  ['asha', 'tom', 'COMMENT', 'commented on Write home page copy', 'WEB-6', 40, false], ['asha', 'maya', 'REVIEW', 'asked for a review of Visual design for home and pricing', 'WEB-5', 300, false],
  ['asha', 'lena', 'ASSIGNED', 'assigned you to Approve campaign budget split', 'CAM-3', 310, false], ['asha', 'sofia', 'ASSIGNED', 'assigned you to Review results with first ten customers', 'ONB-7', 2900, true],
  ['ravi', 'asha', 'ASSIGNED', 'assigned you to Push notifications', 'MOB-8', 400, false], ['daniel', 'asha', 'ASSIGNED', 'assigned you to Build page templates', 'WEB-7', 600, false],
  ['sofia', 'lena', 'ASSIGNED', 'assigned you to Collect three customer stories', 'WEB-8', 700, false],
];
/** channel ("announcements", "general", a project key, or two people), author, text, minutes ago */
export const MESSAGES: [string | [PersonKey, PersonKey], PersonKey, string, number][] = [
  ['announcements', 'asha', 'Welcome to the workspace. Company news goes here. Only managers, admins and founders can post.', 2900],
  ['announcements', 'sofia', 'The office is closed on 1 January. Please move any tasks due that day.', 190],
  ['general', 'lena', 'Morning all. The campaign message is ready to read: CAM-2', 170],
  ['general', 'daniel', 'Page templates are moving well. I should finish WEB-7 on time.', 95],
  ['general', 'maya', '@Asha Nair can you look at WEB-5 when you have ten minutes?', 24],
  ['WEB', 'tom', 'I shortened the home page intro. Notes are on WEB-6.', 130],
  ['WEB', 'asha', 'Thanks Tom. I will finish it today.', 118],
  ['WEB', 'maya', 'Pricing page design is in review now.', 40],
  ['MOB', 'ravi', 'Photos still overwrite each other offline. I need two more days on MOB-4.', 180],
  [['asha', 'sofia'], 'sofia', 'Are you free at 3 to go through the onboarding results?', 12],
];
