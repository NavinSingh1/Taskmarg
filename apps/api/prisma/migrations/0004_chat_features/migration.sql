-- Chat: group conversations, replies, threads, edits, pins, reactions, muting and tasks made from messages.
-- Only adds things. Messages that are already there stay as they are.

ALTER TYPE "ChannelType" ADD VALUE 'GROUP';

ALTER TABLE "channel" ADD COLUMN "name" TEXT NOT NULL DEFAULT '';
ALTER TABLE "channel" ADD COLUMN "ownerId" TEXT;

CREATE TABLE "channel_member" (
    "channelId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "channel_member_pkey" PRIMARY KEY ("channelId","userId")
);
CREATE INDEX "channel_member_userId_idx" ON "channel_member"("userId");
ALTER TABLE "channel_member" ADD CONSTRAINT "channel_member_channelId_fkey" FOREIGN KEY ("channelId") REFERENCES "channel"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "channel_member" ADD CONSTRAINT "channel_member_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "channel_read" ADD COLUMN "muted" BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE "message" ADD COLUMN "editedAt" TIMESTAMP(3);
ALTER TABLE "message" ADD COLUMN "pinnedAt" TIMESTAMP(3);
ALTER TABLE "message" ADD COLUMN "replyToId" TEXT;
ALTER TABLE "message" ADD COLUMN "threadId" TEXT;
ALTER TABLE "message" ADD COLUMN "taskId" TEXT;
CREATE INDEX "message_threadId_createdAt_idx" ON "message"("threadId", "createdAt");
CREATE INDEX "message_replyToId_idx" ON "message"("replyToId");
ALTER TABLE "message" ADD CONSTRAINT "message_replyToId_fkey" FOREIGN KEY ("replyToId") REFERENCES "message"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "message" ADD CONSTRAINT "message_threadId_fkey" FOREIGN KEY ("threadId") REFERENCES "message"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "message_reaction" (
    "messageId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "emoji" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "message_reaction_pkey" PRIMARY KEY ("messageId","userId","emoji")
);
ALTER TABLE "message_reaction" ADD CONSTRAINT "message_reaction_messageId_fkey" FOREIGN KEY ("messageId") REFERENCES "message"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "message_reaction" ADD CONSTRAINT "message_reaction_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;
