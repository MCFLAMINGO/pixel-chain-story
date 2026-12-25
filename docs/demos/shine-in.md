# Shine in — non-tech front door

**For:** someone who found Pixel and thinks “that would help my site or file.”  
**Not for:** operators wiring DNS/rsync (that’s `/continuity` backstage).

## Story

1. Keep what you already have.
2. Finish your website or file however you already do.
3. Press **Shine in**.
4. See the fingerprint — no rewrite, no `pixel init`.

Shop owners start at `/shop`: keep your page; if it goes dark, a customer can still pay at the booth and get a receipt. Lab only. Pixel does not host the page or take over DNS.

## Run

```bash
bun run dev
```

Open [http://localhost:8080/shine](http://localhost:8080/shine)  
Shop door: [http://localhost:8080/shop](http://localhost:8080/shop)

Also linked from the live field (`/` → **Keep your page** / **Keep what you already have**), `/doors`, and Lab.

Shortcuts:

- **Try with real McFlamingo** — origin `www.mcflamingo.com` (self-hosted; `/order` hands off to Toast); Continuity digest from live HTML or homepage snapshot
- After success → Continuity desk for till / chaos drill (operator tools)

## Honesty

Lab: Continuity record stays in this browser (`localStorage`).  
Not public DNS failover. Not “Pixel replaces AWS compute.”
