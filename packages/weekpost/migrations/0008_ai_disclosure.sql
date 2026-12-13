-- weekpost queue, step 8: AI disclosure per post.
--
-- `ai_generated` says whether the Worker tells Instagram that the post contains AI-generated media (the
-- `is_ai_generated` container parameter, which shows the "AI info" label). The enqueue sets it per post and account:
-- true when the post has an image generated from a prompt or AI narration, and `media.aiDisclosure` is on (the default).
-- Null means not recorded (a row written by an older CLI): the Worker sends nothing for it, as before.
--
-- Expand only: one nullable column, no default, no function or trigger changes, so the Worker and CLI of the previous
-- version keep running (they never name the column).
--
-- Run it once, after 0007_stories.sql. Plain Postgres.

begin;

alter table public.weekpost_posts
  add column ai_generated boolean;

update public.weekpost_schema set version = 8;

commit;
