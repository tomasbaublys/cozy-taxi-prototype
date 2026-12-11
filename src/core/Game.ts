import * as THREE from 'three';
import { CameraRig } from './CameraRig';
import { type DriveCommand, DriveController } from './DriveController';
import { Input } from './Input';
import { Lighting } from './Lighting';
import { sfx } from './Sfx';
import { buildArena, type Arena } from '../entities/Arena';
import { Dust } from '../entities/Dust';
import { Player } from '../entities/Player';
import { SkidMarks } from '../entities/SkidMarks';
import { Taxi } from '../entities/Taxi';
import { CoreLoop } from '../game/CoreLoop';
import { driverIntent } from '../game/Approach';
import { PlayerState } from '../game/PlayerState';
import { INTRO_SWOOP, Shift } from '../game/Shift';
import { DriveFx } from '../game/DriveFx';
import { Weather } from '../game/Weather';
import { WorldFx } from '../game/WorldFx';
import { ActionButtons } from '../ui/ActionButtons';
import { DebugHud } from '../ui/DebugHud';
import { SoundHint } from '../ui/SoundHint';
import { Music } from './Music';
import { Speedometer } from '../ui/Speedometer';
import { EnterRing } from '../ui/EnterRing';
import { Joystick } from '../ui/Joystick';
import { PauseMenu } from '../ui/PauseMenu';

const MAX_FRAME_DT = 1 / 20;
const STEP = 1 / 60;
/** Command fed to the taxi while nobody is driving (parking brake handled by Taxi.parked). */
const PARKED: DriveCommand = { throttle: 0, steer: 0, handbrake: false };

export class Game {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly cameraRig: CameraRig;
  private readonly lighting: Lighting;
  private readonly input: Input;
  private readonly drive = new DriveController();
  private readonly arena: Arena;
  private readonly taxi = new Taxi();
  private readonly player = new Player();
  private readonly playerState: PlayerState;
  private readonly loop: CoreLoop;
  private readonly skids = new SkidMarks();
  private readonly dust = new Dust();
  private readonly joystick: Joystick;
  private readonly hud: DebugHud;
  private readonly enterRing: EnterRing;
  private readonly buttons: ActionButtons;
  private viewW = 1;
  private viewH = 1;
  private readonly timer = new THREE.Timer();
  private readonly wheelL = new THREE.Vector3();
  private readonly wheelR = new THREE.Vector3();
  private dustAccumulator = 0;
  private readonly world: WorldFx;
  private readonly weather: Weather;
  private readonly driveFx: DriveFx;
  private readonly shift: Shift;
  private readonly pause: PauseMenu;
  private readonly speedo: Speedometer;
  private readonly soundHint: SoundHint;
  private readonly music = new Music();

  constructor(private readonly container: HTMLElement) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    // ACES plus a touch of saturation / contrast (CustomToneMapping, see Lighting.ts): crisper on big screens.
    this.renderer.toneMapping = THREE.CustomToneMapping;
    this.renderer.toneMappingExposure = 0.93;
    container.appendChild(this.renderer.domElement);

    this.cameraRig = new CameraRig(9 / 16);
    this.lighting = new Lighting(this.scene);
    this.arena = buildArena();
    this.playerState = new PlayerState(this.player, this.taxi, this.arena.colliders);
    this.world = new WorldFx(this.arena, this.taxi, this.player);
    this.weather = new Weather(this.scene, this.lighting.sun, this.world.burst, this.arena.trees);
    this.driveFx = new DriveFx(this.taxi, this.cameraRig, this.world.burst, container);

    this.input = new Input(container);
    this.joystick = new Joystick(container, this.input);
    this.enterRing = new EnterRing(container, this.playerState);
    this.buttons = new ActionButtons(container, this.input, this.playerState);
    this.loop = new CoreLoop(this.scene, container, this.taxi, this.playerState, this.arena.colliders);
    this.hud = new DebugHud(container);
    this.shift = new Shift(container, this.loop, this.playerState, this.player, this.taxi);
    this.pause = new PauseMenu(container);
    this.speedo = new Speedometer(container);
    this.soundHint = new SoundHint(container);
    this.pause.onReset = () => Shift.restart(this.loop);
    if (import.meta.env.DEV) this.loop.cash.onTripleTap = () => this.hud.toggle();
    this.driveFx.onDriftEnd = (s, boosted) => this.shift.driftEnded(s, boosted);
    this.input.onFirstInput = () => {
      this.shift.firstInput();
      this.cameraRig.skipSwoop();
      sfx.unlock();
    };
    sfx.installAutoUnlock(); // first tap / click / key creates + resumes the AudioContext

