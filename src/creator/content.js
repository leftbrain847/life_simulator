// The content the creator lists (traits, aspirations, names): src/content's when it exists, else the stand-ins in
// _stubs.js. Vite resolves the glob at build time, so a missing file is simply not there; node tests pass content in.
import * as STUB from './_stubs.js';

const found = import.meta.glob(['../content/traits.js', '../content/aspirations.js', '../content/names.js'], { eager: true });
const mod = (name) => found[`../content/${name}.js`] || null;

/** { traits: { id: { label, desc, conflicts? } }, maxTraits, aspirations: { id: { label, desc } }, first: { f, m, x }, last: [] } */
export function loadContent() {
  const t = mod('traits'), a = mod('aspirations'), n = mod('names');
  return {
    traits: t?.TRAITS || STUB.TRAITS, maxTraits: t?.MAX_TRAITS || STUB.MAX_TRAITS,
    aspirations: a?.ASPIRATIONS || STUB.ASPIRATIONS,
    first: n?.FIRST || STUB.FIRST, last: n?.LAST || STUB.LAST,
    stubbed: { traits: !t, aspirations: !a, names: !n },
  };
}
