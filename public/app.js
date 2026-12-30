import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js';
import { ARButton } from 'https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/webxr/ARButton.js';

const startButton = document.querySelector('#startButton');
const statusPill = document.querySelector('#statusPill');
const supportNote = document.querySelector('#supportNote');
const arOverlay = document.querySelector('#arOverlay');
const arMessage = document.querySelector('#arMessage');
const reticleHint = document.querySelector('#reticleHint');
const placedCount = document.querySelector('#placedCount');
const toast = document.querySelector('#toast');
const exitButton = document.querySelector('#exitButton');
const resetButton = document.querySelector('#resetButton');

let renderer, scene, camera, reticle, hitTestSource = null, hitTestSourceRequested = false;
let placedGem = null, arButton = null, session = null;

function showToast(message) {
  toast.textContent = message;
  toast.classList.remove('hidden');
  clearTimeout(showToast.timer);
  showToast.timer = setTimeout(() => toast.classList.add('hidden'), 2600);
}

function setStatus(text, good = false) {
  statusPill.textContent = text;
  statusPill.style.color = good ? '#7de3ac' : '#aab5c7';
}

function makeGem() {
  const group = new THREE.Group();
  const geometry = new THREE.OctahedronGeometry(0.105, 0);
  const material = new THREE.MeshPhysicalMaterial({
    color: 0x7a4cff, metalness: 0.28, roughness: 0.12,
    transmission: 0.12, thickness: 0.7, clearcoat: 1, clearcoatRoughness: 0.08,
    emissive: 0x3510a8, emissiveIntensity: 1.5
  });
  const crystal = new THREE.Mesh(geometry, material);
  crystal.scale.set(0.8, 1.25, 0.8);
  group.add(crystal);

  const halo = new THREE.Mesh(
    new THREE.TorusGeometry(0.17, 0.006, 8, 64),
    new THREE.MeshBasicMaterial({ color: 0x9e7bff, transparent: true, opacity: 0.85 })
  );
  halo.rotation.x = Math.PI / 2.5;
  group.add(halo);

  const light = new THREE.PointLight(0x956bff, 1.8, 1.4);
  light.position.set(0, 0.12, 0);
  group.add(light);
  group.userData.crystal = crystal;
  group.userData.halo = halo;
  return group;
}

function resetGem() {
  if (placedGem) {
    scene.remove(placedGem);
    placedGem.traverse(obj => {
      if (obj.geometry) obj.geometry.dispose();
      if (obj.material) {
        if (Array.isArray(obj.material)) obj.material.forEach(m => m.dispose());
        else obj.material.dispose();
      }
    });
    placedGem = null;
  }
  placedCount.textContent = 'No gem placed';
  arMessage.textContent = 'Move your phone to find a surface';
  reticleHint.classList.remove('hidden');
}

function placeGem() {
  if (!reticle.visible) {
    showToast('Scan slowly until the surface reticle appears.');
    return;
  }
  if (placedGem) scene.remove(placedGem);
  placedGem = makeGem();
  placedGem.position.setFromMatrixPosition(reticle.matrix);
  placedGem.quaternion.setFromRotationMatrix(reticle.matrix);
  scene.add(placedGem);
  placedCount.textContent = '✦ Magic gem placed';
  arMessage.textContent = 'Gem placed — walk around it';
  reticleHint.classList.add('hidden');
  showToast('Magic gem placed! Walk around to inspect it.');
}

