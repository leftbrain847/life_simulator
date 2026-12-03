// Neighbors in the world: one figure per neighbor in world.neighbors, built from their look (src/render/people/),
// eased to where the sim has them, turned the way they go, and playing their action's anim. A soft ring in the
// household's colour marks the selected Neighbor, a thought bubble shows what they are doing or want, and a name tag
// (its dot tinted by mood) shows on hover.
//
//   const people = createPeople(scene, { base: 'assets/', device: 'phone' | 'desktop' });
//   people.sync(world, dt)              // every frame
//   people.pickNeighbor(raycaster)      // -> neighbor id | null
//   people.select(id) ; people.hover(id) ; people.figureOf(id) -> THREE.Object3D | null ; people.dispose()
//
// A Neighbor's anim word picks a behaviour (people/behaviours.js): a clip underneath (idle, walk, run, talk) and
// world_builder's procedural body layers over it (vendor/world_builder/body_pose.js: sit, lie, kneel, lean, table, lap,
// drink, stir, sweep, point, hand talk, the head's look-at; plus people/poses.js: wave, hug, kiss, dance, ...), eased in
// and out. Furniture comes from n.action.spot when the sim gives it ({ seat, front: { ahead, top }, bed: { x, z, top,
// head } }), else from BEHAVIOURS.furniture where they stand; n.action.with (a Neighbor id) is who they look at.
import * as THREE from 'three';
import { buildFigure, preload } from './people/figure.js';
import { toSpec, stableKey } from './people/spec.js';
import { newTrack, stepTrack, animOf, isMoving, TRACK } from './people/track.js';
import { BEHAVIOURS, behaviourOf, itemFor, seedOf } from './people/behaviours.js';
import { extendBodies } from './people/poses.js';
import { newRetry, mayBuild, failed, succeeded } from './people/retry.js';
import { fixtureSpot, onSpot } from './people/spots.js';
import { itemOf } from '../sim/index.js';
import { createBodies } from '../../vendor/world_builder/body_pose.js';
import { makeRing, pulseRing, makeBubble, setBubble, makeTag, setTag, iconFor, MARKERS } from './people/markers.js';
import { PHONE } from '../../vendor/3d_engine/budget.js';

export const PEOPLE = {
  /** Household colours when a household carries none (by order of first sight). */
  householdColors: ['#4fb3bf', '#f2a541', '#8e7cc3', '#e0566b', '#7fb069', '#5b8def'],
  bubbles: 'selected', // 'selected' | 'all' | 'none'
  reshapesPerFrame: 1, // figures re-dressed per frame (an outfit change bakes on the CPU)
  pickRadius: 0.32,
  /** drawn while a figure cannot be built (its assets failed after every retry, people/retry.js) */
  standIn: { radius: 0.2, height: 1.7, color: '#9aa3ad' },
  hideAway: true, // a Neighbor at work or school is not drawn
};

