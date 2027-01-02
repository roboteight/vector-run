/* The HUD is real HTML over the canvas, so screen readers and forced colours work. Each field only
   touches the DOM when its value changes. */
import { face, initFaces } from './icons';
import { escorts } from '../game/flotilla';
import { sectorName } from '../game/endless';
import { shieldCol } from '../render/shields';
import { trainLeft } from '../game/train';
import { engineBare, gunsLeft } from '../game/trainShape';
import { vr } from '../vr/flag';
import { escapeIn, shipHealth } from '../game/carrier';
import { airLeft, youFly } from '../game/airfight';
import { need, ROMAN, SPEC, SPECIALS } from '../config';
import { $ } from '../dom';
import { bossDoing, bossLeft, look } from '../game/boss';
import { AIR_KILLS, AIR_MAX, airReach, satReach } from '../game/support';
import { G } from '../state';
import { FUSE, fused } from '../game/fusion';
import { hot } from '../game/heat';
import { maxShield } from '../game/upgrades';

let hc: Record<string, unknown> = {};
export const resetHud = () => (hc = {});
const hs = <T>(k: string, v: T, fn: (v: T) => void) => {
  if (hc[k] !== v) {
    hc[k] = v;
    fn(v);
  }
};
const el = {
  sector: $('#h-sector'),
  score: $('#h-score'),
  combo: $('#h-combo'),
  pw: $('#h-pw'),
  gun: $('#h-gun-t'),
  ammo: $('#h-ammo'),
  chg: $<HTMLMeterElement>('#h-chg'),
  shield: $('#h-shield'),
  shieldT: $('#h-shield-t'),
  shieldN: $('#h-shield-n'),
  bomb: $<HTMLButtonElement>('#bomb'),
  sat: $<HTMLButtonElement>('#sat'),
  air: $<HTMLButtonElement>('#air'),
  defl: $<HTMLButtonElement>('#defl'),
  spec: $<HTMLButtonElement>('#spec'),
  spsw: $<HTMLButtonElement>('#spsw'),
  bossW: $('#h-bossw'),
  boss: $<HTMLMeterElement>('#h-boss'),
  bossT: $('#h-boss-t'),
  prog: $<HTMLProgressElement>('#h-prog'),
};

