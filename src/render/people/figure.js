// One Neighbor's figure: a packed MakeHuman person (public/assets/people) shaped on the CPU by a look's spec
// (vendor/world_builder/character/build.js), dressed from the wardrobe, and moved by capture clips (walk, run, idle,
// talk) and the authored motions in motions.js, baked on this figure's own shaped skeleton so a child's hands reach a
// child's mouth and a sitter's hips land on the seat.
import * as THREE from 'three';
import { clonePerson, loadPerson, loadLibrary, makeShaper, shapedClips, prepPerson, setWardrobe } from '../../../vendor/world_builder/character/build.js';
import { createPoser, bakeClips, keyedClip } from '../../../vendor/3d_engine/motion_author.js';
import { PERSONS, OUTFITS, HAIR, SHOES } from './spec.js';
import { setClothDetail } from './cloth.js';
import { MOTIONS, MOTION_CONFIG, clipFor, resolveChannels } from './motions.js';

export const FIGURE = { bakeFps: 20, fade: MOTION_CONFIG.fade, walkRef: 1.2, runRef: 3.3 };

/** The wardrobe table build.js wears from: every garment, hair and shoe a look can name, by '<person>_<slot>'. */
export function wardrobeTable() {
  const slots = { suit: [], shirt: [], shoes: [], hair: [] }, add = (slot, person) => { if (person && !slots[slot].some((x) => x.person === person)) slots[slot].push({ id: `${person}_${slot}`, person, mesh: slot, label: person }); };
  for (const o of Object.values(OUTFITS)) { add('suit', o.suit); add('shirt', o.shirt); }
  for (const h of Object.values(HAIR)) add('hair', h.from);
  for (const s of Object.values(SHOES)) add('shoes', s.from);
  return { slots };
}
let wardrobeSet = false;
/** Where the people assets live ('assets/' in the game, so 'assets/people/<id>/...'). */
export function prepareAssets() { if (!wardrobeSet) { setWardrobe(wardrobeTable()); wardrobeSet = true; } }

/** Preload what a spec needs (the morph library, its base and donors). */
export function preload(base, spec) {
  prepareAssets();
  const ids = new Set([spec.base]);
  for (const v of Object.values(spec.choices || {})) { const m = /^([a-z]+)_(suit|shirt|shoes|hair)$/.exec(v); if (m && PERSONS[m[1]]) ids.add(m[1]); }
  return Promise.all([loadLibrary(base), ...[...ids].flatMap((id) => [clonePerson(base, id).then(() => 0), loadPerson(base, id)])]);
}

/**
 * Build a figure. base: the assets folder ('assets/'); spec: toSpec(look, ...). Returns a Figure:
 * { root (place and turn this), model, spec, height, setSpec(spec) (reshape in place; same base), play(anim, o),
 *   update(dt), headY(), dispose() }.
 */