async function startAR() {
  if (!navigator.xr) {
    showToast('WebXR is unavailable in this browser. Try an ARCore-supported Android phone with Chrome.');
    return;
  }
  const supported = await navigator.xr.isSessionSupported('immersive-ar').catch(() => false);
  if (!supported) {
    showToast('This phone/browser does not currently support immersive AR.');
    return;
  }

  startButton.disabled = true;
  startButton.textContent = 'Preparing AR…';
  try {
    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera();
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.xr.enabled = true;
    renderer.xr.setReferenceSpaceType('local');
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    document.body.appendChild(renderer.domElement);

    scene.add(new THREE.HemisphereLight(0xddeaff, 0x29203d, 1.6));
    const key = new THREE.DirectionalLight(0xffffff, 1.2);
    key.position.set(1, 3, 2);
    scene.add(key);

    reticle = new THREE.Mesh(
      new THREE.RingGeometry(0.075, 0.095, 32),
      new THREE.MeshBasicMaterial({ color: 0xffd36b, side: THREE.DoubleSide })
    );
    reticle.rotation.x = -Math.PI / 2;
    reticle.matrixAutoUpdate = false;
    reticle.visible = false;
    scene.add(reticle);

    const controller = renderer.xr.getController(0);
    controller.addEventListener('select', placeGem);
    scene.add(controller);

    arButton = ARButton.createButton(renderer, {
      requiredFeatures: ['hit-test'],
      optionalFeatures: ['dom-overlay'],
      domOverlay: { root: document.body }
    });
    arButton.style.display = 'none';
    document.body.appendChild(arButton);

    renderer.setAnimationLoop((timestamp, frame) => {
      if (frame) {
        const referenceSpace = renderer.xr.getReferenceSpace();
        const sessionNow = renderer.xr.getSession();
        if (!hitTestSourceRequested) {
          sessionNow.requestReferenceSpace('viewer').then(viewerSpace => {
            sessionNow.requestHitTestSource({ space: viewerSpace }).then(source => { hitTestSource = source; }).catch(() => {});
          }).catch(() => {});
          hitTestSourceRequested = true;
        }
        if (hitTestSource) {
          const results = frame.getHitTestResults(hitTestSource);
          if (results.length) {
            const pose = results[0].getPose(referenceSpace);
            if (pose) {
              reticle.visible = true;
              reticle.matrix.fromArray(pose.transform.matrix);
            }
          } else {
            reticle.visible = false;
          }
        }
      }
      if (placedGem) {
        placedGem.userData.crystal.rotation.y += 0.012;
        placedGem.userData.halo.rotation.z += 0.008;
      }
      renderer.render(scene, camera);
    });

    arButton.click();
    arOverlay.classList.remove('hidden');
    document.body.classList.add('ar-active');
    setStatus('AR starting…', true);
    renderer.xr.addEventListener('sessionstart', () => {
      session = renderer.xr.getSession();
      session.addEventListener('end', cleanupAR, { once: true });
      setStatus('AR active', true);
      arMessage.textContent = 'Move your phone to find a surface';
    });
  } catch (error) {
    console.error(error);
    showToast(`Could not start AR: ${error.message || 'unknown error'}`);
    cleanupAR();
  }
}

function cleanupAR() {
  if (renderer) {
    renderer.setAnimationLoop(null);
    renderer.dispose();
    renderer.domElement.remove();
  }
  if (arButton) arButton.remove();
  renderer = scene = camera = reticle = arButton = session = null;
  hitTestSource = null;
  hitTestSourceRequested = false;
  placedGem = null;
  arOverlay.classList.add('hidden');
  document.body.classList.remove('ar-active');
  startButton.disabled = false;
  startButton.textContent = '✦ Start AR experience';
  setStatus('Ready to test');
}

startButton.addEventListener('click', startAR);
exitButton.addEventListener('click', () => {
  const activeSession = renderer?.xr?.getSession();
  if (activeSession) activeSession.end(); else cleanupAR();
});
resetButton.addEventListener('click', resetGem);

if (!window.isSecureContext) {
  setStatus('HTTPS required');
  supportNote.textContent = 'AR requires a secure HTTPS connection (localhost is allowed for development).';
} else if (!navigator.xr) {
  setStatus('WebXR unavailable');
  supportNote.textContent = 'Open this page in Chrome on an ARCore-supported Android phone. Some browsers do not expose WebXR AR.';
} else {
  setStatus('Checking WebXR…');
  navigator.xr.isSessionSupported('immersive-ar').then(ok => setStatus(ok ? 'AR supported' : 'AR not supported', ok)).catch(() => setStatus('AR availability unknown'));
}
