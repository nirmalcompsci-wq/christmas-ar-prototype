import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js';
import { ARButton } from 'https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/webxr/ARButton.js';

const $ = (id) => document.getElementById(id);
const startButton = $('startButton');
const statusPill = $('statusPill');
const supportNote = $('supportNote');
const arOverlay = $('arOverlay');
const arMessage = $('arMessage');
const reticleHint = $('reticleHint');
const placedCount = $('placedCount');
const toast = $('toast');
const exitButton = $('exitButton');
const resetButton = $('resetButton');
const depthStatus = $('depthStatus');

let renderer, scene, camera, reticle, hitTestSource = null, hitTestSourceRequested = false;
let placedGem = null, arButton = null, depthTexture = null, depthMaterial = null;
let depthAvailable = false, depthWarned = false, lastDepthCheck = 0;

function showToast(message) {
  toast.textContent = message;
  toast.classList.remove('hidden');
  clearTimeout(showToast.timer);
  showToast.timer = setTimeout(() => toast.classList.add('hidden'), 3200);
}
function setStatus(text, good = false) {
  statusPill.textContent = text;
  statusPill.style.color = good ? '#7de3ac' : '#aab5c7';
}
function setDepthStatus(text, good = false) {
  depthStatus.textContent = text;
  depthStatus.className = good ? 'capability good' : 'capability';
}

function addDepthOcclusion(material) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.realDepthMap = { value: null };
    shader.uniforms.realDepthSize = { value: new THREE.Vector2(1, 1) };
    shader.uniforms.realDepthScale = { value: 1 };
    shader.uniforms.realDepthEnabled = { value: 0 };
    shader.vertexShader = shader.vertexShader.replace(
      '#include <common>',
      '#include <common>\nvarying float vGemViewDepth;'
    ).replace(
      '#include <project_vertex>',
      '#include <project_vertex>\nvGemViewDepth = -mvPosition.z;'
    );
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <common>',
      '#include <common>\nuniform sampler2D realDepthMap;\nuniform vec2 realDepthSize;\nuniform float realDepthScale;\nuniform float realDepthEnabled;\nvarying float vGemViewDepth;'
    ).replace(
      '#include <dithering_fragment>',
      `if (realDepthEnabled > 0.5) {
        vec2 depthUv = gl_FragCoord.xy / max(realDepthSize, vec2(1.0));
        float measuredDepth = texture2D(realDepthMap, depthUv).r * realDepthScale;
        if (measuredDepth > 0.05 && vGemViewDepth > measuredDepth + 0.035) discard;
      }
      #include <dithering_fragment>`
    );
    material.userData.depthShader = shader;
  };
  material.customProgramCacheKey = () => 'christmas-ar-depth-occlusion-v1';
}

function makeGem() {
  const group = new THREE.Group();
  const material = new THREE.MeshPhysicalMaterial({
    color: 0x8758ff, metalness: 0.22, roughness: 0.1,
    transmission: 0.08, thickness: 0.8, clearcoat: 1,
    emissive: 0x3510a8, emissiveIntensity: 1.45
  });
  addDepthOcclusion(material);
  const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.105, 1), material);
  crystal.scale.set(0.8, 1.25, 0.8);
  group.add(crystal);
  const halo = new THREE.Mesh(
    new THREE.TorusGeometry(0.17, 0.006, 8, 64),
    new THREE.MeshBasicMaterial({ color: 0xa98aff, transparent: true, opacity: 0.82 })
  );
  halo.rotation.x = Math.PI / 2.5;
  group.add(halo);
  const light = new THREE.PointLight(0x956bff, 1.5, 1.1);
  light.position.set(0, 0.12, 0);
  group.add(light);
  group.userData.crystal = crystal;
  group.userData.halo = halo;
  return group;
}

function resetGem() {
  if (placedGem && scene) {
    scene.remove(placedGem);
    placedGem.traverse(obj => {
      obj.geometry?.dispose();
      if (obj.material) (Array.isArray(obj.material) ? obj.material : [obj.material]).forEach(m => m.dispose());
    });
  }
  placedGem = null;
  placedCount.textContent = 'No gem placed';
  arMessage.textContent = 'Move your phone slowly to scan a surface';
  reticleHint.classList.remove('hidden');
}

function placeGem() {
  if (!reticle?.visible) {
    showToast('No surface detected yet. Scan the ground or a flat surface slowly.');
    return;
  }
  if (placedGem) scene.remove(placedGem);
  placedGem = makeGem();
  placedGem.position.setFromMatrixPosition(reticle.matrix);
  placedGem.quaternion.setFromRotationMatrix(reticle.matrix);
  scene.add(placedGem);
  placedCount.textContent = '✦ Gem placed · tap Reset to move it';
  arMessage.textContent = 'Gem placed — walk around the obstacle';
  reticleHint.classList.add('hidden');
  showToast('Gem placed. Try moving behind a tree or desk.');
}

