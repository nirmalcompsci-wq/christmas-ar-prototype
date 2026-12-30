# Christmas AR — Hidden Gem Laboratory (Prototype 2)

A minimal Node.js + Express app with a browser-based WebXR surface-placement demo. It creates a purple 3D crystal, detects real-world surfaces through WebXR hit testing, and places the crystal where the player taps.

## Requirements 
- Node.js 18+
- An ARCore-supported Android phone
- A compatible version of Google Chrome with WebXR immersive AR enabled
- HTTPS when testing on a phone (localhost is allowed for local development)

## Run locally

```bash
npm install
npm start
```

Open `http://localhost:3000`. WebXR immersive AR requires HTTPS on a deployed site (localhost is allowed for local development).

## Deploy as a static site on Netlify

For this prototype, publish the `public` directory. Leave the build command empty. The Express server is useful for local development but is not run by Netlify's static hosting.

- Base directory: blank
- Build command: blank
- Publish directory: `public`

## What this prototype tests

- WebXR immersive AR session
- Hit-test surface detection
- Tap-to-place a 3D crystal
- Experimental WebXR depth-sensing request and depth-data diagnostic
- Experimental depth-based fragment discard for the gem material

## Important limitations

1. **Occlusion is experimental.** The browser must expose WebXR `depth-sensing` and provide usable depth data. Support varies by Android device, Chrome version and ARCore capabilities. If depth data is unavailable, real objects will not occlude the gem.
2. The depth-to-screen mapping in this lightweight prototype is a best-effort mono-view implementation. It must be validated on target phones and may need device-specific calibration / per-eye viewport handling.
3. This prototype does not persist an anchor across different phones or separate visits. WebXR anchors are session-local unless a separate shared-anchor / VPS solution is added.
4. Surface placement positions the gem on detected surfaces. It does not yet let the admin position a gem behind an obstacle with a saved world coordinate.
5. No player accounts, scoring, game APIs or personal data collection are included.

## Suggested test

1. Open on an ARCore-supported Android phone in Chrome over HTTPS.
2. Start AR and scan the floor or desk until the reticle appears.
3. Tap to place the crystal.
4. Move slowly so a real tree trunk / desk edge comes between the camera and crystal.
5. Check the on-screen Depth status. If it says depth unavailable, the device/browser is not supplying the depth data needed for real-world occlusion.

Do not treat the prototype as proof that all Android phones support realistic occlusion. Test the exact devices planned for the event.