const guns = () => G.cv!.guns.filter((g) => !g.gone).length;
/** in a dogfight, how the carrier is doing */
function shipLeft() {
  const c = G.cv;
  if (!c) return '';
  if (c.ph === 'fight') {
    const n = guns();
    return ` · ${n} carrier gun${n === 1 ? '' : 's'}`;
  }
  if (c.ph === 'pull' && c.hull) return ` · Hull ${Math.ceil((100 * c.hull.hp) / c.hull.max)}%, escapes in ${escapeIn()}`;
  return c.ph === 'crash' ? ' · Carrier going down' : '';
}
/** (round the aircraft carrier) the ships still with it */
function escortsLeft() {
  const e = ['fight', 'pull'].includes(G.cv!.ph) ? escorts(G.cv!).length : 0;
  return e ? ` · ${e} escort${e === 1 ? '' : 's'}` : '';
}
export function hud() {
  hs('sec', sectorName(), (v) => (el.sector.textContent = v));
  hs('sc', G.score, (v) => (el.score.textContent = v.toLocaleString()));
  hs('cb', G.combo, (v) => (el.combo.textContent = v > 1 ? `×${v}` : ''));
  hs(
    'pw',
    [
      G.af?.ph === 'back' ? 'Returning to the rail' : (G.af?.bs || G.af?.ship) && G.af.ph !== 'offer' ? ((G.af.bs ?? G.af.ship) === 'free' ? 'Flying free' : 'Circling it') + (G.af.ship && G.cv ? escortsLeft() : '') : G.af && G.af.ph !== 'offer' ? `Dogfight · ${airLeft()} bandit${airLeft() === 1 ? '' : 's'} left${shipLeft()}` : '',
      /* (the boost is on a VR thumbstick) */
      vr.on && youFly() ? (G.af!.brake ? 'Braking' : G.af!.boost ? 'Boosting' : G.af!.bcool ? `Boost in ${Math.ceil(G.af!.bcool)}` : 'Boost ready') : '',
      hot() ? 'Cannons overheated' : '',
      G.fuse ? `${FUSE[G.fuse.k].name} ${Math.ceil(G.fuse.t)}` : '',
      G.unstop ? 'Unstoppable' : '',
      G.loaded ? 'Armed to the core' : '',
      G.pw.inv > 0 ? `Invincible ${Math.ceil(G.pw.inv)}` : '',
      G.pw.mag > 0 ? `Magnet ${Math.ceil(G.pw.mag)}` : '',
      G.pw.spread > 0 && !fused('storm') ? `Spread ${Math.ceil(G.pw.spread)}` : '',
      G.pw.rapid > 0 && !fused('storm') ? `Rapid ${Math.ceil(G.pw.rapid)}` : '',
    ]
      .filter(Boolean)
      .join(' · '),
    (v) => (el.pw.textContent = v),
  );
  /* in a dogfight you're flying, Boost stands in for Satellite, which only works on the rail */
  hs('bst', youFly() ? (G.af!.brake ? 'Braking' : G.af!.boost ? 'Boosting' : G.af!.bcool ? `Boost in ${Math.ceil(G.af!.bcool)}` : 'Boost') : '', (v) => {
    const b = $<HTMLButtonElement>('#boost');
    b.hidden = !v;
    el.sat.hidden = !!v;
    if (v) face(b, v);
  });
  hs('gun', G.tier, (v) => {
    el.gun.textContent = `Mk ${ROMAN[v]}`;
    el.chg.max = v >= 4 ? 1 : need(v);
  });
  hs('ammo', G.loaded ? -2 : G.tier > 1 ? G.ammo : -1, (v) => (el.ammo.textContent = v === -2 ? 'Unlimited shots' : v < 0 ? '' : `${v} shots`));
  hs('chg', G.tier >= 4 ? -1 : G.chg, (v) => (el.chg.value = v < 0 ? 1 : v));
  hs('sh', G.shield + maxShield() * 100, (key) => {
    const v = key % 100,
      max = Math.floor(key / 100);
    el.shield.replaceChildren(
      ...Array.from({ length: max }, (_, i) => {
        const p = document.createElement('i');
        if (i < v) p.className = 'on';
        return p;
      }),
    );
    el.shieldT.textContent = `Shield ${v} of ${max}`;
    el.shieldN.textContent = `Shield ${v}/${max}`;
    el.shield.parentElement!.style.setProperty('--sh', shieldCol(v));
  });
  hs('bm', G.bombs, (v) => {
    face(el.bomb, `Nova ×${v}`);
    el.bomb.disabled = !v;
    /* (each button's name starts with the words on it, so voice control can press it) */
    el.bomb.setAttribute('aria-label', `Nova ×${v}: bombs left${v < 3 ? ', recharging' : ''}`);
  });
  /* the button fills as the next nova recharges */
  hs('nc', G.bombs < 3 ? Math.round(G.nc * 50) * 2 : 0, (v) => el.bomb.style.setProperty('--p', v + '%'));
  const sky = satReach();
  hs('sat', G.sats * 4 + (sky ? 2 : 0) + (G.sat ? 1 : 0), () => {
    face(el.sat, `Satellite ×${G.sats}`);
    el.sat.disabled = !G.sats || !!G.sat || !sky;
    el.sat.setAttribute('aria-label', `Satellite ×${G.sats}: Guard strikes left this sector${sky ? '' : ', needs open sky'}`);
  });
  /* the airstrike button fills as you earn the next one, and only works in a boss fight */
  const fight = !!G.boss && G.boss.phase === 'fight' && airReach();
  hs('air', G.air * 4 + (fight ? 2 : 0) + (G.wing?.mode === 'strike' ? 1 : 0) + G.airK * 100, () => {
    face(el.air, `Airstrike ×${G.air}`);
    el.air.disabled = !G.air || !fight || G.wing?.mode === 'strike';
    el.air.setAttribute(
      'aria-label',
      `Airstrike ×${G.air}: earned for boss fights${G.air < AIR_MAX ? `, ${AIR_KILLS - G.airK} kills to the next` : ''}${fight ? '' : ', needs a boss under open sky'}`,
    );
  });
  hs('airk', G.air < AIR_MAX ? Math.round((G.airK / AIR_KILLS) * 50) * 2 : 0, (v) => el.air.style.setProperty('--p', v + '%'));
  hs('df', G.df, (v) => {
    el.defl.setAttribute('aria-pressed', v ? 'true' : 'false');
    face(el.defl, v ? 'Deflector on' : 'Deflector');
  });
  hs('de', Math.round(G.de * 50) * 2, (v) => el.defl.style.setProperty('--p', v + '%'));
  /* the roll buttons dim while the roll recharges */
  hs('rc', (G.brlCool ?? 0) > 0 || G.brl ? 1 : 0, (v) => {
    $('#roll-l').classList.toggle('cool', !!v);
    $('#roll-r').classList.toggle('cool', !!v);
  });
  {
    const k = G.ssel,
      kinds = SPECIALS.filter((s) => G.sp[s] > 0).length;
    hs('spec', k && G.sp[k] > 0 ? `${SPEC[k].name} ×${G.sp[k]}` : '', (v) => {
      face(el.spec, v || 'Special ×0', v ? k : null);
      el.spec.disabled = !v;
      el.spec.setAttribute(
        'aria-label',
        v ? `${v}: fire special weapon` : 'Special ×0: none to fire',
      );
    });
    hs('spsw', kinds, (v) => (el.spsw.disabled = v < 2));
  }
  const tr = G.boss ? null : G.train && G.train.ph !== 'out' && G.train.ph !== 'dead' ? G.train : null;
  const ship = shipHealth();
  hs('bs', ship ? Math.ceil(ship[0]) : tr ? Math.ceil(trainLeft()) : G.boss && G.boss.phase !== 'die' ? Math.ceil(bossLeft()) : -1, (v) => {
    el.bossW.hidden = v < 0;
    if (v >= 0) {
      el.boss.max = ship ? ship[1] : tr ? tr.total : G.boss!.total;
      el.boss.value = v;
    }
  });
  hs(
    'bo',
    ship ? `${G.cv!.flat ? 'Aircraft carrier' : 'Enemy carrier'} · ${G.cv!.ph === 'pull' ? 'hit its hull' : `${guns()} gun${guns() === 1 ? '' : 's'} left`}` : tr ? `Armoured train · ${tr.haul ? `${gunsLeft()} gun${gunsLeft() === 1 ? '' : 's'} left` : `engine ${engineBare() ? 'exposed' : 'shielded'}`}` : G.boss ? look.name + (bossDoing() && ` · ${bossDoing()}`) : '',
    (v) => {
      el.bossT.textContent = v;
      el.boss.setAttribute('aria-label', `${ship ? (G.cv!.flat ? 'Aircraft carrier' : 'Enemy carrier') : tr ? 'Armoured train' : look.name} health`);
    },
  );
  hs('pr', Math.min(100, Math.round((G.z / G.L.len) * 100)), (v) => (el.prog.value = v));
}
initFaces();
