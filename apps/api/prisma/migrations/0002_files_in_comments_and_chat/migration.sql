-- Files can be sent with a task comment or a chat message.

ALTER TABLE "attachment" ADD COLUMN "commentId" TEXT;
CREATE INDEX "attachment_commentId_idx" ON "attachment"("commentId");
ALTER TABLE "attachment" ADD CONSTRAINT "attachment_commentId_fkey" FOREIGN KEY ("commentId") REFERENCES "comment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "message_file" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "messageId" TEXT NOT NULL,
    "fileName" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "size" INTEGER NOT NULL,
    "storageKey" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "message_file_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "message_file_storageKey_key" ON "message_file"("storageKey");
CREATE INDEX "message_file_messageId_idx" ON "message_file"("messageId");
CREATE INDEX "message_file_workspaceId_idx" ON "message_file"("workspaceId");
ALTER TABLE "message_file" ADD CONSTRAINT "message_file_messageId_fkey" FOREIGN KEY ("messageId") REFERENCES "message"("id") ON DELETE CASCADE ON UPDATE CASCADE;
