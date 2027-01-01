/* One frame: sky, landscape, enemies and boss inside the rolled and shaken view; then effects, cannons,
   bolts and HUD-like overlays; then the bloom pass; then the reticle on top of everything. */
import { filmSky } from './arriveFilm';
import { carSmoke, streetCars } from './below';
import { flatPen } from './ark';
import { placeTowers } from './towers';
import { drawWorm, duneScenery, wormDepth } from './worm';
import { caveScenery } from './caves';
import { gore } from '../game/gore';
import { drawCracks } from './cracks';
import { drawGlass, drawGore, goreScenery } from './gore';
import { landScenery } from './land';
import { rayScenery } from './rays';
import { passScenery } from './passage';
import { iceScenery } from './ice';
import { pipeScenery } from './pipe';
import { hiveRing, hiveScenery } from './hive';
import { cutSpace } from '../game/strikeCut';
import { drawFilm, filmCam } from './strikeCut';
import { adrift, blaze } from '../game/flee';
import { krakenHigh } from '../game/krakenPass';
import { drawBurn, placeBaits } from './burn';
import { flashNow } from './nuke';
import { ECOL, F, GUN, H, PAL, TYPES, W } from '../config';
import { ctx, cv } from '../dom';
import { crossing, dX, dY, X, Y } from '../level/track';
import { P, S } from '../settings';
import { G, inp, mode } from '../state';
import { allT, lastShield, target } from '../game/combat';
import { AIR_HULL, bWorld } from '../game/bossShape';
import { bossDraw } from './boss';
import { drawOrb } from './orb';
import { drawKrak, krakDepth } from './krakenPass';
import { arkScenery, reveal } from './ark';
import { drawWidowFar } from './widowFar';
import { bore, clearTo } from './bore';
import { C, fromScr, setCam, wsOf } from './camera';
import { diveView } from '../game/dive';
import { RISE_T } from '../game/update';
import { SC, sm, sm2, sm2x, smx } from './canvas';
import { softGlow } from './pace';
import { cockpit, drawBolts, reticle, artCockpit } from './cockpit';
import { drawBits, drawFireworks, drawSquad } from './finale';
import { drawFx } from './fx';
import { drawShieldsLow } from './shields';
import { drawBehindBoss, drawObjects, drawOne } from './objects';
import { drawBelly, drawDeflector, drawJet, drawLaser, drawMissiles } from './special';
import { drawArtillery } from './artillery';
import { drawEscort } from './bridge';
import { drawChest, drawDog, drawSat, drawWing, guardAmong } from './support';
import { early, inAir, screened, walled } from './sight';
import { boreAhead, prof16, arena, arenaFit, backdrop, drawSolid, hills, mouthOf, world } from './world';
import { drawRadar, radarText } from './radar';
import { airScene, drawAirAllies, swell, skyFades } from './airfight';
import { drawCarrier, drawCarrierWreck } from './carrier';
import { drawFoeShip, escortsBy } from './flotilla';
import { drawTrain } from './train';
import { drawArenaShips, drawSeaVR, seaScenery } from './navy';
import { drawMeters, rangeNow } from './meters';
import { drawAir, drawCity } from './city';
import { drawClimbCue } from './tower';
import { rec, startRecording, stopRecording } from './record';
import { vr } from '../vr/flag';
import type { V3 } from '../types';

/** speed lines streaming past */
function dust() {
  if (S.calm || !G.dust) return;
  ctx.strokeStyle = P()[1];
  ctx.globalAlpha = 0.55;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  for (const d of G.dust) {
    const z2 = d.z + G.v * 0.07;
    ctx.moveTo(W / 2 + (d.x / d.z) * F, H / 2 - (d.y / d.z) * F);
    ctx.lineTo(W / 2 + (d.x / z2) * F, H / 2 - (d.y / z2) * F);
  }
  ctx.stroke();
  ctx.globalAlpha = 1;
}

