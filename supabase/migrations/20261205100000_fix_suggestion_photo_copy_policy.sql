-- Fix: a proposer could never copy a photo of their public suggestion into
-- community-media, so every such photo silently waited for LINKA.
--
-- 20261204120000 wrote `(storage.foldername(name))[2]` inside a subquery on
-- place_suggestions. place_suggestions has its own `name` column (the place
-- name the proposer typed), and an unqualified column resolves to the
-- innermost table first, so the check compared the suggestion id with a
-- folder of the place's name: never equal. The app treats a refused copy as
-- "waits for review" (addSuggestionPhoto), so nothing showed an error.
--
-- The object's path is now named as objects.name. Photos already stuck can be
-- opened by an admin (admin_review_suggestion_photo), as before.

drop policy if exists "Community media: proposers add photos to their public suggestions" on storage.objects;

create policy "Community media: proposers add photos to their public suggestions"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'community-media'
    and (storage.foldername(objects.name))[1] = 'suggestions'
    and exists (
      select 1 from public.place_suggestions s
      where s.id::text = (storage.foldername(objects.name))[2]
        and s.user_id = (select auth.uid())
        and public.is_public_suggestion_status(s.status)
    )
  );
