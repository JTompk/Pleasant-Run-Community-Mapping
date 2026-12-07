# Branded sign-in emails

Paste these into **Supabase > Authentication > Emails > Templates**.

| Template | Subject | Body |
| --- | --- | --- |
| Invite user | `You're invited to the Pleasant Run Community Map` | [`invite.html`](invite.html) |
| Magic link | `Your sign-in link for the Pleasant Run Community Map` | [`magic-link.html`](magic-link.html) |

Optional: so emails come from your own name and address (for example `map@yourdomain.org`) instead of Supabase's,
set up **Authentication > Emails > SMTP Settings** with a free provider such as Resend or Brevo. That also lifts
Supabase's limit of a few emails per hour.
