-- Two more roles. Nobody's role changes: an admin can name the first founder in Settings, Members.
-- The order matters, because people are listed by role.

ALTER TYPE "Role" ADD VALUE 'HR' AFTER 'EMPLOYEE';
ALTER TYPE "Role" ADD VALUE 'FOUNDER' AFTER 'ADMIN';