    this.scene.add(
      this.arena.group, this.weather.root, this.taxi.rig.root, this.player.root,
      this.skids.mesh, this.dust.mesh, this.world.burst.mesh, this.world.leaves.mesh, this.driveFx.lines.mesh, this.enterRing.marker,
    );

    // Start on foot ~4.5 m below the driver door (screen-up = +Z, door on the cab's +X side),
    // so the whole cab and the door ring sit in frame just above the player.
    this.taxi.position.set(0, 0, 0);
    this.taxi.update(0.001, PARKED, this.arena.colliders); // sync mesh
    this.player.place(1.5, -4.5, 0);
    this.cameraRig.setOnFoot(true);
    this.cameraRig.snapTo(this.player.position);
    // Fresh intro: the title lingers while the camera glides down over the town to the player.
    if (this.shift.introActive) this.cameraRig.introSwoop(new THREE.Vector3(-2, 64, -14), new THREE.Vector3(-2, 0, 24), INTRO_SWOOP);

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
    this.viewW = w;
    this.viewH = h;
    this.cameraRig.setAspect(w / h);
  };

  private readonly frame = (time: number): void => {
    this.timer.update(time);
    const dt = Math.min(this.timer.getDelta(), MAX_FRAME_DT);
    if (dt <= 0) return;
    if (this.pause.open || this.shift.paused) {
      // Paused: world frozen (objective timers too), engine hushed, still drawn behind the menu.
      sfx.loops(0, 48, 0);
      this.updateMusic(); // keeps playing behind the menu; toggles apply at once
      this.renderer.render(this.scene, this.cameraRig.camera);
      return;
    }

    // Sub-step so physics behaves identically at 30/60/120 Hz.
    const steps = Math.max(1, Math.ceil(dt / STEP - 1e-6));
    const h = dt / steps;
    for (let i = 0; i < steps; i++) {
      this.input.update(h);
      // Consumed every step in every state, so a stale press can never fire later.
      const action = this.input.consumeAction();
      const s = this.input.state;
      const move = this.cameraRig.screenToWorld(s.x, s.y);
      this.playerState.update(h, move.x, move.z, action);
      const steering = this.playerState.acceptsDriveInput;
      driverIntent.x = steering ? move.x : 0; // stick vector length = magnitude
      driverIntent.z = steering ? move.z : 0;
      this.loop.step(h, s.magnitude);
      this.shift.step(h);

      // Cab is held (no throttle) while a passenger climbs in/out or an auto-brake runs.
      const cmd = this.playerState.acceptsDriveInput && !this.loop.holdsCab
        ? this.drive.update(s, {
            yaw: this.taxi.yaw,
            forwardSpeed: this.taxi.forwardSpeed,
            blocked: this.taxi.inContact,
            screenToWorld: this.cameraRig.screenToWorld,
          }, h)
        : PARKED;
      this.taxi.wet = this.arena.inWater(this.taxi.position.x, this.taxi.position.z) ? 1 : 0;
      this.taxi.update(h, cmd, this.arena.colliders);
    }

    const driving = this.playerState.isDriving;
    const focus = driving ? this.taxi : this.player;
    this.cameraRig.setOnFoot(!driving);
    this.updateEffects(dt);
    this.cameraRig.update(dt, focus.position, focus.velocity, driving ? this.taxi.speedRatio : 0);
    this.world.update(dt, this.cameraRig.camera, driving);
    this.driveFx.update(dt, driving, this.viewW, this.viewH);
    this.lighting.follow(this.cameraRig.focusPoint);
    this.weather.update(dt, this.cameraRig.focusPoint, this.taxi);
    this.joystick.update();
    this.enterRing.update(dt, this.cameraRig.camera, this.viewW, this.viewH);
    this.buttons.update();
    this.loop.render(dt, this.cameraRig.camera, this.viewW, this.viewH, driving, focus.position);
    this.speedo.update(dt, driving, Math.abs(this.taxi.forwardSpeed), this.taxi.topSpeed, this.taxi.boosting);
    this.soundHint.update(dt);
    this.updateMusic();
    this.shift.render(dt, this.cameraRig.camera);
    this.hud.update(dt, focus.speed, this.taxi.driftAmount, this.input.state.source, this.playerState.mode, this.shift.debugText);
    this.renderer.render(this.scene, this.cameraRig.camera);
  };

  private updateMusic(): void {
    this.music.update(sfx.context, sfx.muted || !sfx.musicOn, this.shift.introActive);
  }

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