export function createPeople(scene, o = {}) {
  const base = o.base ?? 'assets/', phone = o.device ? o.device === 'phone' : PHONE;
  const group = new THREE.Group(); group.name = 'neighbors'; scene.add(group);
  const entries = new Map(), hhColor = new Map();
  let selected = null, hovered = null, time = 0, alive = true, building = 0;
  const ring = makeRing('#ffffff'); ring.visible = false; group.add(ring);
  const proxyGeo = new THREE.CylinderGeometry(PEOPLE.pickRadius, PEOPLE.pickRadius, 1, 10).translate(0, 0.5, 0);
  const proxyMat = new THREE.MeshBasicMaterial({ visible: false });
  const SI = PEOPLE.standIn, standGeo = new THREE.CapsuleGeometry(SI.radius, SI.height - SI.radius * 2, 4, 10).translate(0, SI.height / 2, 0);
  const standMat = new THREE.MeshStandardMaterial({ color: SI.color, roughness: 0.8 });
  const bodies = createBodies(group, undefined, undefined, extendBodies);

  const colorOf = (world, hid) => {
    const h = world.households?.[hid]; if (h?.color) return h.color;
    if (!hhColor.has(hid)) hhColor.set(hid, PEOPLE.householdColors[hhColor.size % PEOPLE.householdColors.length]);
    return hhColor.get(hid);
  };
  function specOf(n, anim) { return toSpec(n.look, { age: n.age, outfit: BEHAVIOURS.outfit[anim] || 'everyday' }); }

  function entryFor(n) {
    let e = entries.get(n.id);
    if (e) return e;
    const holder = new THREE.Group(); holder.name = `neighbor:${n.id}`; group.add(holder);
    const proxy = new THREE.Mesh(proxyGeo, proxyMat); proxy.userData.neighbor = n.id; proxy.scale.y = 1.7; holder.add(proxy);
    const bubble = makeBubble(), tag = makeTag(); group.add(bubble, tag);
    e = { id: n.id, holder, proxy, bubble, tag, fig: null, body: null, key: '', want: null, pending: null, track: newTrack(n), anim: 'idle', clip: 'idle', seed: seedOf(n.id), retry: newRetry(), standIn: null };
    entries.set(n.id, e); return e;
  }
  /** Build or re-dress a figure for this spec (async; the old figure stays drawn until the new one is ready). */
  function dress(e, spec, key) {
    e.want = key;
    if (e.pending) return; // one change at a time; the next frame asks again if this one is stale
    if (!mayBuild(e.retry, key, time)) return; // a look that failed waits before trying again (retry.js)
    if (e.fig && e.fig.spec.base === spec.base) {
      if (reshapes <= 0) return; reshapes--;
      e.pending = key;
      preload(base, spec).then(() => (alive && e.want === key ? e.fig.setSpec(spec).then(() => true) : false)).then((done) => { e.pending = null; if (done) { e.key = key; succeeded(e.retry); } }, (err) => { e.pending = null; if (failed(e.retry, key, time) && e.retry.fails === 1) console.warn('neighbor re-dress failed; retrying', e.id, err); });
      return;
    }
    if (building >= (phone ? 1 : 2)) return;
    building++; e.pending = key;
    buildFigure(base, spec).then((fig) => {
      building--;
      if (!alive || !entries.has(e.id) || e.want !== key) { fig.dispose(); if (e.pending === key) e.pending = null; return; }
      if (e.fig) { bodies.hide(e.body); e.fig.dispose(); }
      e.fig = fig; e.body = { root: fig.root }; e.key = key; e.pending = null; group.add(fig.root); e.proxy.scale.y = fig.height; fig.play(e.clip);
      succeeded(e.retry); standIn(e, false);
    }, (err) => {
      building--; e.pending = null;
      const what = failed(e.retry, key, time);
      if (e.retry.fails === 1) console.warn('neighbor figure failed; retrying', e.id, err);
      if (what === 'stand-in') { console.warn('neighbor figure: gave up, drawing a stand-in', e.id); if (!e.fig) standIn(e, true); }
    });
  }
  /** A plain capsule where a figure could not be built (shown only while there is no figure). */
  function standIn(e, on) {
    if (on && !e.standIn) { e.standIn = new THREE.Mesh(standGeo, standMat); e.standIn.castShadow = true; e.holder.add(e.standIn); }
    if (!on && e.standIn) { e.standIn.removeFromParent(); e.standIn = null; }
  }
  function drop(e) {
    if (e.body) bodies.hide(e.body); e.fig?.dispose(); e.holder.removeFromParent(); e.bubble.removeFromParent(); e.tag.removeFromParent();
    e.tag.material.map?.dispose(); e.tag.material.dispose(); e.bubble.material.dispose();
    entries.delete(e.id);
  }

  let reshapes = 0;
  const _v = new THREE.Vector3(), _look = new THREE.Vector3();
  const api = {
    group,
    /** Bring the drawn Neighbors in line with the world; dt in real seconds. */
    sync(world, dt = 0) {
      time += dt; reshapes = PEOPLE.reshapesPerFrame;
      const seen = new Set();
      for (const n of Object.values(world.neighbors || {})) {
        if (!n || (PEOPLE.hideAway && n.away) || !n.pos) continue;
        seen.add(n.id);
        const e = entryFor(n);
        stepTrack(e.track, n, dt);
        const anim = animOf(n, e.track), body = behaviourOf(anim);
        const spec = specOf(n, anim), key = stableKey(spec);
        if (key !== e.key) dress(e, spec, key);
        e.holder.position.set(e.track.x, e.track.y, e.track.z); e.holder.rotation.y = e.track.yaw;
        if (e.fig) {
          const moving = isMoving(n, e.track);
          if (body.clip !== e.clip || moving) e.fig.play(body.clip, { speed: e.track.speed });
          bodies.restore(e.body); // the clip's own pose back under last frame's layers
          e.fig.update(dt);
          // on the fixture's own seat or bed when the sim stood them at its front (spots.js)
          const on = moving ? { n, tr: e.track } : onSpot(n, e.track, fixtureSpot(world, n, body, itemOf), body, BEHAVIOURS.furniture.headFromFacing);
          e.fig.root.position.set(on.tr.x, on.tr.y, on.tr.z);
          const other = n.action?.with != null ? entries.get(n.action.with) : null;
          const lookAt = other ? _look.set(other.track.x, other.track.y + 1.5 * (other.fig?.spec?.scale || 1), other.track.z) : null;
          bodies.apply(e.body, itemFor(on.n, on.tr, body, { scale: e.fig.spec?.scale || 1, seed: e.seed, lookAt, moving }), body, dt, time);
          e.clip = body.clip;
        }
        e.anim = anim;
        // markers over the head
        const head = e.fig ? e.fig.headWorld(_v) : _v.set(e.track.x, e.track.y + 1.6, e.track.z);
        const showBubble = PEOPLE.bubbles === 'all' || (PEOPLE.bubbles === 'selected' && n.id === selected);
        setBubble(e.bubble, showBubble ? iconFor(n) : null);
        if (e.bubble.visible) e.bubble.position.set(head.x, head.y + MARKERS.bubble.above + Math.sin(time * 2) * MARKERS.bubble.bob, head.z);
        const showTag = n.id === hovered;
        e.tag.visible = showTag;
        if (showTag) { setTag(e.tag, `${n.first || ''} ${n.last || ''}`.trim() || n.id, n.mood); e.tag.position.set(head.x, head.y + (e.bubble.visible ? MARKERS.bubble.above + MARKERS.bubble.size + MARKERS.tag.gap : MARKERS.tag.above), head.z); }
        if (n.id === selected) { ring.visible = true; ring.position.set(e.track.x, e.track.y + MARKERS.ring.lift, e.track.z); const c = colorOf(world, n.household); if (ring.userData.color !== c) { ring.material.color.set(c); ring.userData.color = c; } pulseRing(ring, time); }
      }
      if (selected && !seen.has(selected)) ring.visible = false;
      for (const e of [...entries.values()]) if (!seen.has(e.id)) drop(e);
    },
    /** The neighbor under a ray (THREE.Raycaster), or null. */
    pickNeighbor(raycaster) {
      const hits = raycaster.intersectObjects([...entries.values()].map((e) => e.proxy), false);
      return hits.length ? hits[0].object.userData.neighbor : null;
    },
    figureOf(id) { return entries.get(id)?.fig?.root || null; },
    /** The selected Neighbor (ring and bubble), or null. */
    select(id) { selected = id ?? null; if (!selected) ring.visible = false; },
    hover(id) { hovered = id ?? null; },
    get selected() { return selected; },
    /** Debug and tests: { id: { anim, built, key } }. */
    state() { return Object.fromEntries([...entries].map(([id, e]) => [id, { anim: e.anim, clip: e.clip, layers: e.body ? Object.fromEntries(bodies.weights(e.body)) : {}, built: !!e.fig, pending: !!e.pending }])); },
    dispose() {
      alive = false;
      for (const e of [...entries.values()]) drop(e);
      ring.material.dispose(); proxyGeo.dispose(); proxyMat.dispose(); standGeo.dispose(); standMat.dispose(); group.removeFromParent();
    },
  };
  return api;
}
