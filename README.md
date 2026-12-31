<div align="center">

<img src="preview.jpg" alt="Tiny Wish Planet — a cute 3D New Year greeting card" width="100%" />

# Tiny Wish Planet

Make your friend their own tiny 3D New Year planet.  
Type their name, pick an adorable buddy, write a wish, and share a magic link.

[![Live Demo](https://img.shields.io/badge/Live%20Demo-wish.mylittlepet.in-ff5c8f?style=for-the-badge)](https://wish.mylittlepet.in/)
[![Hosted on Cloudflare Pages](https://img.shields.io/badge/Hosted%20on-Cloudflare%20Pages-f38020?style=for-the-badge&logo=cloudflare&logoColor=white)](https://pages.cloudflare.com/)
[![Built with Three.js](https://img.shields.io/badge/3D-Three.js-2c1a47?style=for-the-badge&logo=three.js&logoColor=white)](https://threejs.org/)

**[✨ Create a Tiny Planet Now →](https://wish.mylittlepet.in/)**

</div>

---

## Features

- **5 Animated 3D Buddies** — Choose between **Bunny**, **Kitty**, **Panda**, **Puppy**, or **Penguin**, each with party hats, waving animations, blinking eyes, and sparklers.
- **Fireworks That Spell Their Name** — Opening the animated envelope reveals a spinning 3D planet with fireworks that literally write your friend's name across the night sky.
- **Interactive Tiny World** — Tap the buddy, open 3 surprise gift boxes (plus a bonus hug finale!), wake the sleepy moon, spin the stars, pop heart balloons, blow out the cake, flicker the cozy house lights, or tap the grass to plant flowers.
- **Synthesized Music Box** — Plays *Auld Lang Syne* using the Web Audio API (no MP3 downloads required) with a mute toggle.
- **Built for Sharing** — One-tap **Send on WhatsApp**, **Copy link**, native **Share**, and a **9:16 Story/Status poster image** (`1080×1920` JPEG) generator.
- **Send One Back Loop** — Recipients get a pre-filled *"Send one back"* button with names automatically swapped.
- **Automatic Countdown & Midnight Finale** — Counts down to the New Year in each viewer's local timezone and triggers a fireworks finale at midnight.
- **Safe Quick-Wish Presets** — Quick wish pills clearly indicate presets and protect typed custom wishes with a two-tap replace guard + **Undo**.
- **Ultra-Short Links + Instant Previews** — Creates 6-character links like `wish.mylittlepet.in/#c/k8x2mP` stored in Cloudflare D1 so Instagram DMs and WhatsApp show the full preview banner on the very first send. Automatically falls back to compact `#p...` hash links if offline or over quota, and keeps legacy `/c/...` and `#to=...` links working.
- **Privacy-First Analytics** — Uses cookie-free **Cloudflare Web Analytics** for visitor stats and anonymous aggregate event counters (`card_created`, `envelope_opened`, `wa_share`, `link_copy`, `native_share`, `poster_saved`) in Cloudflare D1 — zero IP addresses or tracking profiles stored.

## How It Works

1. Open **[wish.mylittlepet.in](https://wish.mylittlepet.in/)**.
2. Enter your friend's name, your name, pick a buddy, and write a wish (or pick one of the quick wish presets).
3. Tap **Make their planet ♥** — preview the envelope or hit **Share now** to jump straight to sharing.
4. Send via **WhatsApp**, **Copy link**, **Share**, or save the **9:16 Story poster**.

## Creator Credit (Optional)

To show your Instagram handle on every card footer and saved Story poster, open `src/page.html`, set:

```js
window.MY_INSTA = "@yourname";
```

Then run `python build.py`, commit, and push. Leave it as `""` to keep cards clean without a handle.

## Project Structure

```text
WishPlanet/
├── index.html        # Built single-file bundle served to users
├── preview.jpg       # 1200×630 Open Graph social share banner
├── three.min.js      # Self-hosted Three.js r128 (with SRI CDN fallback)
├── _headers          # Cloudflare Pages cache & security headers
├── wrangler.jsonc    # Optional Wrangler config (Workers Static Assets)
├── .assetsignore     # Excludes source/dev files from Workers assets
├── build.py          # Joins src/* into index.html
└── src/
    ├── page.html     # HTML markup, styles, and meta tags
    ├── 00-util.js    # Helpers, grapheme splitting, URL encoding
    ├── 10-paint.js   # Toon shading, hand-drawn ink outlines, puffy shapes
    ├── 20-buddy.js   # Procedural 3D buddies (bunny, kitty, panda, puppy, penguin)
    ├── 30-world.js   # Planet, baked ground texture, house, tree, cake, moon, stars
    ├── 40-fireworks.js # Particles, shaped bursts, and sky name writing
    ├── 50-sound.js   # Web Audio API music box & sound effects
    ├── 60-show.js    # Reveal choreography, gift surprises, midnight finale
    ├── 70-ui.js      # Forms, envelope, sharing, quick-wish guard, poster export
    └── 90-main.js    # Boot, font repaint, and adaptive frame loop
```

## Development

No npm build step required — just Python 3:

```bash
# Edit files in src/, then rebuild index.html:
python build.py

# Run locally:
python -m http.server 8000
```

## Deployment

Hosted on **[Cloudflare Pages](https://wish.mylittlepet.in/)** (free unlimited static requests, auto-deploys from `main`):

- **Custom domain:** `https://wish.mylittlepet.in/` *(also served on `tinywishplanet.pages.dev`)*
- **Production branch:** `main`
- **Build command:** `mkdir -p dist && cp index.html preview.jpg three.min.js _headers robots.txt sitemap.xml llms.txt manifest.webmanifest dist/`
- **Build output directory:** `dist`

> If you attach a custom domain later, update `og:url`, `og:image`, and `twitter:image` in `src/page.html`, run `python build.py`, and push so WhatsApp/Instagram link previews stay in sync.

- **Live event counters:** [`https://wish.mylittlepet.in/api/stats`](https://wish.mylittlepet.in/api/stats) (append `?format=json` for raw JSON)
- **Visitor analytics:** Cloudflare Dashboard → **Analytics & Logs → Web Analytics** (`tinywishplanet.pages.dev`)

---

<div align="center">
Made with ♥ for New Year 2027 · <a href="https://wish.mylittlepet.in/">wish.mylittlepet.in</a>
</div>
