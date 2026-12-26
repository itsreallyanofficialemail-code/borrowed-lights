# Borrowed Light

A co-op browser game with 100 levels for up to 8 friends. Everything Cloudflare serves is in `public/`. There is no build step.

## Get it on your computer

```
git clone https://github.com/itsreallyanofficialemail-code/borrowed-lights.git
```

## Connect it to Cloudflare Pages (once)

1. In Cloudflare open **Workers & Pages**, then **Create application**. Follow the link to Pages and choose **Import an existing Git repository**.
2. Pick this repo and press **Begin setup**.
3. Production branch: `main`. Framework preset: none. Build command: `exit 0`. Build output directory: `public`. Then **Save and Deploy**.
4. Make a D1 database named `borrowed-light` and leave it empty. In the project open **Settings**, **Bindings**, and add it as a D1 database with the variable name `DB`.
5. In **Settings**, **Variables and Secrets**, add `METERED_API_KEY` with your Metered key and press **Encrypt**. Never put the key in this repo.
6. If your Metered address isn't `borrowed-light.metered.live`, add it there too, as `METERED_DOMAIN`.
7. Steps 4 to 6 count from the next deploy on, so run the latest deployment again.
8. Open your address with `/health` at the end. Three green boxes mean all is well.

A project connected to Git can't be switched to uploading a zip later.

## Party links

The address of a party is your site's address, a slash and the party's name. Opening it leads into that party. Don't add a `404.html`: without one, Cloudflare Pages answers these addresses with the game.

## Every change after that

Change the files in `public/`, then:

```
git add .
git commit -m "What changed"
git push
```

Cloudflare then puts the new version online by itself.

## Credits

- Heroes, monsters, castle and graveyard: Kay Lousberg (KayKit), CC0
- Icons: Phosphor Icons, MIT
- Buttons, boxes, stars and sparks: Kenney, CC0
- Lettering: Bricolage Grotesque by the Bricolage Grotesque Project Authors, OFL 1.1