function updateDepth(frame, referenceSpace) {
  if (!frame || !renderer?.xr) return;
  const session = renderer.xr.getSession();
  if (!session || !session.enabledFeatures?.includes('depth-sensing')) {
    if (!depthWarned) {
      setDepthStatus('Depth occlusion unavailable on this device/browser');
      depthWarned = true;
    }
    return;
  }
  const pose = frame.getViewerPose(referenceSpace);
  if (!pose?.views?.length) return;
  // WebXR depth information is device/browser dependent. CPU depth is requested
  // so it can be uploaded as a Three.js DataTexture for this prototype.
  const info = frame.getDepthInformation(pose.views[0]);
  if (!info?.data || !info.width || !info.height) {
    if (performance.now() - lastDepthCheck > 4000) {
      setDepthStatus('Depth feature enabled; waiting for depth data');
      lastDepthCheck = performance.now();
    }
    return;
  }
  const data = info.data;
  const values = new Float32Array(info.width * info.height);
  const scale = info.rawValueToMeters || 1;
  for (let i = 0; i < values.length; i++) values[i] = data[i] * scale;
  if (!depthTexture || depthTexture.image.width !== info.width || depthTexture.image.height !== info.height) {
    depthTexture?.dispose();
    depthTexture = new THREE.DataTexture(values, info.width, info.height, THREE.RedFormat, THREE.FloatType);
    depthTexture.minFilter = THREE.NearestFilter;
    depthTexture.magFilter = THREE.NearestFilter;
    depthTexture.generateMipmaps = false;
    depthTexture.needsUpdate = true;
  } else {
    depthTexture.image.data = values;
    depthTexture.needsUpdate = true;
  }
  const shader = placedGem?.userData?.crystal?.material?.userData?.depthShader;
  if (shader) {
    shader.uniforms.realDepthMap.value = depthTexture;
    shader.uniforms.realDepthSize.value.set(info.width, info.height);
    shader.uniforms.realDepthScale.value = 1;
    shader.uniforms.realDepthEnabled.value = 1;
  }
  depthAvailable = true;
  setDepthStatus('Depth data detected · occlusion experimental', true);
}

async function startAR() {
  if (!navigator.xr) {
    showToast('WebXR is unavailable. Try Chrome on an ARCore-supported Android phone.');
    return;
  }
  const supported = await navigator.xr.isSessionSupported('immersive-ar').catch(() => false);
  if (!supported) {
    showToast('This phone/browser does not support immersive AR.');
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
    renderer.toneMappingExposure = 1.12;
    document.body.appendChild(renderer.domElement);

    scene.add(new THREE.HemisphereLight(0xe7edff, 0x29203d, 1.55));
    const key = new THREE.DirectionalLight(0xffffff, 1.1);
    key.position.set(1, 3, 2);
    scene.add(key);
    reticle = new THREE.Mesh(
      new THREE.RingGeometry(0.075, 0.095, 40),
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
      optionalFeatures: ['dom-overlay', 'anchors', 'depth-sensing'],
      domOverlay: { root: document.body },
      depthSensing: { usagePreference: ['cpu-optimized'], dataFormatPreference: ['float32'] }
    });
    arButton.style.display = 'none';
    document.body.appendChild(arButton);

    renderer.setAnimationLoop((timestamp, frame) => {
      if (frame) {
        const referenceSpace = renderer.xr.getReferenceSpace();
        const activeSession = renderer.xr.getSession();
        if (!hitTestSourceRequested) {
          activeSession.requestReferenceSpace('viewer').then(viewerSpace =>
            activeSession.requestHitTestSource({ space: viewerSpace }).then(source => { hitTestSource = source; }).catch(() => {})
          ).catch(() => {});
          hitTestSourceRequested = true;
        }
        if (hitTestSource) {
          const results = frame.getHitTestResults(hitTestSource);
          if (results.length) {
            const pose = results[0].getPose(referenceSpace);
            if (pose) { reticle.visible = true; reticle.matrix.fromArray(pose.transform.matrix); }
          } else reticle.visible = false;
        }
        updateDepth(frame, referenceSpace);
      }
      if (placedGem) {
        placedGem.userData.crystal.rotation.y += 0.009;
        placedGem.userData.halo.rotation.z += 0.006;
      }
      renderer.render(scene, camera);
    });

    renderer.xr.addEventListener('sessionstart', () => {
      setStatus('AR active', true);
      arMessage.textContent = 'Scan a surface, then tap to place the gem';
      setDepthStatus('Checking device depth support…');
    });
    renderer.xr.addEventListener('sessionend', cleanupAR);
    arButton.click();
    arOverlay.classList.remove('hidden');
    document.body.classList.add('ar-active');
    setStatus('AR starting…', true);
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
    renderer.domElement?.remove();
  }
  depthTexture?.dispose();
  depthTexture = null;
  arButton?.remove();
  renderer = scene = camera = reticle = arButton = placedGem = null;
  hitTestSource = null;
  hitTestSourceRequested = false;
  depthAvailable = false;
  depthWarned = false;
  arOverlay.classList.add('hidden');
  document.body.classList.remove('ar-active');
  startButton.disabled = false;
  startButton.textContent = '✦ Start AR experience';
  setStatus('Ready to test');
  setDepthStatus('Not tested');
}

startButton.addEventListener('click', startAR);
exitButton.addEventListener('click', () => {
  const activeSession = renderer?.xr?.getSession();
  if (activeSession) activeSession.end(); else cleanupAR();
});
resetButton.addEventListener('click', resetGem);

if (!window.isSecureContext) {
  setStatus('HTTPS required');
  supportNote.textContent = 'AR requires HTTPS (localhost is allowed for development).';
} else if (!navigator.xr) {
  setStatus('WebXR unavailable');
  supportNote.textContent = 'Open in Chrome on an ARCore-supported Android phone. Browser support varies.';
} else {
  setStatus('Checking device…');
  navigator.xr.isSessionSupported('immersive-ar').then(ok => setStatus(ok ? 'AR supported' : 'AR not supported', ok)).catch(() => setStatus('AR availability unknown'));
}
