import * as THREE from 'three';
import { CameraRig } from './CameraRig';
import { DriveController } from './DriveController';
import { Input } from './Input';
import { Lighting } from './Lighting';
import { buildArena, type Arena } from '../entities/Arena';
import { Dust } from '../entities/Dust';
import { SkidMarks } from '../entities/SkidMarks';
import { Taxi } from '../entities/Taxi';
import { DebugHud } from '../ui/DebugHud';
import { Joystick } from '../ui/Joystick';

const MAX_FRAME_DT = 1 / 20;
const STEP = 1 / 60;

export class Game {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly cameraRig: CameraRig;
  private readonly lighting: Lighting;
  private readonly input: Input;
  private readonly drive = new DriveController();
  private readonly arena: Arena;
  private readonly taxi = new Taxi();
  private readonly skids = new SkidMarks();
  private readonly dust = new Dust();
  private readonly joystick: Joystick;
  private readonly hud: DebugHud;
  private readonly timer = new THREE.Timer();
  private readonly wheelL = new THREE.Vector3();
  private readonly wheelR = new THREE.Vector3();
  private dustAccumulator = 0;

  constructor(private readonly container: HTMLElement) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    container.appendChild(this.renderer.domElement);

    this.cameraRig = new CameraRig(9 / 16);
    this.lighting = new Lighting(this.scene);
    this.arena = buildArena();
    this.scene.add(this.arena.group, this.taxi.rig.root, this.skids.mesh, this.dust.mesh);

    this.input = new Input(container);
    this.joystick = new Joystick(container, this.input);
    this.hud = new DebugHud(container);
    this.input.onFirstInput = () => this.hud.hideHint();

    this.taxi.position.set(0, 0, 0);
    this.cameraRig.snapTo(this.taxi.position);

    window.addEventListener('resize', this.resize);
    window.visualViewport?.addEventListener('resize', this.resize);
    this.resize();
  }

  start(): void {
    // Pre-compile every shader (incl. dust / skid FX) so nothing stalls on the first input.
    this.dust.emit(this.taxi.position, this.taxi.velocity, 0);
    this.dust.update(0);
    this.renderer.compile(this.scene, this.cameraRig.camera);
    this.renderer.render(this.scene, this.cameraRig.camera);
    this.dust.update(10); // expire the warm-up puff
    this.timer.connect(document);
    this.renderer.setAnimationLoop(this.frame);
  }

  /** 9:16 framed on desktop, full-bleed on phones / narrow windows. */
  private readonly resize = (): void => {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const isPhone = window.matchMedia('(pointer: coarse)').matches || vw / vh < 0.75;
    const w = isPhone ? vw : Math.min(vw, Math.round((vh * 9) / 16));
    const h = isPhone ? vh : Math.min(vh, Math.round((w * 16) / 9));
    this.container.style.width = `${w}px`;
    this.container.style.height = `${h}px`;
    this.container.classList.toggle('framed', !isPhone);
    this.renderer.setSize(w, h, false);
    this.cameraRig.setAspect(w / h);
  };

  private readonly frame = (time: number): void => {
    this.timer.update(time);
    const dt = Math.min(this.timer.getDelta(), MAX_FRAME_DT);
    if (dt <= 0) return;

    // Sub-step so physics behaves identically at 30/60/120 Hz.
    const steps = Math.max(1, Math.ceil(dt / STEP - 1e-6));
    const h = dt / steps;
    for (let i = 0; i < steps; i++) {
      this.input.update(h);
      const cmd = this.drive.update(this.input.state, {
        yaw: this.taxi.yaw,
        forwardSpeed: this.taxi.forwardSpeed,
        screenToWorld: this.cameraRig.screenToWorld,
      });
      this.taxi.update(h, cmd, this.arena.colliders);
    }

    this.updateEffects(dt);
    this.cameraRig.update(dt, this.taxi.position, this.taxi.velocity, this.taxi.speedRatio);
    this.lighting.follow(this.taxi.position);
    this.joystick.update();
    this.hud.update(dt, this.taxi.speed, this.taxi.driftAmount, this.input.state.source);
    this.renderer.render(this.scene, this.cameraRig.camera);
  };

  private updateEffects(dt: number): void {
    const taxi = this.taxi;
    const skidding = taxi.isSkidding;
    taxi.rearWheelPoints(this.wheelL, this.wheelR);
    this.skids.track(0, this.wheelL, skidding);
    this.skids.track(1, this.wheelR, skidding);

    if (skidding) {
      const strength = Math.max(taxi.driftAmount, 0.5);
      this.dustAccumulator += dt * (18 + 30 * strength);
      while (this.dustAccumulator >= 1) {
        this.dustAccumulator -= 1;
        this.dust.emit(Math.random() < 0.5 ? this.wheelL : this.wheelR, taxi.velocity, strength);
      }
    } else {
      this.dustAccumulator = 0;
    }
    this.dust.update(dt);
  }
}