export function render() {
  /* in VR the camera never swings or tilts on its own (the player's head does that), as with Reduce motion */
  const calm = S.calm || vr.on,
    z = G.z,
    a = Math.atan(dX(z + 8)),
    /* climbing out of a hidden path: start below the floor, nose up, and ease up to the rail (with Reduce
       motion, a short straight rise with no tilt) */
    rt = G.rise ? Math.min(1, G.rise.t / (calm ? 0.5 : RISE_T)) : 1,
    low = 1 - rt * rt * (3 - 2 * rt),
    /* (crossing over the train you look down at it a little) */
    pt = Math.atan(dY(z + 8)) + (calm ? 0 : low * 0.5 - (G.train ? 0.2 * crossing(G.L, z) : 0) - 0.12 * krakenHigh()),
    /* breaking into a hidden path: over to the hole in the wall, and round into the tunnel */
    dive = diveView(),
    [mx, my] = G.dive ? mouthOf(G.dive.s) : [0, 0],
    ya = a + dive.yaw;
  setCam({
    x: X(z) + (G.dx || 0) * (1 - dive.over) + mx * dive.over * 0.86 + dive.x,
    y: Y(z) - low * 11 + ((G.lift || 0) + (G.dy || 0)) * (1 - dive.over) + my * dive.over,
    z,
    cy: Math.cos(ya),
    sy: Math.sin(ya),
    cp: Math.cos(pt),
    sp: Math.sin(pt),
    yaw: ya,
    pitch: pt,
  });
  /* in a dogfight the camera is your craft's, wherever it is and whichever way it faces */
  const af = G.af && G.af.ph !== 'offer' ? G.af : null;
  if (af) {
    /* (in VR the horizon stays level, and the view eases after your craft's nose) */
    const yw = vr.on ? (af.vw ?? af.yaw) : af.yaw,
      pc = vr.on ? 0 : af.pitch;
    setCam({
      x: af.p[0],
      y: af.p[1],
      z: af.p[2],
      cy: Math.cos(yw),
      sy: Math.sin(yw),
      cp: Math.cos(pc),
      sp: Math.sin(pc),
      yaw: yw,
      pitch: pc,
    });
  }
  if (G.cut) filmCam();
  early.clear();
  if (vr.on) return renderVR();
  /* in the flat view a flying boss in a crevasse parts the walls round its outline too, so none of it ever sinks
     into the rock (VR measures every boss itself); any other arena opened in VR closes again if you leave VR */
  const fly = af ? null : airOutline();
  if (!af && (fly || arena.open)) arenaFit(fly);
  ctx.setTransform(SC, 0, 0, SC, 0, 0);
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 1;
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, W, H);
  ctx.save();
  ctx.translate(W / 2 + G.shx, H / 2 + G.shy);
  ctx.rotate(G.cut ? 0 : G.roll + (G.droll || 0) + diveView().roll);
  ctx.translate(-W / 2, -H / 2);
  if (G.cut) {
    /* the film of the satellite: the wreck and the water falling away below, then space */
    const up = cutSpace(G.cut),
      own = G.cut.film?.back;
    if (own) filmSky(G.cut, own(G.cut));
    else airScene();
    if (up < 1) {
      if (G.boss && !G.cut.film) bossDraw();
      skyFades(up);
    }
    drawFilm();
  } else if (af) {
    /* the dogfight arena: open sky, the ground grid, the edge of the combat area and your squadron */
    airScene();
    if (af.cars) carSmoke(flatPen());
    placeTowers();
    drawArenaShips(swell);
    hiveRing();
    /* (circling the War Machine: it's out there with you) */
    if (G.boss && af.bs) {
      drawBehindBoss();
      drawAirAllies(true);
      bossDraw();
      drawGore();
    }
    drawBurn(true);
    drawBurn(false);
    drawCarrier();
    drawObjects();
    drawChest();
    drawAirAllies();
  } else {
    backdrop();
    if (G.sk && G.sk.f > 0.01) {
      ctx.globalAlpha = G.sk.f;
      hills();
      ctx.globalAlpha = 1;
    }
    const air = G.traf?.air,
      /* (a news helicopter is over the roofs, not off in the distance) */
      heli = !!air && !air.far;
    if (!heli) drawAir();
    /* (an enemy carrier coming out of its portal, far off and high over the track) */
    if (!G.cv?.flat) drawCarrier();
    drawFireworks();
    world();
    const low: [number, () => void][] = heli && screened([X(G.z) + air.x, Y(G.z) + air.y, air.z], 6) ? [[air.z - C.z, drawAir]] : [];
    /* (aircraft with a building, a bridge or a mountainside in front of them go in among the scenery: see sight.ts) */
    /* (and the Gyre on its way past, on the ground among it all) */
    const orb: [number, () => void][] = G.orb?.b.z ? [[G.orb.b.z - C.z, drawOrb]] : [];
    /* (and the Kraken on its way under the lagoon) */
    const krak: [number, () => void][] = G.kr?.b.z ? [[krakDepth(), drawKrak]] : [];
    /* (and the carrier you brought down, burning beside the track) */
    const wrk: [number, () => void][] = G.wrk ? [[Math.max(8, G.wrk.c.p[2] - C.z), drawCarrierWreck]] : [];
    /* (and the aircraft carrier, on the water among it all, so nothing beyond it shows through) */
    const flt: [number, () => void][] = G.cv?.flat ? [[Math.max(8, G.cv.p[2] - C.z), drawCarrier], ...escortsBy(G.cv).map(([, g]): [number, () => void] => [Math.max(8, g.sh!.p[2] - C.z), () => drawFoeShip(g, performance.now() / 1000)])] : [];
    /* (and the Widow, walking in from the horizon) */
    const wid: [number, () => void][] = G.wid?.b.z ? [[G.wid.b.z - C.z, drawWidowFar]] : [];
    const wrm: [number, () => void][] = G.wrm ? [[wormDepth(), drawWorm]] : [];
    drawSolid([...flt, ...wrm, ...duneScenery(), ...pipeScenery(), ...iceScenery(), ...hiveScenery(), ...caveScenery(), ...passScenery(), ...landScenery(), ...rayScenery(), ...goreScenery(), ...planesAmong(), ...low, ...orb, ...krak, ...wid, ...wrk, ...arkScenery(prof16), ...seaScenery()]);
    if (heli && !low.length) drawAir();
    /* (everything from here on is painted over the scenery: a tunnel's walls still cover what's past them) */
    boreAhead();
    drawCity();
    dust();
    /* the boss first: everything else in a boss fight (its shots, the flares, power-ups, dart ships) is nearer
       than it, and its solid armour must not hide them */
    /* (but not the planes beyond it) */
    drawBehindBoss();
    if (G.boss) bossDraw();
    drawBurn(true);
    drawBurn(false);
    drawTrain();
    drawEscort();
    drawArtillery();
    drawObjects();
    drawWing();
    drawDog();
    drawSat();
    drawChest();
    drawSquad();
    drawBits();
    /* (and what you can't see, you can't aim at) */
    if (bore.on)
      for (const o of allT()) {
        if (o.sx == null || o.cz == null) continue;
        const [x, y] = fromScr(o.sx, o.sy!);
        if (!clearTo(x, y, o.cz)) o.sx = null;
      }
    bore.on = false;
  }
  ctx.restore();
  /* the Ark going up behind you: its light, warm, round the edges of your view */
  const lit = blaze();
  if (lit) {
    const g = ctx.createRadialGradient(W / 2, H * 0.45, H * 0.2, W / 2, H * 0.45, W * 0.7);
    g.addColorStop(0, 'rgba(255,190,110,0.1)');
    g.addColorStop(1, 'rgba(255,150,60,0.75)');
    ctx.globalAlpha = lit * 0.75;
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    ctx.globalAlpha = 1;
  }
  /* the dip to dark as you leave the rail for a dogfight, or rejoin it, or go through the wall into a hidden path */
  if (G.afk) {
    ctx.globalAlpha = Math.min(1, G.afk);
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, W, H);
    ctx.globalAlpha = 1;
  }
  if (!G.cut) drawFx();
  if (mode !== 'title' && !G.fin && !G.cut) {
    cockpit();
    drawBolts();
    drawLaser();
    drawJet();
    drawBelly();
    drawMissiles();
    /* (drifting clear of the Ark, your own guns fade with everything else) */
    if (adrift() && G.afk) {
      ctx.globalAlpha = Math.min(1, G.afk);
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, W, H);
      ctx.globalAlpha = 1;
    }
  }
  if (!G.cut && (gore.glass.length || gore.smears.length || gore.wipe != null) && mode !== 'title') drawGlass();
  if (!G.cut && !G.fin && mode !== 'title') drawCracks(ctx);
  if (!G.cut) drawDeflector();
  /* dodge and damage edge flashes */
  if (G.dodge > 0) {
    ctx.globalAlpha = (G.dodge / 0.3) * 0.5;
    ctx.strokeStyle = GUN;
    ctx.lineWidth = 6;
    ctx.strokeRect(5, 5, W - 10, H - 10);
    ctx.globalAlpha = 1;
  }
  /* invincible: a gold frame round the view that flickers as it runs out */
  if (G.pw.inv > 0 && !G.cut) {
    const end = G.pw.inv < 2 && !S.calm ? (Math.sin(performance.now() / 60) > 0 ? 1 : 0.35) : 1;
    ctx.globalAlpha = (S.calm ? 0.5 : 0.45 + 0.15 * Math.sin(performance.now() / 180)) * end;
    ctx.strokeStyle = ECOL.pu;
    ctx.lineWidth = 8;
    ctx.strokeRect(6, 6, W - 12, H - 12);
    ctx.globalAlpha = 1;
  }
  /* a hit: red floods in from the edges and fades (once a hit, and hits are over a second apart). On your last shield the
     edges stay red, breathing slowly; steady with Reduce motion */
  const last = lastShield() && !G.cut ? (S.calm ? 0.4 : 0.36 + 0.14 * Math.sin(performance.now() / 420)) : 0,
    red = Math.max(last, Math.min(1, G.hurt / 0.7) * (S.calm ? 0.6 : 0.95));
  if (red > 0.01) {
    const col = S.pal === 'bone' ? PAL.bone[0] : PAL.red[0],
      g = ctx.createRadialGradient(W / 2, H / 2, H * 0.42, W / 2, H / 2, W * 0.62);
    g.addColorStop(0, col + '00');
    g.addColorStop(1, col);
    ctx.globalAlpha = red * 0.75;
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    ctx.globalAlpha = red;
    ctx.strokeStyle = col;
    ctx.lineWidth = 12;
    ctx.strokeRect(6, 6, W - 12, H - 12);
    ctx.globalAlpha = 1;
  }
  /* bloom: downsample the frame twice and add it back */
  smx.clearRect(0, 0, sm.width, sm.height);
  smx.drawImage(cv, 0, 0, sm.width, sm.height);
  const soft = softGlow();
  if (soft) {
    sm2x.clearRect(0, 0, sm2.width, sm2.height);
    sm2x.drawImage(sm, 0, 0, sm2.width, sm2.height);
  }
  /* (screened, not added: colours that are bright already keep their colour, where adding pushed them on to white) */
  ctx.globalCompositeOperation = 'screen';
  ctx.globalAlpha = soft ? 0.36 : 0.55;
  ctx.drawImage(sm, 0, 0, W, H);
  ctx.globalAlpha = 0.42;
  if (soft) ctx.drawImage(sm2, 0, 0, W, H);
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
  if (mode !== 'title' && !G.fin && !G.cut) {
    drawMeters();
    artCockpit();
    if (S.radar) {
      const r = 56,
        y = H - 20 - r,
        /* (not behind a menu, where it would show through the buttons) */
        t = mode === 'play' ? radarText() : '';
      drawRadar(ctx, W / 2, y, r);
      if (t) {
        ctx.font = "700 13px 'Chakra Petch', system-ui, sans-serif";
        ctx.textAlign = 'center';
        ctx.lineWidth = 3;
        ctx.strokeStyle = '#000';
        ctx.fillStyle = '#ffb3bd';
        ctx.strokeText(t, W / 2, y - r - 6);
        ctx.fillText(t, W / 2, y - r - 6);
      }
    }
  }
  if (mode === 'play' && !G.nk) {
    reticle(!!target());
    const far = rangeNow();
    if (far) {
      const left = inp.rx > W - 110;
      ctx.globalAlpha = far.a * 0.92;
      ctx.font = "600 14px 'Chakra Petch', system-ui, sans-serif";
      ctx.textAlign = left ? 'right' : 'left';
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = '#000';
      ctx.fillStyle = '#d6f6ff';
      const x = inp.rx + (left ? -26 : 26),
        y = inp.ry + 30;
      ctx.strokeText(`${far.m} m`, x, y);
      ctx.fillText(`${far.m} m`, x, y);
      ctx.globalAlpha = 1;
    }
    drawClimbCue();
  }
  if (mode === 'play' && !G.fin && !G.cut) drawShieldsLow(ctx);
  /* a nuclear flash, over everything */
  const nuke = flashNow();
  if (nuke) {
    ctx.globalAlpha = nuke.a;
    ctx.fillStyle = nuke.col;
    ctx.fillRect(0, 0, W, H);
    ctx.globalAlpha = 1;
  }
}

