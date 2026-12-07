# Pleasant Run Community Mapping

An open-source community map for inventorying problem spots along the
Pleasant Run greenway in Indianapolis: illegal dumping, encampments, unsafe pavement,
maintenance needs, and community assets. Built by and for People for Pleasant Run.

- **Map:** [Leaflet](https://leafletjs.com) with OpenStreetMap tiles, plus the Pleasant Run Trail and creek
  drawn from OpenStreetMap data (`data/greenway.json`, © OpenStreetMap contributors, ODbL).
- **Reports:** [Supabase](https://supabase.com) (free tier). Anyone can view the map and submit an issue or a
  vacancy check without an account. New submissions wait for an editor to approve them, and each device is limited to 10 reports an hour. Only editors sign in.
- **Hosting:** GitHub Pages. No build step: it is plain HTML, CSS and JavaScript.

## How it works

| Who | Can do |
| --- | --- |
| Anyone | See approved pins, parcels and vacancy; map an issue with a photo; answer "Is it still vacant?" |
| Editor (signs in) | See everything including pending submissions; approve, set status, delete; download CSVs |

## One-time setup

### 1. Database (Supabase)
1. In your Supabase project, open **SQL Editor > New query**.
2. Paste all of [`supabase/schema.sql`](supabase/schema.sql) and click **Run**.

### 2. Sign-in settings (Supabase)
1. **Authentication > Sign In / Providers**: under Email, keep it enabled and turn **off** "Allow new users to sign up".
   That makes the map invite-only.
2. **Authentication > URL Configuration**: set **Site URL** to
   `https://jtompk.github.io/Pleasant-Run-Community-Mapping/` and add the same address under **Redirect URLs**.

### 3. Turn on GitHub Pages
**Settings > Pages**: Source "Deploy from a branch", branch `main`, folder `/ (root)`. The map appears at
<https://jtompk.github.io/Pleasant-Run-Community-Mapping/> a minute later.

### 4. Invite people
- **Authentication > Users > Add user > Send invitation**, and enter their email. They get a link, and after that
  they can sign in from the map with "Email me a link".
- Make yourself (and other team leads) an editor: run the last line of `schema.sql` with your email.

Supabase's built-in email sender is limited to a few emails an hour. That's fine for a small beta; for a bigger
invite list, connect a free SMTP provider under **Authentication > Emails > SMTP Settings**.

## Parcels and vacancy
`data/parcels.json` holds parcels within 500 ft of the trail, plus parcels within 500 ft of Pleasant Run creek from Garfield Park west to the White River (no trail there yet). *Likely vacant* means the Marion County assessor (Jan 2026) classes the parcel as vacant land (classes 300, 400, 409, 500) and no building footprint over 400 sq ft (Dec 2025) sits on it. *Needs a look* means the 2025 land use map, the assessor and the footprints disagree. Team checks saved on the map override both.

## Changing things
- Supabase address and public key: `js/config.js` (the publishable key is meant to be public; access is
  controlled by the row-level security rules in `schema.sql`).
- Problem types, colors and icons: `CATS` and `SHAPES` at the top of `js/app.js`. If you add a type, also add it to
  the `category` check in `schema.sql`.

## License
MIT. See [LICENSE](LICENSE).
