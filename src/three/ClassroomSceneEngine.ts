import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { CameraPreset, ClassroomState } from '../types/classroom';
import {
  createAcDisplayTexture,
  createAcerTopTexture,
  createBackWallSymbolsTextures,
  createCeramicTileTexture,
  createCourtyardBackdropTexture,
  createDaikinLogoTexture,
  createDbrTexture,
  createDeskWoodTexture,
  createHeatmapCanvasTexture,
  createNoticeTextures,
  createProjectorScreenTexture,
  createWallPlasterTexture,
  createWalnutWoodTexture,
} from './proceduralTextures';

export type SceneDeviceAction =
  | { type: 'ac'; id: 1 | 2 }
  | { type: 'lamp'; index: number }
  | { type: 'projector' }
  | { type: 'door' }
  | { type: 'blinds' }
  | { type: 'switches' }
  | { type: 'cctv' }
  | { type: 'president' }
  | { type: 'garuda' }
  | { type: 'vice_president' }
  | { type: 'student_desk'; index: number }
  | { type: 'lecturer_desk' }
  | { type: 'screen' }
  | { type: 'smoke'; id: 1 | 2 | 3 | 4 }
  | { type: 'ap' }
  | { type: 'speaker' }
  | { type: 'temp_sensor' }
  | { type: 'lux_sensor' };

const CAMERA_PRESETS: Record<
  CameraPreset,
  { pos: [number, number, number]; target: [number, number, number] }
> = {
  overview: { pos: [2.85, 2.55, 3.95], target: [-0.55, 1.35, -1.35] },
  front: { pos: [0.0, 1.65, 2.7], target: [0.0, 1.55, -3.9] },
  ceiling: { pos: [-3.2, 1.15, 3.3], target: [0.1, 2.65, -1.2] },
  student: { pos: [-1.83, 1.25, 1.35], target: [0.0, 1.7, -4.0] },
};

// Reusable math objects (Zero GC in render loop)
const _camGoalPos = new THREE.Vector3();
const _camGoalTarget = new THREE.Vector3();
const _pointerNdc = new THREE.Vector2();
const _tempColor = new THREE.Color();

interface AcRig {
  group: THREE.Group;
  flap: THREE.Mesh;
  displayUpdater: ReturnType<typeof createAcDisplayTexture>;
  particles: THREE.Points;
  particlePositions: Float32Array;
  particleMat: THREE.PointsMaterial;
  streamMesh: THREE.Mesh;
  streamMat: THREE.MeshBasicMaterial;
}

interface LampRig {
  tubeMat: THREE.MeshStandardMaterial;
  light: THREE.PointLight;
}

interface SmokeRig {
  ledMat: THREE.MeshStandardMaterial;
  plumeGroup: THREE.Group;
  puffs: THREE.Mesh[];
  puffMat: THREE.MeshStandardMaterial;
}

interface BlindRig {
  mesh: THREE.Mesh;
  topY: number;
  fullHeight: number;
}