/** flat view: the aircraft to paint among the scenery, with how far off each is */
function planesAmong(): [number, () => void][] {
  const out = guardAmong();
  for (const e of G.en) {
    if (e.gone) continue;
    const w: V3 = [X(e.z) + e.ox, Y(e.z) + e.oy, e.z];
    /* (whatever is behind a building or a mountainside, in the air or on the ground; and anything at all seen into, or out of, a tunnel: its walls hide what's behind them) */
    if (e.type === 'pu' || e.sub || (!screened(w, TYPES[e.type].r) && !(!G.boss && walled(w)))) continue;
    early.add(e);
    /* (what stands on the ground goes in after the strip of ground it's on, or that would hide its feet) */
    out.push([e.z - C.z - (inAir(e) ? 0 : 7), () => drawOne(e)]);
  }
  return out;
}
/** a flying military boss's outline in track terms (across from the centre line, height, z), front to back */
function airOutline(): V3[] | null {
  const b = G.boss,
    pts = b && b.phase !== 'die' ? AIR_HULL[b.kind] : null;
  if (!b || !pts) return null;
  const out: V3[] = [];
  for (const z of [-40, 0, 36])
    for (const [x, y] of pts) {
      const w = bWorld(x, y, z, 0);
      out.push([Math.abs(w[0] - X(w[2])), w[1] - Y(w[2]), w[2]]);
    }
  return out;
}
/** in VR: build this frame's landscape queue and record the enemies, bosses and fighters in camera space for the
    headset's scene (vr/vr.ts), without painting the flat view. Drawing them still places them on the flat view's
    screen, which aiming and the lock-on use. */
