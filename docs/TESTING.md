# Test report

Run on 23 December 2026 from a clean copy of this source (`npm ci`, `npm run setup`, `npm run build`, `npm start`) with Node.js 22, PostgreSQL 16 and Chromium.

Type check, unit, API and browser tests were run again on 29 and 30 December 2026 on Windows with a temporary PostgreSQL and Chrome, after the HR and founder roles, the new name the attendance section on the home page, and the pictures there that slide on small screens. The other rows are from 23 December. During one of these runs the test API stopped once without an error message. It did not happen again and the cause is not known.

| Check | Result |
|---|---|
| Type check, all packages | no errors |
| `npm audit` | 0 vulnerabilities |
| Unit tests (permissions, CSV) | 20 of 20 passed |
| API tests against a real database | 108 of 108 passed |
| Browser tests | 36 of 36 passed, in several runs |
| `npm run dev` and `npm start` | website, API and API reference answer |

**API tests cover:** login, sessions, requests from other websites, every role against every restricted area, access between companies, tasks (validation, order, two people editing, loops), comments, notifications, chat and live events, private messages, files, plan limits, payment webhook signatures, reminders, CSV, deleting a workspace, error format.

**Browser tests cover:** sign up to first project, password reset, invitations, role changes seen live, payments in test mode, creating to deleting a task, 20 MB upload, dragging by mouse and keyboard, timeline dragging, filters, CSV import, chat between two people, inbox, search, all six roles, HR correcting attendance, the website, reduced motion. 28 screens are opened at phone, tablet and desktop size and may not scroll sideways. Any message in the browser console fails a test, except the refusals that a test causes on purpose.

**Design check:** screenshots were compared by eye with the approved prototype, light and dark.

## Problems found by testing, and fixed
- Creating two projects at the same moment could fail.
- Saving a filter crashed.
- Quick edits to one task were treated as a conflict.
- Dragging with the keyboard went one column too far while a page was opening.
- Files over 10 MB failed on the way through the web server.
- Opening the demo could lead to the login page.
- On tablets the chat was squeezed and the workload page scrolled sideways.
- Text in the dark product preview could not be read.
- Once, a request failed because the API closed an idle connection at the moment it was used. The API now keeps them open longer. The failure was too rare to repeat on demand, so the cause comes from the log and the matching 5-second limits, and the full run after the change had none.

What was not tested is listed in [FEATURES.md](FEATURES.md).
