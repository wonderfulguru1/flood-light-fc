# Floodlight FC

An unofficial fan-made browser football game: 11v11 matches in 3D (Three.js) with a 2D fallback, real club and national-team names (no crests), weather, commentary, careers (manager, player, referee, open world), European and international tournaments, replays, VAR, local multiplayer and online PvP.

## Run it

It is a static site with no build step. Serve the folder over HTTP (opening `index.html` directly from disk falls back to 2D because browsers block loading the 3D models from `file://`):

```
python3 -m http.server 8000
```

Then open http://localhost:8000.

## Files

- `index.html`: the game (UI, match engine, careers, audio, multiplayer)
- `r3d.js`: the 3D renderer (players, stadium, cameras, animations)
- `clubs.js`, `leagues2.js`, `leagues3.js`, `nations.js`: club, league (including eight African leagues) and national-team data
- `models/Xbot.glb`, `models/Xbot_lod.glb`: player model (Mixamo X Bot) and its low-detail version

## Notes

- Online PvP rooms, text-to-speech commentary and cloud saves use the `window.claude` capabilities and only work when the game runs as an artifact on claude.ai. Everything else works on any static host; online play is simply unavailable there.
- Three.js loads from the jsDelivr CDN.
- The X Bot character comes from Adobe Mixamo; check Mixamo's terms before redistributing the model files on their own.
- Club and player names are used for an unofficial fan game. No official logos or crests are included.