function renderVR() {
  if (G.cut?.film?.back) {
    startRecording();
    drawFilm();
    vr.parts = stopRecording();
    return;
  }
  if (G.af && G.af.ph !== 'offer') {
    /* a dogfight: the headset draws the arena itself (vr/arena.ts); everything flying in it is recorded */
    startRecording();
    if (G.cut) {
      if (G.boss && !G.cut.film && cutSpace(G.cut) < 0.5) bossDraw();
      drawFilm();
      vr.parts = stopRecording();
      return;
    }
    drawArenaShips(swell);
    hiveRing();
    streetCars();
    placeTowers();
    reveal();
    if (G.boss && G.af.bs) bossDraw();
    drawGore();
    placeBaits();
    drawCarrier();
    drawObjects();
    drawChest();
    drawAirAllies();
    vr.parts = stopRecording();
    return;
  }
  ctx.setTransform(SC, 0, 0, SC, 0, 0);
  backdrop();
  world();
  startRecording();
  drawSeaVR();
  drawFireworks();
  drawSquad();
  drawBits();
  drawAir();
  drawCity();
  for (const [, f] of duneScenery()) f();
  for (const [, f] of pipeScenery()) f();
  for (const [, f] of iceScenery()) f();
  for (const [, f] of hiveScenery().sort((p, q) => q[0] - p[0])) f();
  for (const [, f] of caveScenery().sort((p, q) => q[0] - p[0])) f();
  for (const [, f] of [...passScenery(), ...landScenery(), ...rayScenery()].sort((p, q) => q[0] - p[0])) f();
  drawWorm();
  drawOrb();
  drawKrak();
  drawWidowFar();
  for (const [, f] of arkScenery(prof16).sort((p, q) => q[0] - p[0])) f();
  drawCarrierWreck();
  drawCarrier();
  drawTrain();
  drawEscort();
  drawArtillery();
  drawObjects();
  drawWing();
  drawDog();
  const b0 = rec.parts.length;
  if (G.boss) bossDraw();
  /* measure the boss, in track terms, so a crevasse can open round it */
  const bp = rec.parts.slice(b0);
  arenaFit(
    G.boss && bp.length
      ? bp.flatMap((p) =>
          p.v.map((v) => {
            const w = wsOf(v),
              r = p.tube ?? 0;
            return [Math.abs(w[0] - X(w[2])) + r, w[1] - Y(w[2]) - r, w[2]] as V3;
          }),
        )
      : null,
  );
  drawGore();
  drawSat();
  drawChest();
  vr.parts = stopRecording();
}
