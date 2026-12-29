# How it is built, and why

**Stack:** TypeScript everywhere. Next.js, React, TanStack Query, dnd-kit and Tailwind on the web; NestJS, Prisma, PostgreSQL, Better Auth, Socket.IO, BullMQ and Redis on the server.

## Rules for access
- `packages/shared/src/policy.ts` is the only place that decides who may do what. The API checks it on every request. The website uses the same rules only to hide what would be refused.
- Every query is limited to the workspace in the address and to the projects the person may see. Something you may not see answers 404, so its existence is not revealed.
- **Founder** is above admin. Whoever creates an organization is its founder. Founders are named and changed only by founders; in an organization without one, an admin can name the first. The last founder cannot step down.
- **HR** adds, changes and removes employees, team leads and managers, sees everyone's attendance and corrects its times. HR sees only the projects they are on, cannot lead one, and has no access to billing or reports.
- Direct messages are private between two people. Founders and admins cannot read them.
- Groups are private to the people in them. Founders and admins cannot read them. Anyone in a group may rename it and add people; only the person who started it may take people out. When the last person leaves, the group is deleted.
- Thread replies count as unread in their conversation, but stay out of the main list. Muting hides the badge; mentions still reach the inbox.
- Chat text goes to Anthropic only when someone presses "What did I miss?", and only when the server has a key.

## Decisions to know about
- **Plain SQL migrations** with a small runner (`scripts/migrate.mjs`). Each file runs once inside a transaction and is remembered with its checksum.
- **Prisma 7, not 8**, because Better Auth supports up to 7.
- **Two people editing one task:** each change carries the version it was based on. An older version is refused and the newest is shown. Your own quick edits are sent one after another.
- **Live events carry no content**, only "this project changed". The browser loads the data again through the API, with its checks.
- **Invitations are one-time links** for one email address, valid for 7 days. The prototype's "first password" was replaced, because sharing passwords is unsafe.
- **Files** are always sent as downloads, so an uploaded page cannot run on the site.
- **CSV export** adds an apostrophe before values that a spreadsheet would run as a formula.
- **Board, calendar and home** use one list of the tasks you can see (up to 5,000). The list view, inbox and chat load page by page.
- **Back to Free** never deletes or locks anything. You only cannot add beyond the limits.
- **"Private" projects** have the same access rules as others, and are never posted to Slack.
- **The demo** is one shared company, rebuilt every night. Its accounts cannot be renamed, invited to or paid for.

## Different from the prototype
- Sample teammates no longer answer by themselves. Chat is between real people.
- Removed because they did nothing real: time zone and week-start settings, the five other "connected apps", the 14-day Pro trial and single sign-on.
- Added because a real product needs them: password reset, invitations, checkout, file uploads, CSV import, saved filters, audit log, several workspaces, deleting a workspace, loading and error screens.
