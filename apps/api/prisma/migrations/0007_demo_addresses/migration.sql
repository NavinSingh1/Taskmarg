-- The app is now called Taskmarg. The shared demo accounts keep their data and move to the new address.
-- An account that already exists at the new address stays as it is.

UPDATE "user" u SET "email" = replace(u."email", '@demo.trestle.example', '@demo.taskmarg.example')
WHERE u."email" LIKE '%@demo.trestle.example'
  AND NOT EXISTS (SELECT 1 FROM "user" x WHERE x."email" = replace(u."email", '@demo.trestle.example', '@demo.taskmarg.example'));
