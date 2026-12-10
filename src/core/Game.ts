import * as THREE from 'three';
import { CameraRig } from './CameraRig';
import { type DriveCommand, DriveController } from './DriveController';
import { Input } from './Input';
import { Lighting } from './Lighting';
import { sfx } from './Sfx';
import { buildArena, type Arena } from '../entities/Arena';
import { Beacon } from '../entities/Beacon';
import { Dust } from '../entities/Dust';
import { Passenger } from '../entities/Passenger';
import { RouteArrow } from '../entities/RouteArrow';
import { Player } from '../entities/Player';
import { SkidMarks } from '../entities/SkidMarks';
import { Taxi } from '../entities/Taxi';
import { PlayerState } from '../game/PlayerState';
import { RideManager, ZONE_RADIUS } from '../game/RideManager';
import { CashHud } from '../ui/CashHud';
import { EdgeIndicator } from '../ui/EdgeIndicator';
import { ProgressRing } from '../ui/ProgressRing';
import { ActionButtons } from '../ui/ActionButtons';
import { DebugHud } from '../ui/DebugHud';
import { EnterRing } from '../ui/EnterRing';
import { Joystick } from '../ui/Joystick';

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
  private readonly passenger = new Passenger();
  private readonly pickupBeacon = new Beacon(0xff6b5a, ZONE_RADIUS, false);
  private readonly destBeacon = new Beacon(0x4fd1b5, ZONE_RADIUS, true);
  private readonly routeArrow = new RouteArrow();
  private readonly ride: RideManager;
  private readonly rideRing: ProgressRing;
  private readonly cash: CashHud;
  private readonly edge: EdgeIndicator;
  private readonly ringPos = new THREE.Vector3();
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
    this.playerState = new PlayerState(this.player, this.taxi, this.arena.colliders);
    this.ride = new RideManager(
      this.passenger, this.taxi, this.playerState, this.arena.colliders, this.pickupBeacon, this.destBeacon,
    );

    this.input = new Input(container);
    this.joystick = new Joystick(container, this.input);
    this.enterRing = new EnterRing(container, this.playerState);
    this.buttons = new ActionButtons(container, this.input, this.playerState);
    this.rideRing = new ProgressRing(container);
    this.cash = new CashHud(container);
    this.edge = new EdgeIndicator(container);
    this.ride.onFare = (amount, at) => this.cash.add(amount, at, this.cameraRig.camera, this.viewW, this.viewH);
    this.hud = new DebugHud(container);
    this.input.onFirstInput = () => {
      this.hud.hideHint();
      sfx.unlock();
    };
    container.addEventListener('pointerdown', () => sfx.unlock());

    this.scene.add(
      this.arena.group, this.taxi.rig.root, this.player.root,
      this.skids.mesh, this.dust.mesh, this.enterRing.marker,
      this.passenger.root, this.pickupBeacon.root, this.destBeacon.root, this.routeArrow.root,
    );

    // Start on foot ~4.5 m below the driver door (screen-up = +Z, door on the cab's +X side),
    // so the whole cab and the door ring sit in frame just above the player.
    this.taxi.position.set(0, 0, 0);
    this.taxi.update(0.001, PARKED, this.arena.colliders); // sync mesh
    this.player.place(1.5, -4.5, 0);
    this.cameraRig.setOnFoot(true);
    this.cameraRig.snapTo(this.player.position);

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
      this.ride.update(h);

      // Cab is held (no throttle) while a passenger climbs in or out.
      const cmd = this.playerState.acceptsDriveInput && !this.ride.holdsCab
        ? this.drive.update(s, {
            yaw: this.taxi.yaw,
            forwardSpeed: this.taxi.forwardSpeed,
            blocked: this.taxi.inContact,
            screenToWorld: this.cameraRig.screenToWorld,
          }, h)
        : PARKED;
      this.taxi.update(h, cmd, this.arena.colliders);
    }

    const driving = this.playerState.isDriving;
    const focus = driving ? this.taxi : this.player;
    this.cameraRig.setOnFoot(!driving);
    this.updateEffects(dt);
    this.cameraRig.update(dt, focus.position, focus.velocity, driving ? this.taxi.speedRatio : 0);
    this.lighting.follow(focus.position);
    this.joystick.update();
    this.enterRing.update(dt, this.cameraRig.camera, this.viewW, this.viewH);
    this.buttons.update();
    this.updateRideUi(dt, driving);
    this.hud.update(dt, focus.speed, this.taxi.driftAmount, this.input.state.source, this.playerState.mode);
    this.renderer.render(this.scene, this.cameraRig.camera);
  };

  private updateRideUi(dt: number, driving: boolean): void {
    const ride = this.ride;
    const cam = this.cameraRig.camera;
    this.routeArrow.update(dt, this.taxi.position, ride.hasTarget ? ride.target : null, cam, driving);
    const pickup = ride.mode === 'Waiting';
    const variant = pickup ? 'pickup' : 'dropoff';
    this.edge.update(
      driving && ride.hasTarget && this.routeArrow.targetOffScreen, ride.target, pickup ? '🙋' : '🏁', variant,
      cam, this.viewW, this.viewH,
    );
    this.rideRing.update(
      ride.ringVisible, ride.progress, !ride.filling, pickup ? '🙋' : '🏁', variant,
      ride.ringAnchor(this.ringPos), cam, this.viewW, this.viewH,
    );
    this.cash.update(dt);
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
