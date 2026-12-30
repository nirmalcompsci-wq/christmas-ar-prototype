# Christmas AR Laboratory — first prototype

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

Open `http://localhost:3000` on the development machine. For a phone test, deploy to an HTTPS host or use a secure development tunnel. The phone and browser must support WebXR immersive AR.

## Controls
1. Tap **Start AR experience**.
2. Accept camera/motion permissions if prompted.
3. Slowly move the phone to scan a textured ground or tabletop.
4. When the gold reticle appears, tap the screen to place the gem.
5. Walk around the gem to inspect it from different angles.
6. Tap **Reset gem** to place it again.

## What this prototype proves
- WebXR immersive AR session startup
- Real-world surface hit testing
- Tap-to-place a Three.js 3D object
- Basic 3D animation and lighting

## Known limitations
- This prototype places a gem in the current AR session only. It does not save or share persistent anchors between phones or visits.
- WebXR AR support varies by Android model, Chrome version, Google Play Services for AR version, and browser policy.
- For the BHEL game, the next step is a persistent visual-positioning approach (for example, VPS or image-marker recognition) plus server-side collection validation.
- The demo is a prototype, not a production child-facing application. Add parental consent, safe-zone rules, privacy controls, and abuse prevention before an event.

## Netlify
This starter is a conventional Express server, not a Netlify Functions build. Netlify's standard static hosting does not run a continuously listening Express server. To deploy on Netlify, convert the API routes to Netlify Functions or use a supported server deployment mode. The static client in `public/` can also be hosted on Netlify while the Express API runs separately.
