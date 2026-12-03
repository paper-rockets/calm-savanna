let readLand = () => null;
let observedLand = null, worldRevision = 0;
const watched = new WeakMap();

export function bindWorld(reader) {
    readLand = reader;
    observedLand = null;
    worldRevision++;
}

// Ground may be levelled or reconfigured without replacing its object. Observe the
// existing mutation hooks once per land object, retaining their receiver and return.
export function getWorldRevision() {
    const land = readLand();
    if (land !== observedLand) { observedLand = land; worldRevision++; }
    if (!land) return worldRevision;
    let state = watched.get(land);
    if (!state) {
        state = { seed: land.seed, mode: land.mode, stampCount: land.stamps?.length, height: land.height, tune: land.use?.tune };
        watched.set(land, state);
        if (typeof land.stampsChanged === 'function') {
            const changed = land.stampsChanged;
            land.stampsChanged = function (...args) { worldRevision++; return changed.apply(this, args); };
        }
        if (typeof land.use?.setTune === 'function') {
            const setTune = land.use.setTune;
            land.use.setTune = function (...args) { worldRevision++; return setTune.apply(this, args); };
        }
    }
    if (state.seed !== land.seed || state.mode !== land.mode || state.stampCount !== land.stamps?.length || state.height !== land.height || state.tune !== land.use?.tune) {
        state.seed = land.seed; state.mode = land.mode; state.stampCount = land.stamps?.length;
        state.height = land.height; state.tune = land.use?.tune; worldRevision++;
    }
    return worldRevision;
}

export function getWorldHeight(x, z) { return readLand()?.height(x, z) ?? 0; }
// what a landing plane touches: the ground, or the water on top of it (sea level 0, lakes, rivers)
export function getWorldSurface(x, z) {
    const land = readLand();
    if (!land) return 0;
    const w = land.waterAt ? land.waterAt(x, z) : NaN;
    return Math.max(land.height(x, z), 0, Number.isFinite(w) ? w : -Infinity);
}

let ceilingRevision = -1, ceiling = 0;
export function getWorldCloudCeiling() {
    const revision = getWorldRevision();
    if (revision === ceilingRevision) return ceiling;
    ceilingRevision = revision;
    const land = readLand();
    if (!land) return (ceiling = 520);
    // Endless broad elevation: 26 base + 24 hills + 440 mountain + 2.8 fine
    // + 0.35 micro + 0.4 beach < 494 m. Water/lake carving and normalized village
    // flattening remain below the highest source elevation or stamp. Reserve headroom.
    ceiling = land.mode === 'endless' ? 520 : 650;
    if (land.mode === 'homeland' && land.t0?.heights) {
        let peak = 0;
        for (const h of land.t0.heights) if (Number.isFinite(h)) peak = Math.max(peak, h);
        for (const h of land.t0.waters || []) if (Number.isFinite(h)) peak = Math.max(peak, h);
        // Homeland map elevation is converted from its stored scale; include its fine
        // relief envelope. The multiplier matches homeland/units.js ELEV_SCALE.
        ceiling = Math.max(ceiling, peak * 0.055 + 30);
    }
    for (const stamp of land.stamps || []) ceiling = Math.max(ceiling, Number(stamp.H) || 0);
    return ceiling;
}
