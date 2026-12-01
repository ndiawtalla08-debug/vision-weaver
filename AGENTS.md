<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

## Architecture
- Keep the initial marketplace in a shared frontend shell with leaf routes for content pages, so navigation and cart state remain consistent.
- Keep marketplace context and its consumer hook in a UI-independent module so hot reloads cannot split provider and consumer context identities.
- Isolate demonstration catalog and pricing calculations in a browser-safe module; production data and authoritative order totals must replace it after backend approval.
- Never turn demonstration checkout or tracking into a real success state without a verified provider or stored order.
- Pre-optimize the marketplace UI dependencies and reject outdated optimization requests so preview reloads cannot mix different React module instances.
- AI-generated product sheets remain in public.products and merge with the live D1 products via useSavedProducts; never move them implicitly.
- Public D1 catalog reads use a fixed-endpoint server function and a shared cached root query, so preview CORS restrictions do not block browsing; demo fixtures are for tests only.
- D1 account sessions use a same-origin HttpOnly cookie; favorites server functions validate the token through /me and never accept a user ID, while D1 scopes every operation to the authenticated owner.
- D1 signup must obtain a verified session before reporting sign-in success; support older Workers by exchanging newly registered credentials through /auth/login without exposing tokens to JavaScript.
- D1 seller products use session-verified server functions and Worker store-owner/member checks; immutable store IDs and persistence readbacks prevent cross-store writes and false success states.
- Store pages load the public D1 products endpoint by store ID, never by store name; private drafts are read only through authenticated seller endpoints.
- Announcement browsing lives in a focused UI module; resolve relative R2 image paths against the fixed D1 API origin through the shared image helper so stored photos never resolve against the website.
- Announcement detail routes use the published D1 catalog until a public detail endpoint exists; contact links use only explicitly public contact fields and never expose private user profiles.
- Store public announcement contacts separately from account profiles with owner-checked writes; similar offers rank published catalog entries by category then location, excluding the current announcement.
- Announcement contact forms persist to D1 with recipients derived from published announcements, atomic rate limits and session-scoped seller inbox reads; never report delivery before a successful insert or send unconfigured email notifications.
- Personal announcements are managed in "Mes annonces" via owner-scoped Worker routes (my-announcements.ts); drafts are a private flag separate from moderation status, and any owner edit of a non-draft returns it to validation.
- Administration is split between admin.ts (moderation) and admin-console.ts (stats, permanent deletions, reports, audit) Worker handlers, cookie-validating admin.functions.ts server functions, and admin-dashboard.tsx plus admin-console.tsx UI; the Worker remains the authorization authority, deletions clean D1 before unreferenced R2 photos, and global roles live outside the users table.
- Admin-only content (such as the financial forecast) lives in a `.server` module and is returned by a server function after the D1 admin check, so it never ships in the public bundle.