export class ClassroomSceneEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private isSoftwareGl: boolean;

  private frameId = 0;
  private disposed = false;
  private lastTime = performance.now();

  private state: ClassroomState;
  private onDeviceAction?: (action: SceneDeviceAction) => void;
  private onContextLostCb?: () => void;

  // Dynamic Scene References
  private acRigs: AcRig[] = [];
  private lampRigs: LampRig[] = [];
  private smokeRigs: SmokeRig[] = [];
  private blindRigs: BlindRig[] = [];
  private doorPivot!: THREE.Group;
  private projectorBeam!: THREE.Mesh;
  private projectorBeamMat!: THREE.MeshBasicMaterial;
  private projectorLensMat!: THREE.MeshStandardMaterial;
  private projectorScreenMat!: THREE.MeshStandardMaterial;
  private projectorScreenUpdater!: ReturnType<typeof createProjectorScreenTexture>;
  private apLedMat!: THREE.MeshStandardMaterial;
  private heatmapMesh!: THREE.Mesh;
  private heatmapUpdater!: ReturnType<typeof createHeatmapCanvasTexture>;

  private hemiLight!: THREE.HemisphereLight;
  private sunKeyLight!: THREE.DirectionalLight;
  private ambientFill!: THREE.AmbientLight;
  private windowLightL!: THREE.PointLight;
  private windowLightR!: THREE.PointLight;

  // Raycasting
  private raycaster = new THREE.Raycaster();
  private hitTargets: THREE.Object3D[] = [];
  private pointerDownPos = { x: 0, y: 0 };

  // Smooth camera transition
  private cameraTransitionActive = false;
  private targetPreset: CameraPreset = 'overview';

  constructor(
    container: HTMLElement,
    initialState: ClassroomState,
    callbacks: {
      onDeviceAction?: (action: SceneDeviceAction) => void;
      onContextLost?: () => void;
    },
  ) {
    this.container = container;
    this.state = initialState;
    this.onDeviceAction = callbacks.onDeviceAction;
    this.onContextLostCb = callbacks.onContextLost;

    // 1. Software WebGL detection
    this.isSoftwareGl = (() => {
      try {
        const probe = document.createElement('canvas');
        const gl = probe.getContext('webgl2');
        if (!gl) return true;
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
        const gpu = String(gl.getParameter(param));
        gl.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    // 2. Renderer
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.88;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2),
    );
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(
      container.clientWidth || window.innerWidth,
      container.clientHeight || window.innerHeight,
    );
    container.appendChild(this.renderer.domElement);

    // 3. Scene & Camera
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0f172a);
    this.scene.fog = new THREE.FogExp2(0x0f172a, 0.015);

    const aspect =
      (container.clientWidth || window.innerWidth) /
      Math.max(1, container.clientHeight || window.innerHeight);
    this.camera = new THREE.PerspectiveCamera(48, aspect, 0.1, 80);
    const initialCam = CAMERA_PRESETS[initialState.cameraPreset];
    this.camera.position.set(...initialCam.pos);

    // 4. Studio Environment Map (RoomEnvironment — subtle indoor reflections)
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.25;
    pmrem.dispose();

    // 5. Controls (Touch + Mouse)
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.target.set(...initialCam.target);
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.06;
    this.controls.minDistance = 1.6;
    this.controls.maxDistance = 11.5;
    this.controls.maxPolarAngle = Math.PI * 0.49;
    this.controls.minPolarAngle = 0.12;
    this.controls.touches = {
      ONE: THREE.TOUCH.ROTATE,
      TWO: THREE.TOUCH.DOLLY_PAN,
    };
    this.controls.addEventListener('start', () => {
      this.cameraTransitionActive = false;
    });
    this.controls.update();

    this.raycaster.layers.set(1);

    // 6. Build Entire Classroom
    this.setupLighting();
    this.buildRoomShell();
    this.buildFrontWallDetails();
    this.buildBackWallSymbols();
    this.buildDoorWithTransom();
    this.buildSideWindowsAndBlinds();
    this.buildInstancedDesksAndChairs();
    this.buildLecturerDeskAndChair();
    this.buildDaikinAcUnits();
    this.buildCeilingLamps();
    this.buildAcerProjector();
    this.buildSensorsAndPeripherals();
    this.buildThermalHeatmap();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.applyStateVisuals(this.state, 1);

    // 7. Events
    window.addEventListener('resize', this.handleResize);
    this.renderer.domElement.addEventListener(
      'pointerdown',
      this.handlePointerDown,
    );
    this.renderer.domElement.addEventListener(
      'pointermove',
      this.handlePointerMove,
    );
    this.renderer.domElement.addEventListener(
      'pointerup',
      this.handlePointerUp,
    );
    this.renderer.domElement.addEventListener(
      'webglcontextlost',
      this.handleContextLost,
    );

    this.startLoop();
  }

  private setupLighting() {
    this.hemiLight = new THREE.HemisphereLight(0xeef6ff, 0xcbc5b9, 0.36);
    this.hemiLight.position.set(0, 3.3, 0);
    this.scene.add(this.hemiLight);

    this.ambientFill = new THREE.AmbientLight(0xffffff, 0.12);
    this.scene.add(this.ambientFill);

    this.sunKeyLight = new THREE.DirectionalLight(0xfff6e5, 0.58);
    this.sunKeyLight.position.set(6.5, 4.2, -1.5);
    this.sunKeyLight.castShadow = !this.isSoftwareGl;
    this.sunKeyLight.shadow.mapSize.set(1024, 1024);
    this.sunKeyLight.shadow.camera.near = 0.5;
    this.sunKeyLight.shadow.camera.far = 20;
    this.sunKeyLight.shadow.camera.left = -6;
    this.sunKeyLight.shadow.camera.right = 6;
    this.sunKeyLight.shadow.camera.top = 6;
    this.sunKeyLight.shadow.camera.bottom = -6;
    this.sunKeyLight.shadow.bias = -0.0005;
    this.sunKeyLight.shadow.normalBias = 0.02;
    this.scene.add(this.sunKeyLight);

    this.windowLightR = new THREE.PointLight(0xe0f2fe, 0.65, 8.5, 1.7);
    this.windowLightR.position.set(4.1, 1.9, 0);
    this.scene.add(this.windowLightR);

    this.windowLightL = new THREE.PointLight(0xe0f2fe, 0.5, 8.5, 1.7);
    this.windowLightL.position.set(-4.1, 1.9, 0);
    this.scene.add(this.windowLightL);
  }

  private buildRoomShell() {
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    const floorTex = createCeramicTileTexture(maxAniso);
    const wallTex = createWallPlasterTexture(maxAniso);

    // 60x60cm ceramic floor (9.0m x 8.4m)
    const floorMat = new THREE.MeshStandardMaterial({
      map: floorTex,
      roughness: 0.34,
      metalness: 0.03,
    });
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(9.0, 8.4), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.scene.add(floor);

    // Ceiling (y = 3.35)
    const ceilingMat = new THREE.MeshStandardMaterial({
      color: 0xf1f5f9,
      roughness: 0.85,
      metalness: 0.0,
    });
    const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(9.0, 8.4), ceilingMat);
    ceiling.rotation.x = Math.PI / 2;
    ceiling.position.y = 3.35;
    this.scene.add(ceiling);

    // Pale ice-blue walls
    const wallMat = new THREE.MeshStandardMaterial({
      map: wallTex,
      roughness: 0.78,
      metalness: 0.02,
    });

    // Front wall (z = -4.2)
    const frontWall = new THREE.Mesh(new THREE.BoxGeometry(9.0, 3.35, 0.14), wallMat);
    frontWall.position.set(0, 1.675, -4.27);
    frontWall.receiveShadow = true;
    this.scene.add(frontWall);

    // Back wall (z = +4.2)
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(9.0, 3.35, 0.14), wallMat);
    backWall.position.set(0, 1.675, 4.27);
    backWall.receiveShadow = true;
    this.scene.add(backWall);

    // Side walls constructed with openings for windows (and left-side door)
    this.buildRightWallWithOpenings(4.5, wallMat);
    this.buildLeftWallWithOpenings(-4.5, wallMat);

    // Structural vertical pillars at center of side walls (matching Photo 3)
    const pillarGeo = new THREE.BoxGeometry(0.24, 3.35, 0.46);
    const pillarR = new THREE.Mesh(pillarGeo, wallMat);
    pillarR.position.set(4.42, 1.675, 0.0);
    pillarR.castShadow = true;
    pillarR.receiveShadow = true;
    this.scene.add(pillarR);

    const pillarL = new THREE.Mesh(pillarGeo, wallMat);
    pillarL.position.set(-4.42, 1.675, 0.18);
    pillarL.castShadow = true;
    pillarL.receiveShadow = true;
    this.scene.add(pillarL);

    // White stepped crown molding (lis plafon) around perimeter
    const moldingMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.5,
      metalness: 0.05,
    });
    const mFront = new THREE.Mesh(new THREE.BoxGeometry(9.0, 0.12, 0.08), moldingMat);
    mFront.position.set(0, 3.29, -4.16);
    const mBack = new THREE.Mesh(new THREE.BoxGeometry(9.0, 0.12, 0.08), moldingMat);
    mBack.position.set(0, 3.29, 4.16);
    const mLeft = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.12, 8.4), moldingMat);
    mLeft.position.set(-4.46, 3.29, 0);
    const mRight = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.12, 8.4), moldingMat);
    mRight.position.set(4.46, 3.29, 0);
    this.scene.add(mFront, mBack, mLeft, mRight);

    // Subtle exterior courtyard panels outside both window walls
    const courtyardTex = createCourtyardBackdropTexture(maxAniso);
    const courtyardMat = new THREE.MeshBasicMaterial({ map: courtyardTex });
    const extR = new THREE.Mesh(new THREE.PlaneGeometry(8.8, 3.2), courtyardMat);
    extR.position.set(6.2, 1.65, 0);
    extR.rotation.y = -Math.PI / 2;
    const extL = new THREE.Mesh(new THREE.PlaneGeometry(8.8, 3.2), courtyardMat);
    extL.position.set(-6.2, 1.65, 0);
    extL.rotation.y = Math.PI / 2;
    this.scene.add(extR, extL);
  }

  private buildRightWallWithOpenings(xPos: number, wallMat: THREE.Material) {
    const wx = xPos + 0.07;
    const lower = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.92, 8.4), wallMat);
    lower.position.set(wx, 0.46, 0);
    lower.receiveShadow = true;
    this.scene.add(lower);

    const upper = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.98, 8.4), wallMat);
    upper.position.set(wx, 2.86, 0);
    upper.receiveShadow = true;
    this.scene.add(upper);

    const piers: [number, number][] = [
      [-3.61, 1.18],
      [0.0, 1.75],
      [3.61, 1.18],
    ];
    for (const [pz, depth] of piers) {
      const pier = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.45, depth), wallMat);
      pier.position.set(wx, 1.645, pz);
      pier.receiveShadow = true;
      this.scene.add(pier);
    }
  }

  private buildLeftWallWithOpenings(xPos: number, wallMat: THREE.Material) {
    const wx = xPos - 0.07;
    // Lower sill under windows only (z = -2.93 -> +4.2), leaving doorway open down to floor
    const lower = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.92, 7.13), wallMat);
    lower.position.set(wx, 0.46, 0.635);
    lower.receiveShadow = true;
    this.scene.add(lower);

    // Header above doorway (z = -3.87 -> -2.93, y = 2.68 -> 3.35)
    const doorHeader = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.67, 0.94), wallMat);
    doorHeader.position.set(wx, 3.015, -3.4);
    doorHeader.receiveShadow = true;
    this.scene.add(doorHeader);

    // Header above windows & piers (z = -2.93 -> +4.2, y = 2.37 -> 3.35)
    const winHeader = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.98, 7.13), wallMat);
    winHeader.position.set(wx, 2.86, 0.635);
    winHeader.receiveShadow = true;
    this.scene.add(winHeader);

    // Full-height front corner pier (z = -4.2 -> -3.87)
    const frontCorner = new THREE.Mesh(new THREE.BoxGeometry(0.14, 3.35, 0.33), wallMat);
    frontCorner.position.set(wx, 1.675, -4.035);
    frontCorner.receiveShadow = true;
    this.scene.add(frontCorner);

    // Vertical wall piers between Door, Window 1, Structural Pillar, and Window 2
    const piers: [number, number][] = [
      [-2.575, 0.71], // switch wall pier between door (-2.93) and window 1 (-2.22)
      [0.25, 1.06], // middle pier behind structural pillar
      [3.56, 1.28], // rear corner pier
    ];
    for (const [pz, depth] of piers) {
      const pier = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.45, depth), wallMat);
      pier.position.set(wx, 1.645, pz);
      pier.receiveShadow = true;
      this.scene.add(pier);
    }
  }

  private buildFrontWallDetails() {
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    const walnutTex = createWalnutWoodTexture(maxAniso);
    const { certTex, boardTex } = createNoticeTextures(maxAniso);

    // Dark walnut wood vertical backing panel behind/below projector screen (Photo 5)
    const woodMat = new THREE.MeshStandardMaterial({
      map: walnutTex,
      roughness: 0.48,
      metalness: 0.05,
    });
    const woodPanel = new THREE.Mesh(new THREE.BoxGeometry(1.75, 2.05, 0.05), woodMat);
    woodPanel.position.set(0, 1.025, -4.18);
    woodPanel.receiveShadow = true;
    this.scene.add(woodPanel);

    // Frosted glass accent strip & black soundbar/ledge (Photo 5)
    const glassAccent = new THREE.Mesh(
      new THREE.BoxGeometry(1.75, 0.22, 0.06),
      new THREE.MeshPhysicalMaterial({
        color: 0xcbd5e1,
        roughness: 0.25,
        metalness: 0.1,
      }),
    );
    glassAccent.position.set(0, 1.16, -4.17);
    const soundbar = new THREE.Mesh(
      new THREE.BoxGeometry(1.76, 0.11, 0.08),
      new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.4, metalness: 0.3 }),
    );
    soundbar.position.set(0, 0.99, -4.15);
    this.scene.add(glassAccent, soundbar);

    // Motorized Projector Screen (Photo 5)
    const screenGroup = new THREE.Group();
    screenGroup.position.set(0, 2.15, -4.11);

    const frameMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.45,
      metalness: 0.35,
    });
    // Top roller housing
    const housing = new THREE.Mesh(new THREE.BoxGeometry(2.46, 0.1, 0.1), frameMat);
    housing.position.set(0, 0.98, 0);
    // Black outer screen border
    const backing = new THREE.Mesh(new THREE.BoxGeometry(2.36, 1.88, 0.025), frameMat);
    backing.position.set(0, 0, -0.01);
    // Projection canvas
    this.projectorScreenUpdater = createProjectorScreenTexture(maxAniso);
    this.projectorScreenMat = new THREE.MeshStandardMaterial({
      map: this.projectorScreenUpdater.texture,
      emissive: new THREE.Color(0xffffff),
      emissiveMap: this.projectorScreenUpdater.texture,
      emissiveIntensity: 0.22,
      roughness: 0.78,
    });
    const screenFace = new THREE.Mesh(
      new THREE.PlaneGeometry(2.24, 1.74),
      this.projectorScreenMat,
    );
    screenFace.position.set(0, 0, 0.005);
    // Bottom weighted pull bar
    const bottomBar = new THREE.Mesh(new THREE.BoxGeometry(2.38, 0.045, 0.05), frameMat);
    bottomBar.position.set(0, -0.95, 0.01);

    screenGroup.add(housing, backing, screenFace, bottomBar);
    this.scene.add(screenGroup);

    // Framed certificate & paper notice board on left of screen (Photo 5)
    const certFrame = new THREE.Mesh(
      new THREE.BoxGeometry(0.4, 0.52, 0.025),
      new THREE.MeshStandardMaterial({ color: 0x7c2d12, roughness: 0.4 }),
    );
    certFrame.position.set(-3.1, 1.88, -4.19);
    const certFace = new THREE.Mesh(
      new THREE.PlaneGeometry(0.34, 0.46),
      new THREE.MeshStandardMaterial({ map: certTex, roughness: 0.6 }),
    );
    certFace.position.set(-3.1, 1.88, -4.175);

    const noticeBoard = new THREE.Mesh(
      new THREE.PlaneGeometry(0.68, 0.5),
      new THREE.MeshStandardMaterial({ map: boardTex, roughness: 0.7 }),
    );
    noticeBoard.position.set(-2.35, 1.88, -4.185);

    // Vertical electrical conduit & wall switch next to screen
    const conduit = new THREE.Mesh(
      new THREE.BoxGeometry(0.03, 2.1, 0.02),
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.5 }),
    );
    conduit.position.set(-1.38, 2.25, -4.19);
    const wallSwitch = new THREE.Mesh(
      new THREE.BoxGeometry(0.09, 0.11, 0.03),
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 }),
    );
    wallSwitch.position.set(-1.42, 1.38, -4.185);

    this.scene.add(certFrame, certFace, noticeBoard, conduit, wallSwitch);

    this.registerHitbox(
      new THREE.Vector3(0, 2.08, -4.1),
      new THREE.Vector3(2.45, 2.05, 0.28),
      { type: 'screen' },
      'Layar Proyektor Bermotor',
    );
  }

  private buildBackWallSymbols() {
    // Framed President (left), Garuda Pancasila (center, slightly higher), and Vice President (right)
    // mounted on the back wall (z = +4.2) facing -Z into the classroom, matching reference photos
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    const { presidentTex, garudaTex, vicePresidentTex } =
      createBackWallSymbolsTextures(maxAniso);

    const frames: {
      x: number;
      y: number;
      w: number;
      h: number;
      tex: THREE.Texture;
      frameColor: number;
      frameMetal: number;
      action: SceneDeviceAction;
      label: string;
    }[] = [
      {
        x: 0.94,
        y: 2.66,
        w: 0.42,
        h: 0.54,
        tex: presidentTex,
        frameColor: 0x111827,
        frameMetal: 0.2,
        action: { type: 'president' },
        label: 'Foto Presiden RI',
      },
      {
        x: 0.0,
        y: 2.74,
        w: 0.44,
        h: 0.52,
        tex: garudaTex,
        frameColor: 0xb45309,
        frameMetal: 0.68,
        action: { type: 'garuda' },
        label: 'Lambang Garuda Pancasila',
      },
      {
        x: -0.94,
        y: 2.66,
        w: 0.42,
        h: 0.54,
        tex: vicePresidentTex,
        frameColor: 0xd6b88d,
        frameMetal: 0.08,
        action: { type: 'vice_president' },
        label: 'Foto Wakil Presiden RI',
      },
    ];

    frames.forEach((f) => {
      const grp = new THREE.Group();
      grp.position.set(f.x, f.y, 4.19);
      grp.rotation.y = Math.PI; // Face -Z into the classroom

      const outerBox = new THREE.Mesh(
        new THREE.BoxGeometry(f.w + 0.04, f.h + 0.04, 0.028),
        new THREE.MeshStandardMaterial({
          color: f.frameColor,
          roughness: 0.38,
          metalness: f.frameMetal,
        }),
      );
      outerBox.castShadow = !this.isSoftwareGl;

      const artPlane = new THREE.Mesh(
        new THREE.PlaneGeometry(f.w, f.h),
        new THREE.MeshStandardMaterial({
          map: f.tex,
          roughness: 0.52,
          metalness: 0.03,
        }),
      );
      artPlane.position.z = 0.016;

      grp.add(outerBox, artPlane);
      this.scene.add(grp);

      this.registerHitbox(
        new THREE.Vector3(f.x, f.y, 4.14),
        new THREE.Vector3(f.w + 0.14, f.h + 0.14, 0.24),
        f.action,
        f.label,
      );
    });
  }

  private buildDoorWithTransom() {
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    const woodTex = createWalnutWoodTexture(maxAniso);
    const darkWoodMat = new THREE.MeshStandardMaterial({
      map: woodTex,
      color: 0x5c382c,
      roughness: 0.46,
      metalness: 0.05,
    });

    // Door Frame on LEFT side wall near front corner (x = -4.5, z = -3.40) matching photos
    const frameGroup = new THREE.Group();
    frameGroup.position.set(-4.5, 0, -3.4);

    const jambFront = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.68, 0.06), darkWoodMat);
    jambFront.position.set(0, 1.34, -0.47);
    const jambRear = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.68, 0.06), darkWoodMat);
    jambRear.position.set(0, 1.34, 0.47);
    const topRail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.06, 1.0), darkWoodMat);
    topRail.position.set(0, 2.65, 0);
    const transomRail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.06, 0.94), darkWoodMat);
    transomRail.position.set(0, 2.14, 0);

    // Clear glass transom window above door
    const transomGlass = new THREE.Mesh(
      new THREE.BoxGeometry(0.02, 0.46, 0.88),
      new THREE.MeshPhysicalMaterial({
        color: 0xdbeafe,
        roughness: 0.08,
        metalness: 0.1,
        transparent: true,
        opacity: 0.42,
      }),
    );
    transomGlass.position.set(0, 2.39, 0);
    frameGroup.add(jambFront, jambRear, topRail, transomRail, transomGlass);
    this.scene.add(frameGroup);

    // Hinged Door Leaf (hinged at front jamb z = -3.84, swinging inward toward +X)
    this.doorPivot = new THREE.Group();
    this.doorPivot.position.set(-4.48, 0, -3.84);

    const doorLeaf = new THREE.Mesh(
      new THREE.BoxGeometry(0.05, 2.11, 0.88),
      darkWoodMat,
    );
    doorLeaf.position.set(0, 1.055, 0.44);
    doorLeaf.castShadow = true;

    // Silver lever handle + keyhole escutcheon on rear edge (matching Photo 2)
    const chromeMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      roughness: 0.18,
      metalness: 0.92,
    });
    const backplate = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.18, 0.04), chromeMat);
    backplate.position.set(0, 1.02, 0.8);
    const lever = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.022, 0.12), chromeMat);
    lever.position.set(0, 1.05, 0.76);

    this.doorPivot.add(doorLeaf, backplate, lever);
    this.scene.add(this.doorPivot);

    // Wall switch plates, TOA volume dial, yellow AC service cards, DBR sheet & outlet beside the door on LEFT wall
    const dbrTex = createDbrTexture(maxAniso);
    const switchBoxes: { z: number; y: number; w: number; h: number; col: number }[] = [
      { z: -2.41, y: 1.48, w: 0.085, h: 0.14, col: 0xf59e0b }, // Kartu servis kuning kanan
      { z: -2.53, y: 1.47, w: 0.075, h: 0.11, col: 0xfef3c7 }, // Volume control TOA
      { z: -2.65, y: 1.48, w: 0.08, h: 0.095, col: 0xf8fafc }, // Saklar ganda lampu
      { z: -2.78, y: 1.48, w: 0.085, h: 0.14, col: 0xf59e0b }, // Kartu servis kuning kiri
      { z: -2.56, y: 0.48, w: 0.08, h: 0.08, col: 0xf8fafc }, // Wall power outlet below
    ];
    switchBoxes.forEach((sb) => {
      const box = new THREE.Mesh(
        new THREE.BoxGeometry(0.025, sb.h, sb.w),
        new THREE.MeshStandardMaterial({ color: sb.col, roughness: 0.45 }),
      );
      box.position.set(-4.485, sb.y, sb.z);
      this.scene.add(box);
    });

    // TOA rotary dial knob & dual rocker switch detail
    const toaKnob = new THREE.Mesh(
      new THREE.CylinderGeometry(0.014, 0.016, 0.018, 12),
      new THREE.MeshStandardMaterial({ color: 0xfef9c3, roughness: 0.4 }),
    );
    toaKnob.rotation.z = Math.PI / 2;
    toaKnob.position.set(-4.468, 1.465, -2.53);
    this.scene.add(toaKnob);

    [-2.632, -2.668].forEach((rz) => {
      const rocker = new THREE.Mesh(
        new THREE.BoxGeometry(0.012, 0.048, 0.026),
        new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.35 }),
      );
      rocker.position.set(-4.47, 1.48, rz);
      this.scene.add(rocker);
    });

    // Daftar Barang Ruangan (DBR) sheet above switches
    const dbrPlate = new THREE.Mesh(
      new THREE.PlaneGeometry(0.24, 0.32),
      new THREE.MeshStandardMaterial({ map: dbrTex, roughness: 0.6 }),
    );
    dbrPlate.rotation.y = Math.PI / 2;
    dbrPlate.position.set(-4.482, 1.9, -2.6);
    this.scene.add(dbrPlate);

    // Clickable hitbox for Wall Switches, TOA Volume & DBR
    this.registerHitbox(
      new THREE.Vector3(-4.44, 1.65, -2.6),
      new THREE.Vector3(0.24, 0.85, 0.56),
      { type: 'switches' },
      'Saklar, Volume TOA & DBR',
    );

    // Clickable hitbox for Door on Left Wall
    this.registerHitbox(
      new THREE.Vector3(-4.45, 1.15, -3.4),
      new THREE.Vector3(0.35, 2.25, 1.0),
      { type: 'door' },
      'Pintu Utama Kelas',
    );
  }

  private buildSideWindowsAndBlinds() {
    const frameMat = new THREE.MeshStandardMaterial({
      color: 0x3b261d,
      roughness: 0.38,
      metalness: 0.6,
    });
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: 0xe0f2fe,
      roughness: 0.08,
      metalness: 0.05,
      transparent: true,
      opacity: 0.25,
      depthWrite: false,
    });
    const blindMat = new THREE.MeshStandardMaterial({
      color: 0xf1f5f9,
      roughness: 0.85,
      metalness: 0.0,
      transparent: true,
      opacity: 0.92,
      side: THREE.DoubleSide,
    });
    const rollerTubeMat = new THREE.MeshStandardMaterial({
      color: 0xcbd5e1,
      roughness: 0.4,
      metalness: 0.5,
    });

    const positions: { x: number; z: number; w: number; rotY: number }[] = [
      { x: 4.5, z: -1.95, w: 2.15, rotY: -Math.PI / 2 },
      { x: 4.5, z: 1.95, w: 2.15, rotY: -Math.PI / 2 },
      { x: -4.5, z: -1.25, w: 1.94, rotY: Math.PI / 2 },
      { x: -4.5, z: 1.85, w: 2.14, rotY: Math.PI / 2 },
    ];

    positions.forEach((p, idx) => {
      const winGroup = new THREE.Group();
      winGroup.position.set(p.x, 1.645, p.z);
      winGroup.rotation.y = p.rotY;

      const w = p.w;
      const h = 1.45;
      // Outer bronze aluminum frame
      const topBar = new THREE.Mesh(new THREE.BoxGeometry(w, 0.06, 0.14), frameMat);
      topBar.position.y = h / 2 - 0.03;
      const botBar = new THREE.Mesh(new THREE.BoxGeometry(w, 0.06, 0.14), frameMat);
      botBar.position.y = -h / 2 + 0.03;
      const leftBar = new THREE.Mesh(new THREE.BoxGeometry(0.06, h, 0.14), frameMat);
      leftBar.position.x = -w / 2 + 0.03;
      const rightBar = new THREE.Mesh(new THREE.BoxGeometry(0.06, h, 0.14), frameMat);
      rightBar.position.x = w / 2 - 0.03;
      const midMullion = new THREE.Mesh(new THREE.BoxGeometry(0.05, h - 0.08, 0.1), frameMat);

      const glass = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.08, h - 0.08), glassMat);

      // Roller Blind tube + animated blind sheet on interior side
      const roller = new THREE.Mesh(
        new THREE.CylinderGeometry(0.028, 0.028, w - 0.04, 12),
        rollerTubeMat,
      );
      roller.rotation.z = Math.PI / 2;
      roller.position.set(0, h / 2 - 0.05, 0.09);

      const blindGeo = new THREE.PlaneGeometry(w - 0.06, 1.0);
      // Shift geometry pivot to top edge so scaling Y drops downward cleanly
      blindGeo.translate(0, -0.5, 0);
      const blindMesh = new THREE.Mesh(blindGeo, blindMat);
      blindMesh.position.set(0, h / 2 - 0.05, 0.095);

      this.blindRigs.push({
        mesh: blindMesh,
        topY: h / 2 - 0.05,
        fullHeight: h - 0.1,
      });

      winGroup.add(topBar, botBar, leftBar, rightBar, midMullion, glass, roller, blindMesh);
      this.scene.add(winGroup);

      this.registerHitbox(
        new THREE.Vector3(p.x - Math.sign(p.x) * 0.1, 1.65, p.z),
        new THREE.Vector3(0.35, 1.45, w),
        { type: 'blinds' },
        `Jendela & Tirai ${idx + 1}`,
      );
    });
  }

  private buildInstancedDesksAndChairs() {
    // 6 columns side-by-side x 4 rows deep = 24 desks + 24 chairs (Single-file columns, NOT paired)
    const colX = [-3.05, -1.83, -0.61, 0.61, 1.83, 3.05];
    const rowZ = [-1.85, -0.45, 0.95, 2.35];
    const count = colX.length * rowZ.length; // 24
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    const deskWoodTex = createDeskWoodTexture(maxAniso);

    // Desk materials (Photo: light-wood laminate tabletop & modesty panel + white steel T-legs/apron)
    const deskWoodMat = new THREE.MeshStandardMaterial({
      map: deskWoodTex,
      roughness: 0.42,
      metalness: 0.04,
    });
    const deskWhiteMat = new THREE.MeshStandardMaterial({
      color: 0xf1f5f9,
      roughness: 0.44,
      metalness: 0.22,
    });
    const rubberMat = new THREE.MeshStandardMaterial({
      color: 0x18181b,
      roughness: 0.85,
      metalness: 0.05,
    });
    const tagMetalMat = new THREE.MeshStandardMaterial({
      color: 0xcbd5e1,
      roughness: 0.28,
      metalness: 0.82,
    });

    // Chair materials (Photo: matte black fabric cushions + mirror chrome tubular sled frame)
    const chairFabricMat = new THREE.MeshStandardMaterial({
      color: 0x191b20,
      roughness: 0.88,
      metalness: 0.02,
    });
    const chromeMat = new THREE.MeshStandardMaterial({
      color: 0xe5e7eb,
      roughness: 0.1,
      metalness: 0.96,
    });

    // Helper for rounded cushioned shapes
    const makeRoundedRectShape = (w: number, h: number, r: number) => {
      const s = new THREE.Shape();
      const hw = w / 2;
      const hh = h / 2;
      s.moveTo(-hw + r, -hh);
      s.lineTo(hw - r, -hh);
      s.quadraticCurveTo(hw, -hh, hw, -hh + r);
      s.lineTo(hw, hh - r);
      s.quadraticCurveTo(hw, hh, hw - r, hh);
      s.lineTo(-hw + r, hh);
      s.quadraticCurveTo(-hw, hh, -hw, hh - r);
      s.lineTo(-hw, -hh + r);
      s.quadraticCurveTo(-hw, -hh, -hw + r, -hh);
      return s;
    };

    // Contoured Chair Seat & Backrest geometries
    const seatGeo = new THREE.ExtrudeGeometry(makeRoundedRectShape(0.4, 0.38, 0.045), {
      depth: 0.022,
      bevelEnabled: true,
      bevelThickness: 0.012,
      bevelSize: 0.012,
      bevelSegments: 3,
    });
    seatGeo.center();
    seatGeo.rotateX(Math.PI / 2);

    const backGeo = new THREE.ExtrudeGeometry(makeRoundedRectShape(0.4, 0.27, 0.05), {
      depth: 0.02,
      bevelEnabled: true,
      bevelThickness: 0.011,
      bevelSize: 0.011,
      bevelSegments: 3,
    });
    backGeo.center();

    // Continuous Bent Chrome Cantilever Tubular Side Rail (TubeGeometry)
    const railCurve = new THREE.CatmullRomCurve3(
      [
        new THREE.Vector3(0, 0.022, 0.2),
        new THREE.Vector3(0, 0.022, -0.14),
        new THREE.Vector3(0, 0.04, -0.185),
        new THREE.Vector3(0, 0.12, -0.19),
        new THREE.Vector3(0, 0.36, -0.19),
        new THREE.Vector3(0, 0.415, -0.165),
        new THREE.Vector3(0, 0.425, -0.11),
        new THREE.Vector3(0, 0.425, 0.14),
        new THREE.Vector3(0, 0.45, 0.185),
        new THREE.Vector3(0, 0.56, 0.195),
        new THREE.Vector3(0, 0.77, 0.218),
      ],
      false,
      'centripetal',
    );
    const railGeo = new THREE.TubeGeometry(railCurve, 40, 0.011, 10, false);

    // Desk InstancedMeshes (matching photo: cream wood top + wood modesty + white steel T-legs & apron)
    const topInst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.72, 0.03, 0.5), deskWoodMat, count);
    const apronInst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.68, 0.044, 0.028), deskWhiteMat, count);
    const tagInst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.055, 0.018, 0.005), tagMetalMat, count);
    const modInst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.6, 0.31, 0.018), deskWoodMat, count);
    const colLInst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.032, 0.64, 0.14), deskWhiteMat, count);
    const colRInst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.032, 0.64, 0.14), deskWhiteMat, count);
    const armLInst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.036, 0.042, 0.45), deskWhiteMat, count);
    const armRInst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.036, 0.042, 0.45), deskWhiteMat, count);
    const footLInst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.036, 0.042, 0.46), deskWhiteMat, count);
    const footRInst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.036, 0.042, 0.46), deskWhiteMat, count);
    const deskGlideInst = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.016, 0.018, 0.016, 10),
      rubberMat,
      count * 4,
    );

    // Chair InstancedMeshes
    const seatInst = new THREE.InstancedMesh(seatGeo, chairFabricMat, count);
    const backInst = new THREE.InstancedMesh(backGeo, chairFabricMat, count);
    const railLInst = new THREE.InstancedMesh(railGeo, chromeMat, count);
    const railRInst = new THREE.InstancedMesh(railGeo, chromeMat, count);
    const barGeo = new THREE.CylinderGeometry(0.01, 0.01, 0.38, 10);
    barGeo.rotateZ(Math.PI / 2);
    const crossbarInst = new THREE.InstancedMesh(barGeo, chromeMat, count);
    const chairGlideInst = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.026, 0.014, 0.032),
      rubberMat,
      count * 4,
    );

    const allInst = [
      topInst,
      apronInst,
      tagInst,
      modInst,
      colLInst,
      colRInst,
      armLInst,
      armRInst,
      footLInst,
      footRInst,
      deskGlideInst,
      seatInst,
      backInst,
      railLInst,
      railRInst,
      crossbarInst,
      chairGlideInst,
    ];
    allInst.forEach((im) => {
      im.castShadow = !this.isSoftwareGl;
      im.receiveShadow = true;
    });

    const dummy = new THREE.Object3D();
    let idx = 0;
    let glideIdx = 0;

    for (let r = 0; r < rowZ.length; r++) {
      for (let c = 0; c < colX.length; c++) {
        const dx = colX[c];
        const dz = rowZ[r];
        const cz = dz + 0.43; // Chair positioned neatly behind desk facing -Z (front)

        // Desk tabletop & front apron
        dummy.rotation.set(0, 0, 0);
        dummy.position.set(dx, 0.735, dz);
        dummy.updateMatrix();
        topInst.setMatrixAt(idx, dummy.matrix);

        dummy.position.set(dx, 0.698, dz - 0.17);
        dummy.updateMatrix();
        apronInst.setMatrixAt(idx, dummy.matrix);

        dummy.position.set(dx - 0.14, 0.698, dz - 0.186);
        dummy.updateMatrix();
        tagInst.setMatrixAt(idx, dummy.matrix);

        // Cream wood laminate modesty panel (upper half)
        dummy.position.set(dx, 0.525, dz - 0.155);
        dummy.updateMatrix();
        modInst.setMatrixAt(idx, dummy.matrix);

        // White steel vertical column legs
        dummy.position.set(dx - 0.305, 0.37, dz - 0.06);
        dummy.updateMatrix();
        colLInst.setMatrixAt(idx, dummy.matrix);
        dummy.position.set(dx + 0.305, 0.37, dz - 0.06);
        dummy.updateMatrix();
        colRInst.setMatrixAt(idx, dummy.matrix);

        // White steel upper support arms
        dummy.position.set(dx - 0.305, 0.695, dz);
        dummy.updateMatrix();
        armLInst.setMatrixAt(idx, dummy.matrix);
        dummy.position.set(dx + 0.305, 0.695, dz);
        dummy.updateMatrix();
        armRInst.setMatrixAt(idx, dummy.matrix);

        // White steel floor sled feet
        dummy.position.set(dx - 0.305, 0.036, dz + 0.02);
        dummy.updateMatrix();
        footLInst.setMatrixAt(idx, dummy.matrix);
        dummy.position.set(dx + 0.305, 0.036, dz + 0.02);
        dummy.updateMatrix();
        footRInst.setMatrixAt(idx, dummy.matrix);

        // Contoured Chair Seat & Backrest
        dummy.position.set(dx, 0.45, cz);
        dummy.rotation.set(0, 0, 0);
        dummy.updateMatrix();
        seatInst.setMatrixAt(idx, dummy.matrix);

        dummy.position.set(dx, 0.72, cz + 0.195);
        dummy.rotation.set(-0.09, 0, 0);
        dummy.updateMatrix();
        backInst.setMatrixAt(idx, dummy.matrix);

        // Continuous Chrome Cantilever Side Rails + Front Crossbar
        dummy.rotation.set(0, 0, 0);
        dummy.position.set(dx - 0.19, 0, cz);
        dummy.updateMatrix();
        railLInst.setMatrixAt(idx, dummy.matrix);
        dummy.position.set(dx + 0.19, 0, cz);
        dummy.updateMatrix();
        railRInst.setMatrixAt(idx, dummy.matrix);

        dummy.position.set(dx, 0.415, cz - 0.155);
        dummy.updateMatrix();
        crossbarInst.setMatrixAt(idx, dummy.matrix);

        // 4 Desk Rubber Levelers & 4 Chair Glides
        const deskFeet: [number, number][] = [
          [dx - 0.305, dz - 0.18],
          [dx + 0.305, dz - 0.18],
          [dx - 0.305, dz + 0.22],
          [dx + 0.305, dz + 0.22],
        ];
        const chairFeet: [number, number][] = [
          [dx - 0.19, cz - 0.13],
          [dx + 0.19, cz - 0.13],
          [dx - 0.19, cz + 0.17],
          [dx + 0.19, cz + 0.17],
        ];
        for (let g = 0; g < 4; g++) {
          dummy.position.set(deskFeet[g][0], 0.008, deskFeet[g][1]);
          dummy.updateMatrix();
          deskGlideInst.setMatrixAt(glideIdx, dummy.matrix);

          dummy.position.set(chairFeet[g][0], 0.007, chairFeet[g][1]);
          dummy.updateMatrix();
          chairGlideInst.setMatrixAt(glideIdx, dummy.matrix);
          glideIdx++;
        }

        // Register clickable hitbox for each student desk + chair set
        this.registerHitbox(
          new THREE.Vector3(dx, 0.5, dz + 0.16),
          new THREE.Vector3(0.76, 0.92, 0.92),
          { type: 'student_desk', index: idx },
          `Meja & Kursi Taruna #${idx + 1}`,
        );

        idx++;
      }
    }

    allInst.forEach((im) => {
      im.instanceMatrix.needsUpdate = true;
      im.computeBoundingSphere();
      this.scene.add(im);
    });
  }

  private buildLecturerDeskAndChair() {
    // Front-right corner below-right of projector screen (matching photo)
    const deskGroup = new THREE.Group();
    deskGroup.position.set(3.32, 0, -3.12);

    const creamTopMat = new THREE.MeshStandardMaterial({
      color: 0xe6d7be,
      roughness: 0.4,
      metalness: 0.04,
    });
    const whiteFrameMat = new THREE.MeshStandardMaterial({
      color: 0xf1f5f9,
      roughness: 0.52,
      metalness: 0.14,
    });
    const leatherMat = new THREE.MeshStandardMaterial({
      color: 0x16181d,
      roughness: 0.44,
      metalness: 0.08,
    });
    const chromeMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      roughness: 0.15,
      metalness: 0.94,
    });

    // Cream laminate desk top (1.36m x 0.68m)
    const top = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.035, 0.68), creamTopMat);
    top.position.set(0, 0.745, 0);
    top.castShadow = !this.isSoftwareGl;
    top.receiveShadow = true;
    deskGroup.add(top);

    // Front modesty apron (facing +Z students)
    const modesty = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.42, 0.025), whiteFrameMat);
    modesty.position.set(0, 0.51, 0.3);
    modesty.castShadow = !this.isSoftwareGl;
    modesty.receiveShadow = true;
    deskGroup.add(modesty);

    // Left & Right white side leg panels with subtle vertical ribs (matching photo)
    [-0.63, 0.63].forEach((lx) => {
      const sideLeg = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.73, 0.62), whiteFrameMat);
      sideLeg.position.set(lx, 0.365, 0);
      sideLeg.castShadow = !this.isSoftwareGl;
      sideLeg.receiveShadow = true;
      deskGroup.add(sideLeg);

      const foot = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.035, 0.64), whiteFrameMat);
      foot.position.set(lx, 0.0175, 0);
      deskGroup.add(foot);
    });

    // Desktop props: Laptop, Tablet on stand, and Cream Tumbler
    const laptopBase = new THREE.Mesh(
      new THREE.BoxGeometry(0.34, 0.016, 0.23),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.45, metalness: 0.2 }),
    );
    laptopBase.position.set(-0.08, 0.77, -0.02);
    const laptopLid = new THREE.Mesh(
      new THREE.BoxGeometry(0.34, 0.22, 0.012),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4 }),
    );
    laptopLid.position.set(-0.08, 0.87, 0.1);
    laptopLid.rotation.x = -0.22;
    const laptopScreen = new THREE.Mesh(
      new THREE.PlaneGeometry(0.31, 0.19),
      new THREE.MeshStandardMaterial({
        color: 0x0f172a,
        emissive: new THREE.Color(0x38bdf8),
        emissiveIntensity: 0.35,
      }),
    );
    laptopScreen.position.set(-0.08, 0.87, 0.092);
    laptopScreen.rotation.y = Math.PI;
    laptopScreen.rotation.x = 0.22;

    // Tablet on angled stand
    const tablet = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.17, 0.012),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.35 }),
    );
    tablet.position.set(0.32, 0.84, 0.06);
    tablet.rotation.set(0.28, -0.35, 0);

    // Cream tumbler bottle
    const tumbler = new THREE.Mesh(
      new THREE.CylinderGeometry(0.036, 0.038, 0.2, 14),
      new THREE.MeshStandardMaterial({ color: 0xded9c3, roughness: 0.5 }),
    );
    tumbler.position.set(-0.38, 0.86, -0.1);

    deskGroup.add(laptopBase, laptopLid, laptopScreen, tablet, tumbler);
    this.scene.add(deskGroup);

    // Black Leather Executive Swivel Chair behind desk facing students (+Z)
    const chairGroup = new THREE.Group();
    chairGroup.position.set(3.38, 0, -3.74);
    chairGroup.rotation.y = -0.18;

    // 5-star chrome base & caster wheels
    for (let i = 0; i < 5; i++) {
      const ang = (i * Math.PI * 2) / 5;
      const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.025, 0.3), chromeMat);
      spoke.position.set(Math.sin(ang) * 0.15, 0.055, Math.cos(ang) * 0.15);
      spoke.rotation.y = ang;
      chairGroup.add(spoke);

      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.022, 10), leatherMat);
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(Math.sin(ang) * 0.29, 0.025, Math.cos(ang) * 0.29);
      chairGroup.add(wheel);
    }

    // Center gas cylinder
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.028, 0.36, 12), leatherMat);
    stem.position.y = 0.24;
    chairGroup.add(stem);

    // Thick padded leather seat cushion
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.09, 0.5), leatherMat);
    seat.position.set(0, 0.45, 0);
    seat.castShadow = !this.isSoftwareGl;
    chairGroup.add(seat);

    // Tall contoured backrest & padded headrest
    const backrest = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.62, 0.09), leatherMat);
    backrest.position.set(0, 0.78, -0.22);
    backrest.rotation.x = -0.1;
    backrest.castShadow = !this.isSoftwareGl;
    const headrest = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.16, 0.1), leatherMat);
    headrest.position.set(0, 1.12, -0.25);
    headrest.rotation.x = -0.05;
    chairGroup.add(backrest, headrest);

    // Curved armrests with silver brackets
    [-0.28, 0.28].forEach((ax) => {
      const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.16, 0.06), chromeMat);
      bracket.position.set(ax, 0.54, -0.04);
      const armPad = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.04, 0.34), leatherMat);
      armPad.position.set(ax, 0.63, 0.02);
      chairGroup.add(bracket, armPad);
    });

    this.scene.add(chairGroup);

    this.registerHitbox(
      new THREE.Vector3(3.35, 0.62, -3.35),
      new THREE.Vector3(1.45, 1.25, 1.35),
      { type: 'lecturer_desk' },
      'Meja & Kursi Eksekutif Dosen',
    );
  }

  private buildDaikinAcUnits() {
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    const daikinLogoTex = createDaikinLogoTexture(maxAniso);
    const acZPositions: [number, 1 | 2][] = [
      [-1.95, 1],
      [1.95, 2],
    ];

    const bodyMat = new THREE.MeshPhysicalMaterial({
      color: 0xf8fafc,
      roughness: 0.22,
      metalness: 0.05,
      clearcoat: 0.65,
    });
    const trimMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      roughness: 0.35,
      metalness: 0.1,
    });
    const darkCavityMat = new THREE.MeshStandardMaterial({
      color: 0x0b0f17,
      roughness: 0.7,
    });
    const logoMat = new THREE.MeshBasicMaterial({
      map: daikinLogoTex,
      transparent: true,
    });

    // Sculpted Daikin curved front panel silhouette (matching photo)
    const acShape = new THREE.Shape();
    acShape.moveTo(0, 0);
    acShape.lineTo(0.21, 0);
    acShape.lineTo(0.23, 0.055);
    acShape.quadraticCurveTo(0.26, 0.18, 0.21, 0.32);
    acShape.lineTo(0, 0.32);
    acShape.closePath();

    const acGeo = new THREE.ExtrudeGeometry(acShape, {
      depth: 1.12,
      bevelEnabled: true,
      bevelThickness: 0.015,
      bevelSize: 0.014,
      bevelSegments: 4,
    });
    acGeo.translate(-0.11, -0.16, -0.56);

    acZPositions.forEach(([zPos, id]) => {
      const group = new THREE.Group();
      // Mounted high on right wall above windows, facing -X
      group.position.set(4.36, 2.74, zPos);
      group.rotation.y = Math.PI; // +X profile rotated to face -X into classroom

      const body = new THREE.Mesh(acGeo, bodyMat);
      body.castShadow = !this.isSoftwareGl;
      group.add(body);

      // Subtle sculpted lower step ridge on front panel (Daikin signature line)
      const frontLip = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.018, 1.1), trimMat);
      frontLip.position.set(0.145, -0.075, 0);
      group.add(frontLip);

      // Crisp DAIKIN badge on bottom-left of front cover (local +Z maps to world -Z = left)
      const logoPlane = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.04), logoMat);
      logoPlane.position.set(0.15, -0.04, 0.42);
      logoPlane.rotation.y = Math.PI / 2;
      group.add(logoPlane);

      // Deep dark air outlet cavity with 6 vertical guide vanes
      const cavity = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.065, 0.88), darkCavityMat);
      cavity.position.set(0.085, -0.125, 0.06);
      group.add(cavity);

      for (let v = -0.28; v <= 0.4; v += 0.13) {
        const vane = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.055, 0.008), trimMat);
        vane.position.set(0.1, -0.125, v);
        group.add(vane);
      }

      // Motorized horizontal air-swing flap with 2 hinge brackets
      const flapGeo = new THREE.BoxGeometry(0.075, 0.012, 0.86);
      flapGeo.translate(0.038, 0, 0);
      const flap = new THREE.Mesh(flapGeo, bodyMat);
      flap.position.set(0.06, -0.145, 0.06);
      [-0.12, 0.25].forEach((hz) => {
        const hinge = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.022, 0.018), trimMat);
        hinge.position.set(0.03, 0.005, hz);
        flap.add(hinge);
      });
      group.add(flap);

      // Bottom-right grey indicator bezel + dynamic LED temperature screen (local -Z = right)
      const bezel = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.09, 0.16), trimMat);
      bezel.position.set(0.142, -0.11, -0.44);
      group.add(bezel);

      const displayUpdater = createAcDisplayTexture(maxAniso);
      const dispPlane = new THREE.Mesh(
        new THREE.PlaneGeometry(0.14, 0.055),
        new THREE.MeshBasicMaterial({ map: displayUpdater.texture }),
      );
      dispPlane.position.set(0.15, -0.11, -0.44);
      dispPlane.rotation.y = Math.PI / 2;
      group.add(dispPlane);

      // Cool air translucent stream & particles
      const streamMat = new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.16,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const streamGeo = new THREE.PlaneGeometry(0.95, 1.45, 8, 8);
      streamGeo.translate(0, -0.725, 0);
      const streamMesh = new THREE.Mesh(streamGeo, streamMat);
      streamMesh.position.set(0.15, -0.14, 0);
      streamMesh.rotation.y = Math.PI / 2;
      streamMesh.rotation.x = -0.42;
      group.add(streamMesh);

      // Cool air particles
      const pCount = 36;
      const particlePositions = new Float32Array(pCount * 3);
      for (let i = 0; i < pCount; i++) {
        particlePositions[i * 3] = 0.15 + Math.random() * 1.1;
        particlePositions[i * 3 + 1] = -0.15 - Math.random() * 1.1;
        particlePositions[i * 3 + 2] = (Math.random() - 0.5) * 0.88;
      }
      const pGeo = new THREE.BufferGeometry();
      pGeo.setAttribute('position', new THREE.BufferAttribute(particlePositions, 3));
      const particleMat = new THREE.PointsMaterial({
        color: 0x7dd3fc,
        size: 0.045,
        transparent: true,
        opacity: 0.65,
        depthWrite: false,
      });
      const particles = new THREE.Points(pGeo, particleMat);
      group.add(particles);

      this.scene.add(group);
      this.acRigs.push({
        group,
        flap,
        displayUpdater,
        particles,
        particlePositions,
        particleMat,
        streamMesh,
        streamMat,
      });

      this.registerHitbox(
        new THREE.Vector3(4.3, 2.74, zPos),
        new THREE.Vector3(0.45, 0.45, 1.2),
        { type: 'ac', id },
        `AC Daikin ${id}`,
      );
    });
  }

  private buildCeilingLamps() {
    // 3x3 Grid: Front (z = -2.0), Mid (z = 0.25), Back (z = 2.5)
    const lx = [-2.4, 0.0, 2.4];
    const lz = [-2.0, 0.25, 2.5];

    const housingMat = new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      roughness: 0.5,
      metalness: 0.1,
    });
    const chromeLouverMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      roughness: 0.15,
      metalness: 0.92,
    });

    let index = 0;
    for (let rz = 0; rz < lz.length; rz++) {
      for (let cx = 0; cx < lx.length; cx++) {
        const px = lx[cx];
        const pz = lz[rz];
        const lampIdx = index++;

        const group = new THREE.Group();
        group.position.set(px, 3.33, pz);

        // Recessed ceiling frame (1.22m x 0.34m)
        const housing = new THREE.Mesh(
          new THREE.BoxGeometry(0.36, 0.04, 1.22),
          housingMat,
        );
        group.add(housing);

        // Dual T8 Fluorescent Tubes
        const tubeMat = new THREE.MeshStandardMaterial({
          color: 0xf8fafc,
          emissive: new THREE.Color(0xfffbeb),
          emissiveIntensity: 1.5,
          roughness: 0.2,
        });
        const tubeGeo = new THREE.CylinderGeometry(0.016, 0.016, 1.14, 10);
        tubeGeo.rotateX(Math.PI / 2);
        const tubeL = new THREE.Mesh(tubeGeo, tubeMat);
        tubeL.position.set(-0.08, -0.015, 0);
        const tubeR = new THREE.Mesh(tubeGeo, tubeMat);
        tubeR.position.set(0.08, -0.015, 0);
        group.add(tubeL, tubeR);

        // Metallic Parabolic Louver Cross-Ribs (Photo 3)
        for (let k = -0.48; k <= 0.48; k += 0.16) {
          const rib = new THREE.Mesh(
            new THREE.BoxGeometry(0.32, 0.022, 0.012),
            chromeLouverMat,
          );
          rib.position.set(0, -0.025, k);
          group.add(rib);
        }
        const centerSpine = new THREE.Mesh(
          new THREE.BoxGeometry(0.015, 0.024, 1.16),
          chromeLouverMat,
        );
        centerSpine.position.set(0, -0.025, 0);
        group.add(centerSpine);

        // Dynamic classroom zone PointLight (balanced natural illumination)
        const light = new THREE.PointLight(0xfffaf0, 0.68, 6.0, 1.8);
        light.position.set(px, 3.12, pz);
        this.scene.add(light);
        this.scene.add(group);

        this.lampRigs.push({ tubeMat, light });

        this.registerHitbox(
          new THREE.Vector3(px, 3.25, pz),
          new THREE.Vector3(0.45, 0.25, 1.3),
          { type: 'lamp', index: lampIdx },
          `Lampu TL ${lampIdx + 1}`,
        );
      }
    }
  }

  private buildAcerProjector() {
    // Acer Ceiling Projector mounted centrally (Photo 4: rounded matte-black chassis, wrap-around fins, flared lens hood, top keypad)
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    const acerTopTex = createAcerTopTexture(maxAniso);
    const projGroup = new THREE.Group();
    projGroup.position.set(0, 2.88, -0.45);

    const poleMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      roughness: 0.4,
      metalness: 0.5,
    });
    const blackBodyMat = new THREE.MeshStandardMaterial({
      color: 0x1b1d22,
      roughness: 0.42,
      metalness: 0.16,
    });
    const finMat = new THREE.MeshStandardMaterial({
      color: 0x111317,
      roughness: 0.65,
      metalness: 0.15,
    });
    const lensRingMat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      roughness: 0.25,
      metalness: 0.75,
    });

    // Drop ceiling mount pole & bracket
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.45, 12), poleMat);
    pole.position.y = 0.25;
    const ceilingPlate = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.02, 16), poleMat);
    ceilingPlate.position.y = 0.46;

    // Rounded rectangular main chassis (ExtrudeGeometry with corner radius)
    const cw = 0.34;
    const cd = 0.26;
    const cr = 0.04;
    const pShape = new THREE.Shape();
    pShape.moveTo(-cw / 2 + cr, -cd / 2);
    pShape.lineTo(cw / 2 - cr, -cd / 2);
    pShape.quadraticCurveTo(cw / 2, -cd / 2, cw / 2, -cd / 2 + cr);
    pShape.lineTo(cw / 2, cd / 2 - cr);
    pShape.quadraticCurveTo(cw / 2, cd / 2, cw / 2 - cr, cd / 2);
    pShape.lineTo(-cw / 2 + cr, cd / 2);
    pShape.quadraticCurveTo(-cw / 2, cd / 2, -cw / 2, cd / 2 - cr);
    pShape.lineTo(-cw / 2, -cd / 2 + cr);
    pShape.quadraticCurveTo(-cw / 2, -cd / 2, -cw / 2 + cr, -cd / 2);

    const chassisGeo = new THREE.ExtrudeGeometry(pShape, {
      depth: 0.095,
      bevelEnabled: true,
      bevelThickness: 0.012,
      bevelSize: 0.01,
      bevelSegments: 3,
    });
    chassisGeo.center();
    chassisGeo.rotateX(Math.PI / 2);
    const body = new THREE.Mesh(chassisGeo, blackBodyMat);
    body.castShadow = !this.isSoftwareGl;

    // Wrap-around horizontal cooling fins around front and sides (Photo 4)
    for (let y = -0.036; y <= 0.036; y += 0.014) {
      const finRing = new THREE.Mesh(new THREE.BoxGeometry(0.365, 0.006, 0.282), finMat);
      finRing.position.y = y;
      projGroup.add(finRing);
    }

    // Top cover surface with Acer logo, focus wheel slot & 3x3 keypad
    const topCover = new THREE.Mesh(
      new THREE.PlaneGeometry(0.32, 0.24),
      new THREE.MeshStandardMaterial({ map: acerTopTex, roughness: 0.45, metalness: 0.1 }),
    );
    topCover.rotation.x = -Math.PI / 2;
    topCover.position.y = 0.061;

    // Focus/zoom wheel ridge sticking up slightly in recess
    const focusWheel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.025, 0.025, 0.038, 16),
      lensRingMat,
    );
    focusWheel.rotation.z = Math.PI / 2;
    focusWheel.position.set(0.0, 0.052, -0.07);

    // Flared conical optical lens hood facing front (-Z)
    const lensHood = new THREE.Mesh(
      new THREE.CylinderGeometry(0.054, 0.042, 0.045, 24, 1, true),
      new THREE.MeshStandardMaterial({
        color: 0x15171c,
        roughness: 0.55,
        metalness: 0.12,
        side: THREE.DoubleSide,
      }),
    );
    lensHood.rotation.x = -Math.PI / 2;
    lensHood.position.set(0.0, 0, -0.145);

    const lensRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.053, 0.004, 10, 24),
      lensRingMat,
    );
    lensRing.position.set(0.0, 0, -0.167);

    this.projectorLensMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: new THREE.Color(0xbae6fd),
      emissiveIntensity: 1.8,
      roughness: 0.08,
      metalness: 0.35,
    });
    const lensGlass = new THREE.Mesh(
      new THREE.CircleGeometry(0.035, 20),
      this.projectorLensMat,
    );
    lensGlass.rotation.y = Math.PI;
    lensGlass.position.set(0.0, 0, -0.155);

    // Small IR sensor dot beside lens (Photo 4)
    const irDot = new THREE.Mesh(
      new THREE.CircleGeometry(0.011, 12),
      new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.2, metalness: 0.6 }),
    );
    irDot.rotation.y = Math.PI;
    irDot.position.set(-0.082, -0.015, -0.145);

    // Volumetric light beam cone shooting FORWARD (-Z) toward front screen (z = -4.11)
    const beamLen = 3.5;
    const beamGeo = new THREE.ConeGeometry(1.18, beamLen, 24, 1, true);
    beamGeo.translate(0, -beamLen / 2, 0);
    beamGeo.rotateX(Math.PI / 2); // Base expands toward -Z (front of classroom)
    this.projectorBeamMat = new THREE.MeshBasicMaterial({
      color: 0xe0f2fe,
      transparent: true,
      opacity: 0.09,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.projectorBeam = new THREE.Mesh(beamGeo, this.projectorBeamMat);
    this.projectorBeam.position.set(0.0, 0, -0.17);
    this.projectorBeam.rotation.x = -0.2; // Angled slightly downward toward screen center

    projGroup.add(
      pole,
      ceilingPlate,
      body,
      topCover,
      focusWheel,
      lensHood,
      lensRing,
      lensGlass,
      irDot,
      this.projectorBeam,
    );
    this.scene.add(projGroup);

    this.registerHitbox(
      new THREE.Vector3(0, 2.88, -0.45),
      new THREE.Vector3(0.45, 0.35, 0.4),
      { type: 'projector' },
      'Proyektor Acer',
    );
  }

  private buildSensorsAndPeripherals() {
    const whiteSensorMat = new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      roughness: 0.38,
      metalness: 0.05,
    });

    // 4x Smoke Detectors on ceiling
    const smokeCoords: [number, number][] = [
      [-1.9, -1.3],
      [1.9, -1.3],
      [-1.9, 1.6],
      [1.9, 1.6],
    ];
    smokeCoords.forEach(([sx, sz]) => {
      const g = new THREE.Group();
      g.position.set(sx, 3.33, sz);

      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 0.03, 18), whiteSensorMat);
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.075, 0.025, 18), whiteSensorMat);
      cap.position.y = -0.022;

      const ledMat = new THREE.MeshStandardMaterial({
        color: 0x10b981,
        emissive: new THREE.Color(0x10b981),
        emissiveIntensity: 1.5,
      });
      const led = new THREE.Mesh(new THREE.SphereGeometry(0.011, 8, 8), ledMat);
      led.position.set(0.035, -0.035, 0);

      // Smoke plume puffs (visible on ALERT)
      const plumeGroup = new THREE.Group();
      plumeGroup.visible = false;
      const puffMat = new THREE.MeshStandardMaterial({
        color: 0xcbd5e1,
        roughness: 1.0,
        transparent: true,
        opacity: 0.42,
        depthWrite: false,
      });
      const puffs: THREE.Mesh[] = [];
      for (let i = 0; i < 6; i++) {
        const puff = new THREE.Mesh(new THREE.SphereGeometry(0.14 + i * 0.03, 10, 10), puffMat);
        puff.position.set((Math.random() - 0.5) * 0.2, -0.15 - i * 0.16, (Math.random() - 0.5) * 0.2);
        plumeGroup.add(puff);
        puffs.push(puff);
      }

      g.add(base, cap, led, plumeGroup);
      this.scene.add(g);
      this.smokeRigs.push({ ledMat, plumeGroup, puffs, puffMat });

      this.registerHitbox(
        new THREE.Vector3(sx, 3.28, sz),
        new THREE.Vector3(0.28, 0.22, 0.28),
        { type: 'smoke', id: (this.smokeRigs.length as 1 | 2 | 3 | 4) },
        `Sensor Asap MQ-2 #${this.smokeRigs.length}`,
      );
    });

    // 2x Temp & Humidity Sensor Nodes (wall-mounted DHT22/BME280 boxes)
    const tempNodes: [number, number, number, number][] = [
      [-4.46, 1.55, 0.0, Math.PI / 2],
      [0.0, 1.55, 4.18, Math.PI],
    ];
    tempNodes.forEach(([x, y, z, ry]) => {
      const node = new THREE.Group();
      node.position.set(x, y, z);
      node.rotation.y = ry;
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.09, 0.035), whiteSensorMat);
      const screen = new THREE.Mesh(
        new THREE.PlaneGeometry(0.07, 0.04),
        new THREE.MeshBasicMaterial({ color: 0x0ea5e9 }),
      );
      screen.position.set(0, 0.008, 0.019);
      node.add(box, screen);
      this.scene.add(node);

      this.registerHitbox(
        new THREE.Vector3(x, y, z),
        new THREE.Vector3(0.25, 0.22, 0.25),
        { type: 'temp_sensor' },
        'Sensor Suhu & Kelembapan DHT22',
      );
    });

    // 2x Lux Light Sensors (ceiling center-front & center-back)
    [-0.95, 1.35].forEach((lz) => {
      const luxNode = new THREE.Group();
      luxNode.position.set(0.35, 3.33, lz);
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, 0.025, 14), whiteSensorMat);
      const dome = new THREE.Mesh(
        new THREE.SphereGeometry(0.028, 12, 8),
        new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xf59e0b, emissiveIntensity: 0.4 }),
      );
      dome.position.y = -0.018;
      luxNode.add(base, dome);
      this.scene.add(luxNode);

      this.registerHitbox(
        new THREE.Vector3(0.35, 3.29, lz),
        new THREE.Vector3(0.24, 0.22, 0.24),
        { type: 'lux_sensor' },
        'Sensor Cahaya BH1750',
      );
    });

    // 1x Access Point on ceiling near front-left door
    const apGroup = new THREE.Group();
    apGroup.position.set(-3.2, 3.32, -3.25);
    const apDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.035, 24), whiteSensorMat);
    this.apLedMat = new THREE.MeshStandardMaterial({
      color: 0x10b981,
      emissive: new THREE.Color(0x10b981),
      emissiveIntensity: 1.6,
    });
    const apRing = new THREE.Mesh(new THREE.TorusGeometry(0.035, 0.005, 8, 24), this.apLedMat);
    apRing.rotation.x = Math.PI / 2;
    apRing.position.y = -0.019;
    apGroup.add(apDisc, apRing);
    this.scene.add(apGroup);

    this.registerHitbox(
      new THREE.Vector3(-3.2, 3.28, -3.25),
      new THREE.Vector3(0.35, 0.22, 0.35),
      { type: 'ap' },
      'Access Point Wi-Fi Plafon',
    );

    // 4x Ceiling Speakers
    [
      [-3.1, -2.9],
      [3.1, -2.9],
      [-3.1, 2.9],
      [3.1, 2.9],
    ].forEach(([sx, sz]) => {
      const spk = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.02, 18), whiteSensorMat);
      spk.position.set(sx, 3.34, sz);
      this.scene.add(spk);

      this.registerHitbox(
        new THREE.Vector3(sx, 3.29, sz),
        new THREE.Vector3(0.3, 0.2, 0.3),
        { type: 'speaker' },
        'Speaker Plafon TOA',
      );
    });

    // 1x Ceiling Dome CCTV Camera (Hikvision) in FRONT-RIGHT corner right above lecturer desk
    const cctv = new THREE.Group();
    cctv.position.set(4.18, 3.33, -3.86);

    const domeHousing = new THREE.Mesh(
      new THREE.CylinderGeometry(0.088, 0.095, 0.048, 24),
      whiteSensorMat,
    );
    const innerLensCore = new THREE.Mesh(
      new THREE.SphereGeometry(0.045, 16, 12),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.35 }),
    );
    innerLensCore.position.y = -0.016;
    const domeBubble = new THREE.Mesh(
      new THREE.SphereGeometry(0.064, 20, 12, 0, Math.PI * 2, Math.PI * 0.5, Math.PI * 0.5),
      new THREE.MeshPhysicalMaterial({
        color: 0x111827,
        roughness: 0.08,
        metalness: 0.1,
        transparent: true,
        opacity: 0.52,
        clearcoat: 1.0,
      }),
    );
    domeBubble.position.y = -0.016;
    const domeRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.068, 0.008, 8, 22),
      whiteSensorMat,
    );
    domeRing.rotation.x = Math.PI / 2;
    domeRing.position.y = -0.019;
    const cctvLed = new THREE.Mesh(
      new THREE.SphereGeometry(0.006, 6, 6),
      new THREE.MeshBasicMaterial({ color: 0x10b981 }),
    );
    cctvLed.position.set(-0.04, -0.024, 0.04);
    cctv.add(domeHousing, innerLensCore, domeBubble, domeRing, cctvLed);
    this.scene.add(cctv);

    this.registerHitbox(
      new THREE.Vector3(4.18, 3.27, -3.86),
      new THREE.Vector3(0.35, 0.28, 0.35),
      { type: 'cctv' },
      'Kamera CCTV Dome Hikvision',
    );

    // Vertical corner cable conduit running down front-right corner wall (matching photo)
    const cornerConduit = new THREE.Mesh(
      new THREE.BoxGeometry(0.032, 3.24, 0.032),
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.55 }),
    );
    cornerConduit.position.set(4.47, 1.62, -4.17);
    const cornerCable = new THREE.Mesh(
      new THREE.CylinderGeometry(0.009, 0.009, 0.42, 8),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.7 }),
    );
    cornerCable.rotation.z = Math.PI / 2;
    cornerCable.rotation.y = -Math.PI / 4;
    cornerCable.position.set(4.33, 3.31, -4.02);
    this.scene.add(cornerConduit, cornerCable);
  }

  private buildThermalHeatmap() {
    this.heatmapUpdater = createHeatmapCanvasTexture();
    const mat = new THREE.MeshBasicMaterial({
      map: this.heatmapUpdater.texture,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    this.heatmapMesh = new THREE.Mesh(new THREE.PlaneGeometry(8.8, 8.2), mat);
    this.heatmapMesh.rotation.x = -Math.PI / 2;
    this.heatmapMesh.position.y = 0.025;
    this.heatmapMesh.visible = this.state.heatmapVisible;
    this.scene.add(this.heatmapMesh);
  }

  private registerHitbox(
    position: THREE.Vector3,
    size: THREE.Vector3,
    action: SceneDeviceAction,
    label: string,
  ) {
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(size.x, size.y, size.z),
      new THREE.MeshBasicMaterial({ visible: false }),
    );
    mesh.position.copy(position);
    mesh.layers.set(1);
    mesh.userData = { action, label };
    this.scene.add(mesh);
    this.hitTargets.push(mesh);
  }

  public updateState(nextState: ClassroomState) {
    if (nextState.cameraPreset !== this.targetPreset) {
      this.targetPreset = nextState.cameraPreset;
      this.cameraTransitionActive = true;
    }
    this.state = nextState;
    this.applyStateVisuals(nextState, 1);
  }

  public focusCameraPreset(preset: CameraPreset) {
    this.targetPreset = preset;
    this.cameraTransitionActive = true;
  }

  private applyStateVisuals(s: ClassroomState, _alpha: number) {
    // Update AC displays & stream color
    s.acUnits.forEach((ac, idx) => {
      const rig = this.acRigs[idx];
      if (!rig) return;
      rig.displayUpdater.update(ac.power, ac.temp, ac.mode);
      const isOn = ac.power === 'ON';
      rig.streamMesh.visible = isOn;
      rig.particles.visible = isOn;

      // Color shifts from deep cyan-blue (16°C) to soft pale blue (30°C)
      const chill = 1 - (ac.temp - 16) / 14;
      _tempColor.setHSL(0.55 + chill * 0.04, 0.85, 0.72 - chill * 0.22);
      rig.streamMat.color.copy(_tempColor);
      rig.streamMat.opacity = isOn ? 0.08 + chill * 0.13 : 0;
      rig.particleMat.color.copy(_tempColor);
    });

    // Update 9 Tube Lamps & Room Brightness from Lux (natural balanced indoor lighting)
    let activeLamps = 0;
    s.lamps.forEach((isOn, idx) => {
      const rig = this.lampRigs[idx];
      if (!rig) return;
      if (isOn) activeLamps++;
      rig.tubeMat.emissiveIntensity = isOn ? 1.15 : 0.04;
      rig.light.intensity = isOn ? 0.68 : 0.0;
    });

    // Natural daylight through windows modulated by outdoorLux and blindOpenPercent
    const blindFactor = s.blindOpenPercent / 100;
    const outdoorNorm = Math.min(1.25, s.outdoorLux / 750);
    const daylight = outdoorNorm * (0.16 + blindFactor * 0.78);

    this.sunKeyLight.intensity = 0.16 + daylight * 0.65;
    this.windowLightR.intensity = 0.14 + daylight * 0.68;
    this.windowLightL.intensity = 0.1 + daylight * 0.52;
    this.hemiLight.intensity = 0.24 + daylight * 0.26 + (activeLamps / 9) * 0.16;

    // Projector
    const projOn = s.projectorPower === 'ON';
    this.projectorBeam.visible = projOn;
    this.projectorLensMat.emissiveIntensity = projOn ? 1.6 : 0.05;
    this.projectorScreenMat.emissiveIntensity = projOn ? 0.22 : 0.0;
    this.projectorScreenUpdater.update(projOn, s.temperature, s.lux);

    // Smoke Sensors
    s.smokeSensors.forEach((smk, idx) => {
      const rig = this.smokeRigs[idx];
      if (!rig) return;
      const isAlert = smk.status === 'ALERT';
      rig.plumeGroup.visible = isAlert;
      rig.ledMat.color.setHex(isAlert ? 0xef4444 : 0x10b981);
      rig.ledMat.emissive.setHex(isAlert ? 0xef4444 : 0x10b981);
    });

    // Access Point LED
    this.apLedMat.color.setHex(s.apOnline ? 0x10b981 : 0x64748b);
    this.apLedMat.emissive.setHex(s.apOnline ? 0x10b981 : 0x334155);

    // Thermal Heatmap
    this.heatmapMesh.visible = s.heatmapVisible;
    if (s.heatmapVisible) {
      this.heatmapUpdater.update(
        s.temperature,
        s.outdoorTemp,
        s.acUnits[0].power === 'ON',
        s.acUnits[0].temp,
        s.acUnits[1].power === 'ON',
        s.acUnits[1].temp,
      );
    }
  }

  private animateStep(delta: number, elapsed: number) {
    // 1. Damped Camera Preset Transition
    if (this.cameraTransitionActive) {
      const preset = CAMERA_PRESETS[this.targetPreset];
      _camGoalPos.set(...preset.pos);
      _camGoalTarget.set(...preset.target);

      const lambda = 5.5;
      this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, _camGoalPos.x, lambda, delta);
      this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, _camGoalPos.y, lambda, delta);
      this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, _camGoalPos.z, lambda, delta);

      this.controls.target.x = THREE.MathUtils.damp(this.controls.target.x, _camGoalTarget.x, lambda, delta);
      this.controls.target.y = THREE.MathUtils.damp(this.controls.target.y, _camGoalTarget.y, lambda, delta);
      this.controls.target.z = THREE.MathUtils.damp(this.controls.target.z, _camGoalTarget.z, lambda, delta);

      if (
        this.camera.position.distanceTo(_camGoalPos) < 0.03 &&
        this.controls.target.distanceTo(_camGoalTarget) < 0.03
      ) {
        this.cameraTransitionActive = false;
      }
    }

    // 2. Smooth Door Pivot (swings inward toward +X from left wall)
    const doorGoalAngle = this.state.doorOpen ? 1.42 : 0;
    this.doorPivot.rotation.y = THREE.MathUtils.damp(
      this.doorPivot.rotation.y,
      doorGoalAngle,
      7,
      delta,
    );

    // 3. Smooth Roller Blinds (0% open = full down, 100% open = rolled up to 0.04)
    const blindScaleTarget = Math.max(0.04, 1 - this.state.blindOpenPercent / 100);
    this.blindRigs.forEach((rig) => {
      rig.mesh.scale.y = THREE.MathUtils.damp(
        rig.mesh.scale.y,
        blindScaleTarget * rig.fullHeight,
        7,
        delta,
      );
    });

    // 4. AC Flap & Cool Air Particles
    this.state.acUnits.forEach((ac, idx) => {
      const rig = this.acRigs[idx];
      if (!rig) return;
      const isOn = ac.power === 'ON';
      const swingOffset = isOn ? Math.sin(elapsed * 1.4 + idx) * 0.18 : 0;
      const flapTarget = isOn ? -0.72 + swingOffset : 0.02;
      rig.flap.rotation.z = THREE.MathUtils.damp(rig.flap.rotation.z, flapTarget, 6, delta);

      if (isOn) {
        const speedMult =
          ac.fan === 'HIGH' ? 1.7 : ac.fan === 'MED' ? 1.25 : ac.fan === 'LOW' ? 0.8 : 1.15;
        const pos = rig.particlePositions;
        for (let i = 0; i < pos.length; i += 3) {
          pos[i] += delta * 0.65 * speedMult;
          pos[i + 1] -= delta * 0.55 * speedMult;
          if (pos[i] > 1.35 || pos[i + 1] < -1.35) {
            pos[i] = 0.14;
            pos[i + 1] = -0.14;
            pos[i + 2] = (Math.random() - 0.5) * 0.85;
          }
        }
        rig.particles.geometry.attributes.position.needsUpdate = true;
      }
    });

    // 5. Smoke Alert Animation
    this.state.smokeSensors.forEach((smk, idx) => {
      const rig = this.smokeRigs[idx];
      if (!rig || smk.status !== 'ALERT') return;
      const pulse = 0.6 + 0.4 * Math.sin(elapsed * 8);
      rig.ledMat.emissiveIntensity = pulse * 2.5;
      rig.puffs.forEach((puff, pIdx) => {
        puff.position.y -= delta * 0.25;
        if (puff.position.y < -1.15) {
          puff.position.y = -0.12;
        }
        const s = 1 + Math.sin(elapsed * 2 + pIdx) * 0.15;
        puff.scale.setScalar(s);
      });
    });

    this.controls.update();
  }

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private startLoop() {
    const tick = () => {
      if (this.disposed) return;
      const now = performance.now();
      const delta = Math.min(0.1, (now - this.lastTime) / 1000);
      this.lastTime = now;

      this.animateStep(delta, now / 1000);
      this.renderer.render(this.scene, this.camera);

      if (this.isSoftwareGl) {
        this.afterDraw(tick);
      } else {
        this.frameId = requestAnimationFrame(tick);
      }
    };

    if (this.isSoftwareGl) {
      this.frameId = window.setTimeout(tick, 16);
    } else {
      this.frameId = requestAnimationFrame(tick);
    }
  }

  private handlePointerDown = (e: PointerEvent) => {
    this.pointerDownPos.x = e.clientX;
    this.pointerDownPos.y = e.clientY;
  };

  private handlePointerMove = (e: PointerEvent) => {
    if (this.disposed) return;
    const rect = this.renderer.domElement.getBoundingClientRect();
    _pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    _pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(_pointerNdc, this.camera);
    const hits = this.raycaster.intersectObjects(this.hitTargets, false);
    this.renderer.domElement.style.cursor = hits.length > 0 ? 'pointer' : 'grab';
  };

  private handlePointerUp = (e: PointerEvent) => {
    const dx = e.clientX - this.pointerDownPos.x;
    const dy = e.clientY - this.pointerDownPos.y;
    if (Math.hypot(dx, dy) > 8) return; // Ignore drags/pinch

    const rect = this.renderer.domElement.getBoundingClientRect();
    _pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    _pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

    this.raycaster.setFromCamera(_pointerNdc, this.camera);
    const hits = this.raycaster.intersectObjects(this.hitTargets, false);
    if (hits.length > 0 && this.onDeviceAction) {
      const action = hits[0].object.userData.action as SceneDeviceAction | undefined;
      if (action) {
        this.onDeviceAction(action);
      }
    }
  };

  private handleResize = () => {
    if (this.disposed) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2),
    );
  };

  private handleContextLost = (e: Event) => {
    e.preventDefault();
    this.onContextLostCb?.();
  };

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);

    window.removeEventListener('resize', this.handleResize);
    this.renderer.domElement.removeEventListener('pointerdown', this.handlePointerDown);
    this.renderer.domElement.removeEventListener('pointermove', this.handlePointerMove);
    this.renderer.domElement.removeEventListener('pointerup', this.handlePointerUp);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLost);

    this.controls.dispose();
    this.scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.InstancedMesh || obj instanceof THREE.Points) {
        obj.geometry.dispose();
        if (Array.isArray(obj.material)) {
          obj.material.forEach((m) => m.dispose());
        } else {
          obj.material.dispose();
        }
      }
    });
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