export async function buildFigure(base, spec0) {
  prepareAssets();
  const [g, data, lib] = await Promise.all([clonePerson(base, spec0.base), loadPerson(base, spec0.base), loadLibrary(base)]);
  const model = g.scene; prepPerson(model);
  const root = new THREE.Group(); root.name = 'neighbor';
  const scaler = new THREE.Group(); root.add(scaler); scaler.add(model);
  let skeleton = null; model.traverse((m) => { if (!skeleton && m.isSkinnedMesh) skeleton = m.skeleton; });
  const bones = skeleton.bones, hipsBone = bones.find((b) => b.name === 'Hips'), headBone = bones.find((b) => b.name === 'Head');
  const restQ = bones.map((b) => b.quaternion.clone()), restHips = hipsBone.position.clone();
  const restHipY = restHips.y;
  const shaper = makeShaper(model, data, lib, { base });
  const mixer = new THREE.AnimationMixer(model);
  const meta = data.meta.clips || {};
  let spec = null, rep = null, poser = null, body = null, clips = new Map(), current = null, currentAnim = null, alive = true;

  async function setSpec(s) {
    spec = s;
    await shaper.wear(s); if (!alive) return fig;
    const keepAnim = currentAnim;
    // shapes are applied at rest: the mixer lets go, the bones go back, and every baked clip is stale
    mixer.stopAllAction(); for (const c of clips.values()) mixer.uncacheClip(c); clips = new Map(); current = null; currentAnim = null; poser = null;
    bones.forEach((b, i) => b.quaternion.copy(restQ[i])); hipsBone.position.copy(restHips);
    rep = shaper.apply(s);
    setClothDetail(model, s.detail); // a modern weave on borrowed garments (cloth.js)
    scaler.scale.setScalar(s.scale || 1);
    const off = new THREE.Vector3().copy(rep.hips || new THREE.Vector3()); off.y -= rep.lift || 0;
    const hipsAt = restHips.clone().add(off);
    hipsBone.position.copy(hipsAt);
    body = { restHips: hipsAt.toArray(), k: hipsAt.y / MOTION_CONFIG.refHip, scale: s.scale || 1, stride: restHipY > 0.2 ? Math.max(0.3, hipsAt.y / restHipY) : 1 };
    fig.height = measureHeight();
    if (keepAnim) play(keepAnim.anim, keepAnim.o, true);
    return fig;
  }
  function measureHeight() {
    model.updateMatrixWorld(true);
    const v = new THREE.Vector3(); headBone.getWorldPosition(v);
    return (v.y - root.position.y) / Math.max(1e-3, root.scale.y) + 0.12 * (spec.scale || 1);
  }

  function makePoser() {
    const saved = bones.map((b) => [b.quaternion.clone(), b.position.clone()]);
    bones.forEach((b, i) => b.quaternion.copy(restQ[i])); hipsBone.position.fromArray(body.restHips);
    const parent = model.parent; model.removeFromParent(); model.updateMatrixWorld(true);
    const p = createPoser(skeleton);
    parent.add(model);
    bones.forEach((b, i) => { b.quaternion.copy(saved[i][0]); b.position.copy(saved[i][1]); });
    return p;
  }
  function clipNamed(name, kind) {
    const key = `${kind}:${name}`; if (clips.has(key)) return clips.get(key);
    let clip = null;
    if (kind === 'capture') {
      const src = g.animations.filter((c) => c.name === name);
      clip = src.length ? shapedClips(src, rep, restHipY)[0] : null;
    } else {
      const def = MOTIONS.find((m) => m.name === name);
      if (def) {
        poser ??= makePoser();
        const kc = keyedClip(def), anchor = def.anchor, b = body;
        clip = bakeClips([{ name, duration: def.duration, loop: true, sample: (t) => resolveChannels(kc.sample(t), anchor, b) }], poser, { fps: FIGURE.bakeFps }).clips[name];
      }
    }
    if (clip) clips.set(key, clip);
    return clip;
  }

  /** Play an anim word (crossfading). o: { speed (m/s on the ground, for walk and run) }. */
  function play(anim, o = {}, now = false) {
    const c = clipFor(anim);
    if (currentAnim && currentAnim.anim === anim && current) { tempo(current, c.name, o); currentAnim.o = o; return; }
    let clip = clipNamed(c.name, c.kind);
    if (!clip) clip = clipNamed('idle', 'authored');
    if (!clip) return;
    const a = mixer.clipAction(clip); a.reset(); a.setLoop(THREE.LoopRepeat, Infinity); a.enabled = true; a.setEffectiveWeight(1);
    tempo(a, c.name, o); a.play();
    if (current && current !== a && !now) current.crossFadeTo(a, FIGURE.fade, false); else if (current && current !== a) current.stop();
    current = a; currentAnim = { anim, o };
  }
  function tempo(a, name, o) {
    if (name === 'walk' || name === 'run') {
      const ref = meta[name]?.speed || (name === 'walk' ? FIGURE.walkRef : FIGURE.runRef), sp = o.speed ?? ref * (spec.scale || 1);
      a.timeScale = Math.max(0.3, Math.min(2.5, sp / (ref * (spec.scale || 1))));
    } else a.timeScale = o.rate ?? 1;
  }
  const fig = {
    root, model, skeleton, get spec() { return spec; }, height: 1.7, get anim() { return currentAnim?.anim || null; },
    setSpec, play,
    update(dt) { mixer.update(dt); },
    /** The head's world position (for bubbles, name tags and the creator's face camera). */
    headWorld(out = new THREE.Vector3()) { return headBone.getWorldPosition(out); },
    /** Bake every authored clip now (a preview, or an idle frame budget). */
    warm(names = MOTIONS.map((m) => m.name)) { for (const n of names) clipNamed(n, 'authored'); },
    dispose() {
      alive = false; mixer.stopAllAction(); mixer.uncacheRoot(model); shaper.dispose(); root.removeFromParent();
      model.traverse((m) => { if (m.isSkinnedMesh) m.skeleton.dispose?.(); });
    },
  };
  await setSpec(spec0);
  return fig;
}
