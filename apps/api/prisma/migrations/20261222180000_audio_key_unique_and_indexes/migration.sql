-- One S3 audio object per chapter (Postgres unique indexes allow many NULLs).
-- CreateIndex
CREATE UNIQUE INDEX "Chapter_audioKey_key" ON "Chapter"("audioKey");

-- Indexes behind chapter delete (progress relocation, FK checks) and the author's own book list.
-- CreateIndex
CREATE INDEX "Book_ownerId_createdAt_idx" ON "Book"("ownerId", "createdAt");

-- CreateIndex
CREATE INDEX "Progress_chapterId_idx" ON "Progress"("chapterId");

-- CreateIndex
CREATE INDEX "Bookmark_chapterId_idx" ON "Bookmark"("chapterId");
