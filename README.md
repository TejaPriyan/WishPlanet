# Tiny wish planet

Make your friend their own tiny New Year planet. Type their name, pick a buddy, write a wish and send the link. They open an envelope, fireworks write their name in the sky, and there are presents to tap.

## Live Site

- **Live URL:** https://wishplanet.teja1616150.workers.dev/
- Hosted on **Cloudflare Workers Static Assets** (free and unlimited static asset requests), auto-deployed from `main` via GitHub.
- If you attach a custom domain later, update `og:url`, `og:image`, and `twitter:image` in `src/page.html`, run `python build.py`, and push.

## Send a card

1. Open your page.
2. Type your friend's name and your name, pick a buddy and write a wish.
3. Tap **Make their planet**, then **Open it** to preview or **Share now** to jump straight to sharing.
4. Tap **Send on WhatsApp**, **Copy link**, **Share**, or **Save picture** (9:16 Story/Status poster).

The entire card is stored inside the URL hash (`#...`), so nothing is sent to or saved on a server. Anyone with the link can view the card.

## Show your Instagram name on every card

Edit `src/page.html`, find:

    window.MY_INSTA = "";

Put your handle between the quotes (e.g. `"@yourname"`), run `python build.py`, and commit + push.

## Development

- Edit modular source files in `src/` and run `python build.py` to regenerate `index.html`.
- Three.js (`r128`) is self-hosted in `three.min.js` (with an SRI-verified CDN fallback) for fast, reliable mobile loads.
- `_headers` configures Cloudflare Pages edge caching and security headers.
