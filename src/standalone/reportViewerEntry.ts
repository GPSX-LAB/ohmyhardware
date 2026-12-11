import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { ProductSpec } from '../types/spec';
import {
  type CameraPresetId,
  buildHardwareAssembly3D,
  computeCameraPresetVector,
  createContactShadowTexture,
  disposeObject3D,
} from '../utils/hardware3DBuilder';

function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

interface StandaloneViewerApi {
  setExploded: (val: number) => void;
  setXray: (val: boolean) => void;
  setCameraPreset: (preset: CameraPresetId) => void;
  reset: () => void;
}

declare global {
  interface Window {
    mountOhMyHardwareThreeViewer?: (
      container: HTMLElement,
      spec: ProductSpec,
    ) => StandaloneViewerApi | null;
  }
}

window.mountOhMyHardwareThreeViewer = function mountOhMyHardwareThreeViewer(
  container: HTMLElement,
  spec: ProductSpec,
): StandaloneViewerApi | null {
  try {
    const isSoftwareGl = detectSoftwareWebGL();
    const width = Math.max(260, container.clientWidth || 540);
    const height = Math.max(260, container.clientHeight || 360);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0d1219);
    scene.fog = new THREE.FogExp2(0x0d1219, 0.018);

    const aspect = width / height;
    const camera = new THREE.PerspectiveCamera(36, aspect, 0.1, 140);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    container.innerHTML = '';
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.cursor = 'grab';
    container.appendChild(renderer.domElement);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTex = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmremGenerator.dispose();

    const hemi = new THREE.HemisphereLight(0xd4e6ff, 0x334155, 0.92);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff5e4, 1.55);
    keyLight.position.set(7, 11, 8);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x7dd3fc, 0.78);
    rimLight.position.set(-8, 4, -7);
    scene.add(rimLight);

    const underFillLight = new THREE.DirectionalLight(0xcbd5e1, 0.55);
    underFillLight.position.set(2, -9, 5);
    scene.add(underFillLight);

    const groundY = -1.95;
    const grid = new THREE.GridHelper(28, 28, 0x2563eb, 0x1a2434);
    grid.position.y = groundY;
    scene.add(grid);

    const shadowTex = createContactShadowTexture();
    const shadowDisc = new THREE.Mesh(
      new THREE.CircleGeometry(3.4, 36),
      new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        depthWrite: false,
        opacity: 0.5,
      }),
    );
    shadowDisc.rotation.x = -Math.PI / 2;
    shadowDisc.position.y = groundY + 0.015;
    scene.add(shadowDisc);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.08;
    controls.minDistance = 2.4;
    controls.maxDistance = 22;

    const assemblyHolder = new THREE.Group();
    scene.add(assemblyHolder);

    let currentExploded = 0;
    let currentXray = false;
    let built: ReturnType<typeof buildHardwareAssembly3D> | null = null;
    let renderScheduled = false;

    function applyExploded() {
      if (!built) return;
      const L = built.layers;
      L.topCover.position.z = currentExploded * 2.25;
      L.display.position.z = currentExploded * 1.15;
      L.pcb.position.z = 0;
      L.battery.position.z = -currentExploded * 1.1;
      L.bottomCover.position.z = -currentExploded * 2.2;
    }

    function requestRender() {
      if (renderScheduled) return;
      renderScheduled = true;
      requestAnimationFrame(() => {
        renderScheduled = false;
        controls.update();
        renderer.render(scene, camera);
      });
    }

    function rebuild() {
      disposeObject3D(assemblyHolder);
      assemblyHolder.clear();
      built = buildHardwareAssembly3D(spec, {
        xray: currentXray,
        isSoftwareGl,
        maxAnisotropy: renderer.capabilities.getMaxAnisotropy(),
      });
      assemblyHolder.add(built.root);
      shadowDisc.scale.setScalar(Math.max(0.85, built.deviceWidthW * 0.44));
      applyExploded();
      requestRender();
    }

    function setCameraPreset(preset: CameraPresetId) {
      const targetY = built ? built.assemblyY : 0;
      const vec = computeCameraPresetVector(preset, spec.enclosure, targetY, camera.aspect);
      camera.position.copy(vec.pos);
      controls.target.copy(vec.target);
      controls.update();
      requestRender();
    }

    rebuild();
    setCameraPreset('iso');

    controls.addEventListener('change', requestRender);
    window.addEventListener('resize', () => {
      const w = Math.max(200, container.clientWidth);
      const h = Math.max(200, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      requestRender();
    });

    return {
      setExploded(val: number) {
        currentExploded = Math.max(0, Math.min(1, val));
        applyExploded();
        requestRender();
      },
      setXray(val: boolean) {
        currentXray = !!val;
        rebuild();
      },
      setCameraPreset,
      reset() {
        currentExploded = 0;
        currentXray = false;
        rebuild();
        setCameraPreset('iso');
      },
    };
  } catch (err) {
    console.warn('OhMyHardware Three.js standalone viewer fallback triggered:', err);
    return null;
  }
};
