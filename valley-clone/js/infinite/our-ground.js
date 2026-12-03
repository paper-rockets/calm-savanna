import * as THREE from "three";
// src/terrain/clipmap.ts
/**
* Creates static index buffer for Level 0 central square grid.
* Overlaps seamlessly with outer rings; no skirts needed.
*/
function createCenterGridGeometry(gridSize, spacing) {
	const N = gridSize;
	const totalVerts = (N + 1) * (N + 1);
	const positions = new Float32Array(totalVerts * 3);
	const normals = new Float32Array(totalVerts * 3);
	const uvs = new Float32Array(totalVerts * 2);
	const colors = new Float32Array(totalVerts * 3);
	const numSurfaceTris = N * N * 2;
	const indices = new Uint16Array(numSurfaceTris * 3);
	let ptr = 0;
	for (let iz = 0; iz < N; iz++) for (let ix = 0; ix < N; ix++) {
		const i0 = iz * (N + 1) + ix;
		const i1 = i0 + 1;
		const i2 = (iz + 1) * (N + 1) + ix;
		const i3 = i2 + 1;
		indices[ptr++] = i0;
		indices[ptr++] = i2;
		indices[ptr++] = i1;
		indices[ptr++] = i1;
		indices[ptr++] = i2;
		indices[ptr++] = i3;
	}
	const geo = new THREE.BufferGeometry();
	geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
	geo.setAttribute("normal", new THREE.BufferAttribute(normals, 3));
	geo.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
	geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
	geo.setIndex(new THREE.BufferAttribute(indices, 1));
	return geo;
}
/**
* Creates a hollow square ring BufferGeometry with an overlapping inner boundary.
* The hole is smaller than the inner level's extent by 2 outer quads (4 inner quads),
* guaranteeing a continuous 12m-384m overlap under any camera movement.
* Zero seams, zero gaps, zero popping.
*/
function createRingGeometry(gridSize) {
	const N = gridSize;
	const holeMin = Math.floor(N / 4) + 1;
	const holeMax = Math.floor(3 * N / 4) - 1;
	const isHole = (ix, iz) => {
		return ix > holeMin && ix < holeMax && iz > holeMin && iz < holeMax;
	};
	const isHoleQuad = (ix, iz) => {
		return ix >= holeMin && ix < holeMax && iz >= holeMin && iz < holeMax;
	};
	const gridMap = [];
	let vertCount = 0;
	for (let iz = 0; iz <= N; iz++) {
		gridMap[iz] = [];
		for (let ix = 0; ix <= N; ix++) if (!isHole(ix, iz)) gridMap[iz][ix] = vertCount++;
		else gridMap[iz][ix] = -1;
	}
	const indexList = [];
	for (let iz = 0; iz < N; iz++) for (let ix = 0; ix < N; ix++) {
		if (isHoleQuad(ix, iz)) continue;
		const i0 = gridMap[iz][ix];
		const i1 = gridMap[iz][ix + 1];
		const i2 = gridMap[iz + 1][ix];
		const i3 = gridMap[iz + 1][ix + 1];
		if (i0 !== -1 && i1 !== -1 && i2 !== -1 && i3 !== -1) {
			indexList.push(i0, i2, i1);
			indexList.push(i1, i2, i3);
		}
	}
	const positions = new Float32Array(vertCount * 3);
	const normals = new Float32Array(vertCount * 3);
	const uvs = new Float32Array(vertCount * 2);
	const colors = new Float32Array(vertCount * 3);
	const indices = new Uint16Array(indexList);
	const geo = new THREE.BufferGeometry();
	geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
	geo.setAttribute("normal", new THREE.BufferAttribute(normals, 3));
	geo.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
	geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
	geo.setIndex(new THREE.BufferAttribute(indices, 1));
	geo.userData = {
		gridMap,
		vertCount,
		gridSize: N
	};
	return geo;
}
/**
* Shading normals come from ONE world-space scale on every ring (NORMAL_EPS metres), so the
* shading is the same function of position at every level of detail and cannot change at ring borders.
*/
var NORMAL_EPS = 32;
var NORMAL_PAD = 10;
/**
* GPU Geometry Clipmap
* Concentric multi-resolution rings locked to camera position.
* Fixed triangle count (< 50k), fixed draw calls (<= 7), locks 120 FPS.
*/
var GeometryClipmap = class {
	group;
	world;
	levels = [];
	numLevels;
	polygonOffsetFactor;
	gridSize;
	baseSpacing;
	material;
	extra;
	receiveShadow;
	extraCache = /* @__PURE__ */ new Map();
	extraTmp = /* @__PURE__ */ new Float32Array(32);
	tempVec = new THREE.Vector3();
	tempColor = new THREE.Color();
	constructor(config) {
		this.world = config.world;
		this.group = new THREE.Group();
		this.group.name = "GeometryClipmap";
		this.numLevels = config.levels ?? 7;
		this.polygonOffsetFactor = config.polygonOffsetFactor ?? -.5;
		this.gridSize = config.gridSize ?? 64;
		this.baseSpacing = config.baseSpacing ?? 4;
		this.extra = config.extra ?? null;
		this.receiveShadow = !!config.receiveShadow;
		this.material = config.material ?? new THREE.MeshStandardMaterial({
			vertexColors: true,
			roughness: .88,
			metalness: .05
		});
		this.initLevels();
	}
	ringTex = [];
	ringData = [];
	ringInfo = [];
	ringGrid = [];
	initLevels() {
		const N = this.gridSize;
		const T = N + 3;
		for (let l = 0; l < this.numLevels; l++) {
			const data = new Uint16Array(T * T * 4);
			const tex = new THREE.DataTexture(data, T, T, THREE.RGBAFormat, THREE.HalfFloatType);
			tex.magFilter = THREE.LinearFilter;
			tex.minFilter = THREE.LinearFilter;
			tex.generateMipmaps = false;
			tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
			tex.needsUpdate = true;
			this.ringTex.push(tex);
			this.ringData.push(data);
			this.ringInfo.push({ value: new THREE.Vector3(0, 0, this.baseSpacing * Math.pow(2, l)) });
			this.ringGrid.push({ value: new THREE.Vector3(0, 0, N) });
		}
		const sharedRingGeo = createRingGeometry(N);
		for (let l = 0; l < this.numLevels; l++) {
			const spacing = this.baseSpacing * Math.pow(2, l);
			const extent = N * spacing;
			let geo;
			if (l === 0) geo = createCenterGridGeometry(N, spacing);
			else {
				geo = sharedRingGeo.clone();
				geo.userData = sharedRingGeo.userData;
			}
			if (this.extra) {
				const count = geo.attributes.position.count;
				for (const [name, size] of this.extra.attrs) if (name !== "color") geo.setAttribute(name, new THREE.BufferAttribute(new Float32Array(count * size), size));
			}
			const levelMat = this.cloneMaterial(this.material);
			if ("uniforms" in this.material && "uniforms" in levelMat) levelMat.uniforms = this.levelUniforms(this.material.uniforms, l);
			levelMat.polygonOffset = true;
			levelMat.polygonOffsetFactor = this.polygonOffsetFactor * (this.numLevels - l);
			levelMat.polygonOffsetUnits = -1 * (this.numLevels - l);
			const mesh = new THREE.Mesh(geo, levelMat);
			mesh.frustumCulled = false;
			mesh.castShadow = false;
			mesh.receiveShadow = this.receiveShadow;
			mesh.renderOrder = l;
			this.group.add(mesh);
			this.levels.push({
				level: l,
				spacing,
				extent,
				mesh,
				geometry: geo,
				lastSnapX: Infinity,
				lastSnapZ: Infinity
			});
		}
	}
	/**
	* Fast per-frame camera update.
	* Snaps rings to integer grid multiples and only updates dirty rings.
	*/
	update(camera) {
		camera.getWorldPosition(this.tempVec);
		const camX = this.tempVec.x;
		const camZ = this.tempVec.z;
		const snaps = [];
		let anyDirty = false;
		for (let l = 0; l < this.numLevels; l++) {
			const lvl = this.levels[l];
			const s = lvl.spacing;
			const halfExtent = this.gridSize * s / 2;
			const snapX = Math.floor(camX / s) * s - halfExtent;
			const snapZ = Math.floor(camZ / s) * s - halfExtent;
			snaps.push({
				x: snapX,
				z: snapZ
			});
			if (snapX !== lvl.lastSnapX || snapZ !== lvl.lastSnapZ) anyDirty = true;
		}
		if (!anyDirty) return;
		for (let l = this.numLevels - 1; l >= 0; l--) {
			const lvl = this.levels[l];
			const snap = snaps[l];
			const parentSnap = l < this.numLevels - 1 ? snaps[l + 1] : null;
			if (snap.x !== lvl.lastSnapX || snap.z !== lvl.lastSnapZ || parentSnap && (parentSnap.x !== this.levels[l + 1].lastSnapX || parentSnap.z !== this.levels[l + 1].lastSnapZ)) {
				this.updateLevelGeometry(lvl, snap.x, snap.z, parentSnap ? parentSnap.x : 0, parentSnap ? parentSnap.z : 0);
				lvl.lastSnapX = snap.x;
				lvl.lastSnapZ = snap.z;
			}
		}
	}
	cloneMaterial(m) {
		const ud = m.userData;
		m.userData = {};
		const c = m.clone();
		m.userData = ud;
		c.userData = ud;
		c.onBeforeCompile = m.onBeforeCompile;
		c.customProgramCacheKey = m.customProgramCacheKey;
		return c;
	}
	levelUniforms(shared, l) {
		const hasParent = l < this.numLevels - 1;
		const p = hasParent ? l + 1 : l;
		return Object.assign({}, shared, {
			uRingTex: { value: this.ringTex[l] },
			uRingInfo: this.ringInfo[l],
			uRingGrid: this.ringGrid[l],
			uRingSize: { value: this.gridSize + 3 },
			uParentTex: { value: this.ringTex[p] },
			uParentInfo: this.ringInfo[p],
			uHasParent: { value: hasParent ? 1 : 0 },
			uUseRing: { value: 1 }
		});
	}
	heightCaches = /* @__PURE__ */ new Map();
	getHeightCache(lvl) {
		let c = this.heightCaches.get(lvl.level);
		if (!c) {
			const W = this.gridSize + 1 + 20;
			c = {
				originX: 0,
				originZ: 0,
				data: new Float32Array(W * W).fill(NaN),
				nx: new Float32Array(W * W).fill(NaN),
				nz: new Float32Array(W * W).fill(NaN),
				tmp: new Float32Array(W * W),
				valid: false
			};
			this.heightCaches.set(lvl.level, c);
		}
		return c;
	}
	updateLevelGeometry(lvl, originX, originZ, parentOriginX, parentOriginZ) {
		const geo = lvl.geometry;
		const N = this.gridSize;
		const s = lvl.spacing;
		const world = this.world;
		lvl.level, this.numLevels - 1;
		const parentSpacing = s * 2;
		const W = N + 1 + 20;
		const pos = geo.attributes.position.array;
		const norm = geo.attributes.normal.array;
		const cols = geo.attributes.color.array;
		const cache = this.getHeightCache(lvl);
		const shiftX = Math.round((originX - cache.originX) / s);
		const shiftZ = Math.round((originZ - cache.originZ) / s);
		if (cache.valid && Math.abs(shiftX) < W && Math.abs(shiftZ) < W) {
			if (shiftX !== 0 || shiftZ !== 0) for (const arr of [
				cache.data,
				cache.nx,
				cache.nz
			]) {
				const tmp = cache.tmp;
				tmp.fill(NaN);
				for (let r = 0; r < W; r++) {
					const sr = r + shiftZ;
					if (sr < 0 || sr >= W) continue;
					for (let c = 0; c < W; c++) {
						const sc = c + shiftX;
						if (sc >= 0 && sc < W) tmp[r * W + c] = arr[sr * W + sc];
					}
				}
				arr.set(tmp);
			}
		} else {
			cache.data.fill(NaN);
			cache.nx.fill(NaN);
			cache.nz.fill(NaN);
		}
		cache.originX = originX;
		cache.originZ = originZ;
		cache.valid = true;
		const fineData = cache.data;
		const fineH = (ix, iz) => {
			const k = (iz + NORMAL_PAD) * W + (ix + NORMAL_PAD);
			let h = fineData[k];
			if (h !== h) {
				h = world.getHeightAt(originX + ix * s, originZ + iz * s);
				fineData[k] = h;
			}
			return h;
		};
		const parentLvl = lvl.level < this.numLevels - 1 ? this.levels[lvl.level + 1] : null;
		const pc = parentLvl ? this.getHeightCache(parentLvl) : null;
		const parentH = (jx, jz) => {
			const k = (jz + NORMAL_PAD) * W + (jx + NORMAL_PAD);
			let h = pc.data[k];
			if (h !== h) {
				h = world.getHeightAt(parentOriginX + jx * parentSpacing, parentOriginZ + jz * parentSpacing);
				pc.data[k] = h;
			}
			return h;
		};
		const makeNormal = (sp, hfn, ox, oz, nc) => {
			const k = Math.round(NORMAL_EPS / sp);
			const exact = k >= 1 && k * sp === NORMAL_EPS;
			return (ix, iz, out) => {
				let nx, nz;
				if (exact) {
					const hl = hfn(ix - k, iz), hr = hfn(ix + k, iz), hd = hfn(ix, iz - k), hu = hfn(ix, iz + k);
					nx = -(hr - hl) / 64;
					nz = -(hu - hd) / 64;
				} else {
					const ci = (iz + NORMAL_PAD) * W + (ix + NORMAL_PAD);
					nx = nc.nx[ci];
					if (nx !== nx) {
						const wx = ox + ix * sp, wz = oz + iz * sp;
						nx = -(world.getHeightAt(wx + NORMAL_EPS, wz) - world.getHeightAt(wx - NORMAL_EPS, wz)) / 64;
						nz = -(world.getHeightAt(wx, wz + NORMAL_EPS) - world.getHeightAt(wx, wz - NORMAL_EPS)) / 64;
						nc.nx[ci] = nx;
						nc.nz[ci] = nz;
					} else nz = nc.nz[ci];
				}
				const l = Math.hypot(nx, 1, nz);
				if (Array.isArray(out)) {
					out[0] = nx / l;
					out[1] = 1 / l;
					out[2] = nz / l;
				} else out.set(nx / l, 1 / l, nz / l);
			};
		};
		const fineNormal = makeNormal(s, fineH, originX, originZ, cache);
		const parentNormal = makeNormal(parentSpacing, parentH, parentOriginX, parentOriginZ, pc ?? cache);
		const ex = this.extra;
		const exCache = this.extraCache;
		if (ex && exCache.size > 4e5) exCache.clear();
		const tempNorm = new THREE.Vector3();
		const nA = [
			0,
			0,
			0
		], nB = [
			0,
			0,
			0
		], nC = [
			0,
			0,
			0
		];
		const morphMargin = 8;
		// Savanna 2 (extra.blendParent, 2026-11-21, owner: straight seams and blocks of a slightly different colour):
		// the paint is blended into the coarser ring's paint across the same border band as the heights, so two rings
		// no longer meet on a straight square edge with different colours. Other lands: unchanged.
		const blendPaint = !!(ex && parentLvl && ex.blendParent?.());
		const pGeo = blendPaint ? parentLvl.geometry : null, pMap = pGeo ? pGeo.userData.gridMap : null;
		const pA = new Float32Array(32), pB = new Float32Array(32), pC = new Float32Array(32), pMix = new Float32Array(32), pN = [0, 0, 0];
		let pw = 0, pax = 0, paz = 0, pbx = 0, pbz = 0, pcx = 0, pcz = 0, pw0 = 0, pw1 = 0, pw2 = 0;
		// the coarser ring's paint at its grid point (jx, jz): what it shows there, or a fresh sample where it has no point
		const parentPaint = (jx, jz, out) => {
			const v = pMap && jx >= 0 && jz >= 0 && jx <= N && jz <= N ? pMap[jz][jx] : -1;
			if (v >= 0) {
				let o = 0;
				for (const [name, size] of ex.attrs) {
					const arr = name === "color" ? pGeo.attributes.color.array : pGeo.attributes[name].array;
					for (let q = 0; q < size; q++) out[o + q] = arr[v * size + q];
					o += size;
				}
				return;
			}
			const px = parentOriginX + jx * parentSpacing, pz = parentOriginZ + jz * parentSpacing;
			const key = (Math.round(px / 2) + 1048576) * 2097152 + (Math.round(pz / 2) + 1048576);
			let rec = exCache.get(key);
			if (!rec) {
				parentNormal(jx, jz, pN);
				const ny = Math.max(1e-4, pN[1]);
				ex.fill(px, pz, parentH(jx, jz), this.extraTmp, Math.sqrt(Math.max(0, 1 / (ny * ny) - 1)));
				rec = this.extraTmp.slice(0, ex.stride);
				exCache.set(key, rec);
			}
			for (let q = 0; q < ex.stride; q++) out[q] = rec[q];
		};
		const computeVertex = (ix, iz, p3) => {
			const wx = originX + ix * s;
			const wz = originZ + iz * s;
			const h = fineH(ix, iz);
			fineNormal(ix, iz, tempNorm);
			pw = 0;
			let finalH = h;
			let finalNormX = tempNorm.x;
			let finalNormY = tempNorm.y;
			let finalNormZ = tempNorm.z;
			if (parentLvl) {
				const dEdge = Math.min(ix, N - ix, iz, N - iz);
				if (dEdge < morphMargin) {
					const S = parentSpacing;
					const jx0 = Math.floor((wx - parentOriginX) / S);
					const jz0 = Math.floor((wz - parentOriginZ) / S);
					const fx = (wx - (parentOriginX + jx0 * S)) / S;
					const fz = (wz - (parentOriginZ + jz0 * S)) / S;
					const h00 = parentH(jx0, jz0);
					const h10 = parentH(jx0 + 1, jz0);
					const h01 = parentH(jx0, jz0 + 1);
					const h11 = parentH(jx0 + 1, jz0 + 1);
					let coarseH;
					if (fx + fz <= 1) coarseH = h00 + fx * (h10 - h00) + fz * (h01 - h00);
					else coarseH = h11 + (1 - fx) * (h01 - h11) + (1 - fz) * (h10 - h11);
					const vn = parentNormal;
					let w0, w1, w2;
					let ax = jx0, az = jz0, bx = jx0 + 1, bz = jz0, ex = jx0, ez = jz0 + 1;
					if (fx + fz <= 1) {
						w1 = fx;
						w2 = fz;
						w0 = 1 - fx - fz;
					} else {
						ax = jx0 + 1;
						az = jz0 + 1;
						bx = jx0;
						bz = jz0 + 1;
						ex = jx0 + 1;
						ez = jz0;
						w1 = 1 - fx;
						w2 = 1 - fz;
						w0 = 1 - w1 - w2;
					}
					vn(ax, az, nA);
					vn(bx, bz, nB);
					vn(ex, ez, nC);
					const cnx = w0 * nA[0] + w1 * nB[0] + w2 * nC[0];
					const cny = w0 * nA[1] + w1 * nB[1] + w2 * nC[1];
					const cnz = w0 * nA[2] + w1 * nB[2] + w2 * nC[2];
					const clen = Math.hypot(cnx, cny, cnz) || 1;
					const t = Math.min(1, (morphMargin - dEdge) / 4);
					const w = t * t * (3 - 2 * t);
					if (blendPaint) { pw = w; pax = ax; paz = az; pbx = bx; pbz = bz; pcx = ex; pcz = ez; pw0 = w0; pw1 = w1; pw2 = w2; }
					finalH = (1 - w) * h + w * coarseH;
					finalNormX = (1 - w) * tempNorm.x + w * (cnx / clen);
					finalNormY = (1 - w) * tempNorm.y + w * (cny / clen);
					finalNormZ = (1 - w) * tempNorm.z + w * (cnz / clen);
					const nlen = Math.hypot(finalNormX, finalNormY, finalNormZ) || 1;
					finalNormX /= nlen;
					finalNormY /= nlen;
					finalNormZ /= nlen;
				}
			}
			pos[p3] = wx;
			pos[p3 + 1] = finalH;
			pos[p3 + 2] = wz;
			norm[p3] = finalNormX;
			norm[p3 + 1] = finalNormY;
			norm[p3 + 2] = finalNormZ;
			cols[p3] = .38;
			cols[p3 + 1] = .67;
			cols[p3 + 2] = .21;
			if (ex) {
				const key = (Math.round(wx / 2) + 1048576) * 2097152 + (Math.round(wz / 2) + 1048576);
				let rec = exCache.get(key);
				if (!rec) {
					const ny = Math.max(1e-4, tempNorm.y);
					ex.fill(wx, wz, h, this.extraTmp, Math.sqrt(Math.max(0, 1 / (ny * ny) - 1)));
					rec = this.extraTmp.slice(0, ex.stride);
					exCache.set(key, rec);
				}
				if (pw > 0) {
					parentPaint(pax, paz, pA); parentPaint(pbx, pbz, pB); parentPaint(pcx, pcz, pC);
					for (let q = 0; q < ex.stride; q++) pMix[q] = (1 - pw) * rec[q] + pw * (pw0 * pA[q] + pw1 * pB[q] + pw2 * pC[q]);
					rec = pMix;
				}
				const v = p3 / 3;
				let o = 0;
				for (const [name, size] of ex.attrs) {
					const arr = name === "color" ? cols : geo.attributes[name].array;
					for (let q = 0; q < size; q++) arr[v * size + q] = rec[o + q];
					o += size;
				}
			}
		};
		if (lvl.level === 0) {
			let vIdx = 0;
			for (let iz = 0; iz <= N; iz++) for (let ix = 0; ix <= N; ix++) {
				computeVertex(ix, iz, vIdx * 3);
				vIdx++;
			}
		} else {
			const { gridMap } = geo.userData;
			for (let iz = 0; iz <= N; iz++) for (let ix = 0; ix <= N; ix++) {
				const vIdx = gridMap[iz][ix];
				if (vIdx === -1) continue;
				computeVertex(ix, iz, vIdx * 3);
			}
		}
		if (ex) this.smoothPaint(lvl);
		geo.attributes.position.needsUpdate = true;
		geo.attributes.normal.needsUpdate = true;
		geo.attributes.color.needsUpdate = true;
		if (ex) {
			for (const [name] of ex.attrs) if (name !== "color") geo.attributes[name].needsUpdate = true;
		}
		const T = N + 3;
		const data = this.ringData[lvl.level];
		const toHalf = THREE.DataUtils.toHalfFloat;
		for (let tz = 0; tz < T; tz++) for (let tx = 0; tx < T; tx++) {
			const ix = tx - 1, iz = tz - 1;
			fineNormal(ix, iz, tempNorm);
			const o = (tz * T + tx) * 4;
			data[o] = toHalf(tempNorm.x);
			data[o + 1] = toHalf(tempNorm.z);
			data[o + 2] = toHalf(fineH(ix, iz));
			data[o + 3] = 0;
		}
		this.ringTex[lvl.level].needsUpdate = true;
		this.ringInfo[lvl.level].value.set(originX - s, originZ - s, s);
		this.ringGrid[lvl.level].value.set(originX, originZ, N);
	}
	/**
	* Forces complete regeneration of all levels on next update
	* (e.g. after seed, preset, or terrain parameter changes).
	*/
	/** Extra ground data changed (valley-clone: new sandbox ground pieces arrived): rebuild every ring's extra data
	*  and colours, keeping the cached heights. */
	repaint() {
		this.extraCache.clear();
		const ex = this.extra;
		if (!ex) return;
		const tmp = this.extraTmp;
		for (const lvl of this.levels) {
			const geo = lvl.geometry, pos = geo.attributes.position.array, cols = geo.attributes.color.array;
			const arrs = ex.attrs.map(([name, size]) => [name === "color" ? cols : geo.attributes[name].array, size]);
			const count = geo.attributes.position.count;
			const nor = geo.attributes.normal.array;
			for (let v = 0; v < count; v++) {
				const ny = Math.max(1e-4, nor[v * 3 + 1]);
				ex.fill(pos[v * 3], pos[v * 3 + 2], pos[v * 3 + 1], tmp, Math.sqrt(Math.max(0, 1 / (ny * ny) - 1)));
				let o = 0;
				for (const [arr, size] of arrs) {
					for (let q = 0; q < size; q++) arr[v * size + q] = tmp[o + q];
					o += size;
				}
			}
			this.smoothPaint(lvl);
			geo.attributes.color.needsUpdate = true;
			for (const [name] of ex.attrs) if (name !== "color") geo.attributes[name].needsUpdate = true;
		}
	}
	paintNeighbours = /* @__PURE__ */ new Map();
	paintTmp = null;
	smoothPaint(lvl) {
		if (!this.extra) return;
		const selfW = lvl.level < 2 ? 6 : 2;
		const geo = lvl.geometry, N = this.gridSize, count = geo.attributes.position.count;
		let nb = this.paintNeighbours.get(lvl.level);
		if (!nb) {
			nb = new Int32Array(count * 4).fill(-1);
			const gridMap = geo.userData.gridMap;
			const at = (ix, iz) => ix < 0 || iz < 0 || ix > N || iz > N ? -1 : gridMap ? gridMap[iz][ix] : iz * (N + 1) + ix;
			for (let iz = 0; iz <= N; iz++) for (let ix = 0; ix <= N; ix++) {
				const v = at(ix, iz);
				if (v < 0) continue;
				nb[v * 4] = at(ix - 1, iz);
				nb[v * 4 + 1] = at(ix + 1, iz);
				nb[v * 4 + 2] = at(ix, iz - 1);
				nb[v * 4 + 3] = at(ix, iz + 1);
			}
			this.paintNeighbours.set(lvl.level, nb);
		}
		for (const [name, size] of this.extra.attrs) {
			const arr = geo.attributes[name].array;
			if (!this.paintTmp || this.paintTmp.length < arr.length) this.paintTmp = new Float32Array(arr.length);
			const src = this.paintTmp;
			src.set(arr);
			for (let v = 0; v < count; v++) for (let q = 0; q < size; q++) {
				let sum = selfW * src[v * size + q], w = selfW;
				for (let k = 0; k < 4; k++) {
					const u = nb[v * 4 + k];
					if (u >= 0) {
						sum += src[u * size + q];
						w++;
					}
				}
				arr[v * size + q] = sum / w;
			}
		}
	}
	refresh() {
		this.extraCache.clear();
		for (const c of this.heightCaches.values()) c.valid = false;
		for (const lvl of this.levels) {
			lvl.lastSnapX = Infinity;
			lvl.lastSnapZ = Infinity;
		}
	}
	setMaterial(material) {
		this.material = material;
		for (const lvl of this.levels) {
			const levelMat = this.cloneMaterial(material);
			if ("uniforms" in material && "uniforms" in levelMat) levelMat.uniforms = this.levelUniforms(material.uniforms, lvl.level);
			levelMat.polygonOffset = true;
			levelMat.polygonOffsetFactor = this.polygonOffsetFactor * (this.numLevels - lvl.level);
			levelMat.polygonOffsetUnits = -1 * (this.numLevels - lvl.level);
			lvl.mesh.material = levelMat;
		}
	}
	getTotalTriangles() {
		let tris = 0;
		for (const lvl of this.levels) if (lvl.geometry.index) tris += lvl.geometry.index.count / 3;
		return tris;
	}
	dispose() {
		for (const lvl of this.levels) {
			lvl.geometry.dispose();
			this.group.remove(lvl.mesh);
		}
		this.levels.length = 0;
	}
};
// src/rendering/valley-strokes.ts
function mulberry(seed) {
	let a = seed >>> 0;
	return () => {
		a = a + 1831565813 >>> 0;
		let t = a;
		t = Math.imul(t ^ t >>> 15, t | 1);
		t ^= t + Math.imul(t ^ t >>> 7, t | 61);
		return ((t ^ t >>> 14) >>> 0) / 4294967296;
	};
}
function createStrokes(size = 512) {
	const canvas = document.createElement("canvas");
	canvas.width = canvas.height = size;
	const g = canvas.getContext("2d");
	const random = mulberry(8128);
	g.fillStyle = "rgb(128,0,0)";
	g.fillRect(0, 0, size, size);
	const mark = (x, y, length, width, angle, tone, opacity) => {
		const edge = [
			[-.52, -.09],
			[-.43, -.35],
			[-.17, -.48],
			[.12, -.4],
			[.34, -.31],
			[.48, -.21],
			[.33, -.08],
			[.53, -.04],
			[.42, .12],
			[.29, .18],
			[.45, .25],
			[.15, .34],
			[-.12, .46],
			[-.43, .33]
		].map(([u, v]) => [length * (u + (random() - .5) * .1), width * (v + (random() - .5) * .17)]);
		const tips = [
			-.32,
			.05,
			.28
		].map((v) => [
			length * (.34 + random() * .25),
			width * v,
			length * (.06 + random() * .19)
		]);
		g.fillStyle = `rgba(${tone},0,0,${opacity})`;
		for (const ox of [
			-size,
			0,
			size
		]) for (const oy of [
			-size,
			0,
			size
		]) {
			const px = x + ox, py = y + oy;
			if (px < -length || px > size + length || py < -length || py > size + length) continue;
			g.save();
			g.translate(px, py);
			g.rotate(angle);
			g.beginPath();
			g.moveTo(edge[0][0], edge[0][1]);
			for (const point of edge.slice(1)) g.lineTo(point[0], point[1]);
			g.closePath();
			g.fill();
			for (const [tx, ty, tipLength] of tips) {
				g.beginPath();
				g.ellipse(tx, ty, tipLength * .5, Math.max(.35, width * .045), -.08, 0, Math.PI * 2);
				g.fill();
			}
			g.restore();
		}
	};
	for (const [count, minLength, maxLength, opacity] of [
		[
			68,
			52,
			128,
			.42
		],
		[
			162,
			22,
			72,
			.69
		],
		[
			360,
			6,
			23,
			.68
		]
	]) for (let i = 0; i < count; i++) {
		const length = minLength + random() * (maxLength - minLength);
		const width = length * (.15 + random() * .25);
		const tone = random() < .53 ? 35 + random() * 56 : 168 + random() * 76;
		mark(random() * size, random() * size, length, width, (random() - .5) * .68, Math.round(tone), opacity);
	}
	const texture = new THREE.CanvasTexture(canvas);
	texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
	texture.generateMipmaps = true;
	texture.minFilter = THREE.LinearMipmapLinearFilter;
	texture.magFilter = THREE.LinearFilter;
	texture.anisotropy = 8;
	return texture;
}
// src/vegetation/valley-grass.ts
var PHONE = matchMedia("(pointer:coarse)").matches || /Android|iPhone|iPad/.test(navigator.userAgent);
var GRASS = {
	unit: 2,
	detail: PHONE ? "low" : "high",
	reach: PHONE ? 14 : 20,
	density: 67.6,
	minWidth: .06,
	maxWidth: .06,
	minLength: .15,
	maxLength: .25,
	tiltMax: .16,
	segments: 3,
	colorBottom: "#4f7c13",
	colorTop: "#79a01c",
	gradStart: .15,
	gradEnd: 1,
	gradPower: 1.6,
	brightness: .8,
	patchStrength: .73,
	patchScale: .9,
	patchBias: 1.6,
	dirtColor: "#ac956c",
	dirtCoverage: .2,
	dirtScale: .4,
	dirtSoftness: .06,
	dirtWarp: .2,
	dirtCut: 1,
	dirtBlend: .8,
	gndVarColor: "#c4a77d",
	gndVarStrength: .9,
	gndVarScale: 1.24,
	grainStrength: .95,
	grainScale: 6.7,
	tintFloor: 1,
	transColor: "#c1e54d",
	transStrength: 2.5,
	transPower: 6.4,
	transTip: 1,
	windStrength: .1,
	windSpeed: 1.3,
	windFreq: .47,
	windDir: 243,
	windTurb: .04,
	windLean: .05
};
var col = () => new THREE.Color();
/** One set of uniforms shared by the blades and the ground paint (terrain-shader.ts). */
var GRASS_U = {
	uGrassTime: { value: 0 },
	uGrassCam: { value: new THREE.Vector3() },
	uGrassReach: { value: 40 },
	uGrassOn: { value: 0 },
	uWindDir: { value: new THREE.Vector2(1, 0) },
	uWindStrength: { value: 0 },
	uWindSpeed: { value: 0 },
	uWindFreq: { value: 0 },
	uWindTurb: { value: 0 },
	uWindLean: { value: 0 },
	uGrassBottom: { value: col() },
	uGrassTop: { value: col() },
	uGradStart: { value: 0 },
	uGradEnd: { value: 1 },
	uGradPower: { value: 1 },
	uBrightness: { value: 1 },
	uPatchLush: { value: col() },
	uPatchDry: { value: col() },
	uPatchStrength: { value: 0 },
	uPatchScale: { value: 1 },
	uPatchBias: { value: 1 },
	uDirtColor: { value: col() },
	uDirtCoverage: { value: 0 },
	uDirtScale: { value: 1 },
	uDirtSoftness: { value: .06 },
	uDirtWarp: { value: 0 },
	uDirtCut: { value: 1 },
	uDirtBlend: { value: .8 },
	uGndVarColor: { value: col() },
	uGndVarStrength: { value: 0 },
	uGndVarScale: { value: 1 },
	uGndGrainStrength: { value: 0 },
	uGndGrainScale: { value: 1 },
	uTintFloor: { value: 0 },
	uGSunDir: { value: new THREE.Vector3(0, 1, 0) },
	uGSunColor: { value: new THREE.Color(1, 1, 1) },
	uTransColor: { value: col() },
	uTransStrength: { value: 0 },
	uTransPower: { value: 6 },
	uTransTip: { value: 1 }
};
function applyGrassUniforms() {
	const g = GRASS, u = GRASS_U, k = g.unit;
	const rad = g.windDir * Math.PI / 180;
	u.uWindDir.value.set(Math.cos(rad), Math.sin(rad));
	u.uWindStrength.value = g.windStrength * k;
	u.uWindSpeed.value = g.windSpeed;
	u.uWindFreq.value = g.windFreq / k;
	u.uWindTurb.value = g.windTurb;
	u.uWindLean.value = g.windLean * k;
	u.uGrassBottom.value.set(g.colorBottom);
	u.uGrassTop.value.set(g.colorTop);
	u.uGradStart.value = g.gradStart;
	u.uGradEnd.value = g.gradEnd;
	u.uGradPower.value = g.gradPower;
	u.uBrightness.value = g.brightness;
	u.uPatchLush.value.set(g.colorBottom);
	u.uPatchDry.value.set(g.colorTop);
	u.uPatchStrength.value = g.patchStrength;
	u.uPatchScale.value = g.patchScale / k;
	u.uPatchBias.value = g.patchBias;
	u.uDirtColor.value.set(g.dirtColor);
	u.uDirtCoverage.value = g.dirtCoverage;
	u.uDirtScale.value = g.dirtScale / k;
	u.uDirtSoftness.value = g.dirtSoftness;
	u.uDirtWarp.value = g.dirtWarp;
	u.uDirtCut.value = g.dirtCut;
	u.uDirtBlend.value = g.dirtBlend;
	u.uGndVarColor.value.set(g.gndVarColor);
	u.uGndVarStrength.value = g.gndVarStrength;
	u.uGndVarScale.value = g.gndVarScale / k;
	u.uGndGrainStrength.value = g.grainStrength;
	u.uGndGrainScale.value = g.grainScale / k;
	u.uTintFloor.value = g.tintFloor;
	u.uTransColor.value.set(g.transColor);
	u.uTransStrength.value = g.transStrength;
	u.uTransPower.value = g.transPower;
	u.uTransTip.value = g.transTip;
	u.uGrassReach.value = g.reach * k;
}
applyGrassUniforms();
/** The app's dirt mask and noise (shaders/groundMask.ts), word for word; groundDirt = 0 grass .. 1 bare dirt. */
var GRASS_GLSL = `
uniform float uDirtScale, uDirtCoverage, uDirtSoftness, uDirtWarp;
float _gmHash(vec2 p) {
  // whole-number hash: bit-exact on every graphics chip (the sandbox's float hash steps on phone chips)
  uvec2 q = uvec2(ivec2(floor(p)));
  uint h = q.x * 0x9E3779B1u + q.y * 0x85EBCA77u;
  h ^= h >> 15; h *= 0x2C1B3C6Du; h ^= h >> 12; h *= 0x297A2D39u; h ^= h >> 15;
  return float(h >> 8) * (1.0 / 16777216.0);
}
float _gmNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(_gmHash(i),                  _gmHash(i + vec2(1.0, 0.0)), u.x),
    mix(_gmHash(i + vec2(0.0, 1.0)), _gmHash(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}
float _gmFbm(vec2 p) {
  float v = 0.0, a = 0.5, n = 0.0;
  for (int i = 0; i < 4; i++) {
    v += a * _gmNoise(p);
    n += a;
    p = p * 2.03 + vec2(3.1, 7.7);
    a *= 0.5;
  }
  return v / max(n, 0.001);
}
float groundDirt(vec2 worldXZ) {
  vec2 p = worldXZ * uDirtScale;
  if (uDirtWarp > 0.001) {
    vec2 w = vec2(_gmFbm(p + vec2(11.3, 2.7)), _gmFbm(p + vec2(5.9, 17.1)));
    p += (w - 0.5) * uDirtWarp;
  }
  float n = _gmFbm(p);
  float threshold = 1.0 - uDirtCoverage;
  return smoothstep(threshold - uDirtSoftness, threshold + uDirtSoftness, n);
}
`;
// src/rendering/terrain-shader.ts
var vertexShader = `
precision highp float;

out vec3 vWorldPosition;
out vec3 vWorldNormal;
out vec2 vUv;
out float vElevation;
#ifdef USE_COLOR
out vec3 vVertexColor;
#endif

void main() {
  vUv = uv;
  #ifdef USE_COLOR
  vVertexColor = color;
  #endif

  vec4 worldPos = modelMatrix * vec4(position, 1.0);
  vWorldPosition = worldPos.xyz;
  vWorldNormal = normalize(mat3(modelMatrix) * normal);
  vElevation = worldPos.y;

  gl_Position = projectionMatrix * viewMatrix * worldPos;
}
`;
var fragmentShader = `
precision highp float;

in vec3 vWorldPosition;
in vec3 vWorldNormal;
in vec2 vUv;
in float vElevation;
#ifdef USE_COLOR
in vec3 vVertexColor;
#endif

out vec4 fragColor;

// Lighting uniforms
uniform float uTime;
uniform vec3 uSunDirection;
uniform vec3 uSunColor;
uniform float uSunIntensity;
uniform vec3 uSkyColor;
uniform vec3 uGroundColor;
uniform float uAmbientIntensity;
uniform float uSeaLevel;

// Atmospheric fog uniforms
uniform vec3 uFogColor;
uniform float uFogDensity;
uniform float uFogNear;
uniform float uFogFar;

// Cloud shadow uniforms
uniform float uCloudSpeed;
uniform float uCloudScale;
uniform float uCloudDensity;
uniform float uCloudDarkness;

// Palette uniforms matching reference images
uniform vec3 uGrassColor;   // #62aa35 lush grass
uniform vec3 uSlopeColor;   // #a4c936 sun-warmed yellow-green slope
uniform vec3 uMeadowColor;  // #3a7d28 dark valley meadow
uniform vec3 uBeachColor;   // #d9c58b sandy coastline
uniform vec3 uRockColor;    // #827d70 soft cliff rock
uniform vec3 uSnowColor;    // #f0f4f8 mountain peak

// Camera uniform
uniform vec3 uCameraPosition;

// Smooth per-pixel shading from the ring's normal/height grid (set per ring by clipmap.ts)
uniform sampler2D uRingTex;
uniform sampler2D uParentTex;
uniform vec3 uRingInfo;    // world x, z of texel 0, spacing
uniform vec3 uParentInfo;
uniform vec3 uRingGrid;    // ring origin x, z, cells per side
uniform float uRingSize;
uniform float uHasParent;
uniform float uUseRing;

// Cubic B-spline read (4 bilinear taps): smooth everywhere, so no straight creases along triangle edges
vec4 ringSample(sampler2D tex, vec2 wp, vec3 info) {
  vec2 coord = (wp - info.xy) / info.z;
  vec2 i = floor(coord);
  vec2 f = coord - i;
  vec2 f2 = f * f, f3 = f2 * f;
  vec2 w0 = (1.0 - 3.0 * f + 3.0 * f2 - f3) / 6.0;
  vec2 w1 = (4.0 - 6.0 * f2 + 3.0 * f3) / 6.0;
  vec2 w2 = (1.0 + 3.0 * f + 3.0 * f2 - 3.0 * f3) / 6.0;
  vec2 w3 = f3 / 6.0;
  vec2 g0 = w0 + w1, g1 = w2 + w3;
  vec2 h0 = (i - 1.0 + w1 / g0 + 0.5) / uRingSize;
  vec2 h1 = (i + 1.0 + w3 / g1 + 0.5) / uRingSize;
  return g0.y * (g0.x * texture(tex, vec2(h0.x, h0.y)) + g1.x * texture(tex, vec2(h1.x, h0.y)))
       + g1.y * (g0.x * texture(tex, vec2(h0.x, h1.y)) + g1.x * texture(tex, vec2(h1.x, h1.y)));
}

// Painted meadow picture ported from valley-sandbox (js/painted-meadow.js)
uniform sampler2D uMeadow;
// valley-sandbox js/painted-meadow.js vgPaintMeadow (exact)
vec3 paintMeadow(vec3 base, vec2 wp, float camDist) {
  float green = step(base.b * 1.3, base.g) * step(base.r * .85, base.g);
  if (green < .5) return base;
  const vec3 LUM = vec3(.2126, .7152, .0722);
  const float MEAN = .335;
  float dist = max(length(uCameraPosition.xz - wp), abs(uCameraPosition.y) * .75);
  float nearK = 1.0 - smoothstep(35.0, 160.0, dist);
  mat2 R = mat2(.8, .6, -.6, .8);
  float broadTone = clamp(dot(texture(uMeadow, R * wp / 55.0 + .17, 5.0).rgb, LUM) / MEAN - 1.0, -.4, .4);
  vec3 grass = pow(vec3(.47, .65, .32), vec3(2.2));
  vec3 c = mix(base, grass, .32);
  float fineTone = 0.0; vec3 hue = vec3(1.0);
  if (nearK > 0.0) {
    vec3 fine = texture(uMeadow, wp / 1.25).rgb;
    fineTone = clamp(dot(fine, LUM) / MEAN - 1.0, -.55, .55);
    hue = clamp(fine / max(dot(fine, LUM), .01), vec3(.85), vec3(1.15));
  }
  c *= 1.0 + broadTone * .12 + fineTone * .15 * nearK;
  c *= mix(vec3(1.0), hue, .10 * nearK);
  return c;
}

// ---- valley-sandbox js/infinite/valley-ground.js (ported; world-space light instead of view-space) ----
uniform sampler2D tVgStrokes;
float hash21(vec2 p);
float vgVdNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  // same whole-number hash as the rest (the sandbox's sin() hash is not safe on phone chips)
  vec4 r = vec4(hash21(i), hash21(i + vec2(1.0, 0.0)), hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)));
  return mix(mix(r.x, r.y, f.x), mix(r.z, r.w, f.x), f.y);
}
// hill light and shade: slope turned from the sun goes darker and bluer, turned to it brighter and warmer
vec3 vgValleyDepth(vec3 c, vec3 n, vec3 l) {
  vec3 up = vec3(0.0, 1.0, 0.0);
  float level = dot(up, l);
  vec3 across = l - up * level;
  float slope = dot(n, across) / max(length(across), 0.35);
  float strength = smoothstep(0.02, 0.26, level);
  float shade = smoothstep(0.008, 0.28, -slope) * strength;
  float sun = smoothstep(0.012, 0.32, slope) * strength;
  vec3 cool = c * vec3(0.46, 0.61, 0.77) + vec3(0.008, 0.014, 0.023);
  return mix(mix(c, cool, shade), c * vec3(1.27, 1.17, 0.91), sun);
}
// crisp wavy grass/rock edge
float vgValleyEdge(float w, vec3 wp) {
  float t = 0.5 + (vgVdNoise(wp.xz / 9.0 + 3.7) * 0.6 + vgVdNoise(wp.xz / 2.3 - 1.9) * 0.4 - 0.5) * 0.5;
  float soft = max(0.03, fwidth(w));
  return smoothstep(t - soft, t + soft, w);
}
// bare rock painted in flat dabs
vec3 vgValleyRock(vec3 c, vec3 wp, vec3 nw, float w) {
  if (w < 0.01) return c;
  float wob = vgVdNoise(wp.xz / 31.0) * 9.0;
  float s1 = vgVdNoise(vec2(wp.x / 21.0 + wp.z / 34.0, (wp.y + wob) / 6.5));
  float s2 = vgVdNoise(vec2(wp.z / 19.0 - wp.x / 37.0 + 5.1, (wp.y - wob) / 8.0 + 2.7));
  float stroke = mix(s1, s2, 0.5), blot = vgVdNoise(wp.xz / 47.0 + 11.3);
  float light = smoothstep(0.54, 0.57, stroke * 0.7 + blot * 0.3), dark = 1.0 - smoothstep(0.40, 0.43, stroke * 0.75 + blot * 0.25);
  float crack = 1.0 - smoothstep(0.012, 0.03, abs(vgVdNoise(vec2(wp.x / 9.0 - wp.z / 14.0 + 4.0, (wp.y + wob) / 3.4)) - 0.5));
  vec3 base = c * vec3(1.08, 1.02, 0.9);
  vec3 paint = mix(base, base * vec3(1.17, 1.13, 1.02), light);
  paint = mix(paint, base * vec3(0.74, 0.77, 0.84), dark);
  paint = mix(paint, base * vec3(0.5, 0.54, 0.64), crack * 0.5 * smoothstep(0.3, 0.6, 1.0 - nw.y));
  return mix(c, paint, w);
}
// dry-brush paint over the meadow: big sunlit / shaded patches, long brush marks, bristle tips close up
vec3 vgPaintGround(vec3 g, vec2 xz, float dist) {
  vec2 brush = mat2(0.94, -0.34, 0.34, 0.94) * xz;
  float landscape = vgVdNoise(brush / vec2(225.0, 150.0));
  float broad = texture(tVgStrokes, brush / vec2(460.0, 320.0)).r - 0.5;
  float tone = landscape + broad * 0.22;
  float sunlit = smoothstep(0.50, 0.84, tone);
  float shadow = 1.0 - smoothstep(0.18, 0.51, tone);
  float haze = 1.0 - smoothstep(1200.0, 4200.0, dist);
  g *= mix(vec3(1.0), vec3(1.23, 1.10, 0.88), sunlit * haze);
  g *= mix(vec3(1.0), vec3(0.73, 0.86, 0.98), shadow * haze);
  float middle = 1.0 - smoothstep(240.0, 700.0, dist);
  if (middle > 0.001) {
    float dab = texture(tVgStrokes, brush / vec2(48.0, 35.0) + 0.37).r - 0.5;
    g *= 1.0 + dab * vec3(0.58, 0.40, -0.18) * middle;
  }
  float detail = 1.0 - smoothstep(40.0, 145.0, dist);
  if (detail > 0.001) {
    vec2 tip = mat2(0.97, 0.24, -0.24, 0.97) * brush;
    float bristles = texture(tVgStrokes, tip / vec2(7.0, 5.5) + 0.11).r - 0.5;
    g *= 1.0 + bristles * vec3(0.69, 0.47, -0.12) * detail;
  }
  return g;
}
// ---- the 3D grass's ground (valley-sandbox valley-ground.js vgGrassGround): under the blades the ground takes
// the blades' own colour, and bare dirt patches show where the blades are cut short ----
${GRASS_GLSL}
uniform float uGrassOn, uGrassReach, uTintFloor, uBrightness, uPatchStrength, uPatchScale, uPatchBias;
uniform float uGndVarStrength, uGndVarScale, uGndGrainStrength, uGndGrainScale;
uniform vec3 uGrassBottom, uPatchLush, uPatchDry, uGndVarColor, uDirtColor;
vec3 gdisp(vec3 x) { return pow(max(x, vec3(0.0)), vec3(1.0 / 2.2)); }   // the grass colours are linear; this shader works in screen colours
vec3 vgGrassGround(vec3 c, vec2 xz, float dist) {
  if (uGrassOn < 0.5) return c;
  float near = (1.0 - smoothstep(uGrassReach * 0.7, uGrassReach, dist)) * uTintFloor;
  if (near > 0.001) {
    float pt = pow(clamp(_gmFbm(xz * uPatchScale), 0.0, 1.0), uPatchBias);
    vec3 under = mix(gdisp(uGrassBottom), mix(gdisp(uPatchLush), gdisp(uPatchDry), pt), uPatchStrength) * uBrightness;
    c = mix(c, under, near);
  }
  float dirtNear = 1.0 - smoothstep(uGrassReach, uGrassReach * 1.8, dist);
  if (dirtNear < 0.001) return c;
  float dirt = groundDirt(xz) * dirtNear;
  if (dirt < 0.001) return c;
  vec3 g = mix(c, gdisp(uDirtColor) * uBrightness, dirt);
  vec3 vc = gdisp(uGndVarColor) * uBrightness;
  g += (vc - g) * (_gmFbm(xz * uGndVarScale) - 0.5) * uGndVarStrength * dirt;
  g += (vc - g) * (_gmFbm(xz * uGndGrainScale) - 0.5) * uGndGrainStrength * dirt;
  return max(g, vec3(0.0));
}
// meadow paint plus sparse drifts of flower dabs close up
vec3 vgValleyGrass(vec3 c, vec2 xz, float w, float dist) {
  if (w < 0.01 || dist > 4200.0) return c;
  vec3 paint = vgPaintGround(c, xz, dist);
  float flowers = 1.0 - smoothstep(24.0, 72.0, dist);
  if (flowers > 0.01) {
    float drift = smoothstep(0.52, 0.71, vgVdNoise(xz / 28.0 + 77.0) * 0.68 + vgVdNoise(xz / 6.5 + 5.0) * 0.32);
    vec2 grid = xz / 0.86;
    vec2 cell = floor(grid);
    vec4 h = fract(sin(vec4(dot(cell, vec2(12.9, 78.2)), dot(cell, vec2(39.3, 11.1)), dot(cell, vec2(93.7, 67.3)), dot(cell, vec2(27.1, 53.9)))) * 43758.5453);
    vec2 offset = (fract(grid) - (0.31 + 0.38 * h.xy)) * vec2(1.0, 1.15);
    float radius = mix(0.16, 0.245, h.x);
    float aa = clamp(max(fwidth(grid.x), fwidth(grid.y)) * 0.28, 0.015, 0.095);
    float petal = min(length(offset), length(offset + vec2(0.07, -0.04)) + 0.025);
    float dab = (1.0 - smoothstep(radius - aa, radius + aa, petal)) * step(h.z, 0.58 * drift * flowers);
    vec3 col = h.w < 0.62 ? vec3(0.98, 0.94, 0.77) : (h.w < 0.94 ? vec3(0.99, 0.79, 0.21) : vec3(0.82, 0.49, 0.72));
    paint = mix(paint, pow(col, vec3(2.2)), dab * flowers * 0.93);
  }
  return mix(c, paint, w);
}

// Fast Procedural Noise for WebGL 2
// Whole-number hash: bit-exact on every graphics chip. The old float hash blew tiny rounding
// differences up into a different value, so on phone chips the four corners of a noise cell did not
// agree with the neighbouring cell and the noise showed straight steps along its grid lines.
float hash21(vec2 p) {
  uvec2 q = uvec2(ivec2(p));
  uint h = q.x * 0x9E3779B1u + q.y * 0x85EBCA77u;
  h ^= h >> 15; h *= 0x2C1B3C6Du; h ^= h >> 12; h *= 0x297A2D39u; h ^= h >> 15;
  return float(h >> 8) * (1.0 / 16777216.0);
}

float valueNoise2D(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  // Quintic smooth interpolation curve
  vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);

  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));

  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

float fbm2D(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
  for (int i = 0; i < 4; i++) {
    v += a * valueNoise2D(p);
    p = rot * p * 2.05;
    a *= 0.5;
  }
  return v;
}

// Procedural animated cloud shadows across terrain using world-space noise
float getCloudShadow(vec2 worldXZ, float time) {
  vec2 windDir = normalize(vec2(0.85, 0.45));
  vec2 p = (worldXZ + windDir * time * uCloudSpeed) * uCloudScale;

  float n1 = valueNoise2D(p);
  float n2 = valueNoise2D(p * 2.15 + vec2(4.2, 8.7)) * 0.48;
  float cloudFbm = (n1 + n2) / 1.48;

  float cutoff = 1.0 - uCloudDensity;
  float softness = 0.14;
  float shadowMask = smoothstep(cutoff - softness, cutoff + softness, cloudFbm);

  return 1.0 - shadowMask * uCloudDarkness;
}

void main() {
  vec3 N = normalize(vWorldNormal);
  float smoothH = vWorldPosition.y;
  if (uUseRing > 0.5) {
    vec4 r = ringSample(uRingTex, vWorldPosition.xz, uRingInfo);
    vec3 nr = vec3(r.x, sqrt(max(1.0 - r.x * r.x - r.y * r.y, 0.0)), r.y);
    float hr = r.z;
    if (uHasParent > 0.5) {
      // same blend as the geometry: fully the parent ring's values over the last 4 cells, blend over 8
      vec2 lc = (vWorldPosition.xz - uRingGrid.xy) / uRingInfo.z;
      float d = min(min(lc.x, uRingGrid.z - lc.x), min(lc.y, uRingGrid.z - lc.y));
      float t = clamp((8.0 - d) / 4.0, 0.0, 1.0);
      float w = t * t * (3.0 - 2.0 * t);
      if (w > 0.0) {
        vec4 pr = ringSample(uParentTex, vWorldPosition.xz, uParentInfo);
        vec3 np = vec3(pr.x, sqrt(max(1.0 - pr.x * pr.x - pr.y * pr.y, 0.0)), pr.y);
        nr = mix(nr, np, w);
        hr = mix(hr, pr.z, w);
      }
    }
    N = normalize(nr);
    smoothH = hr;
  }
  vec3 L = normalize(uSunDirection);
  vec3 V = normalize(uCameraPosition - vWorldPosition);

  // Slope: 0 = flat horizontal ground (N.y = 1), 1 = vertical cliff (N.y = 0)
  float slope = 1.0 - clamp(N.y, 0.0, 1.0);

  // Noise break-up for organic transitions without artificial banding
  float macroNoise = fbm2D(vWorldPosition.xz * 0.008) - 0.5;
  float microNoise = valueNoise2D(vWorldPosition.xz * 0.14) - 0.5;

  // High-frequency turf streaks and blade texture up close (visible within 350m)
  float closeDistance = length(uCameraPosition - vWorldPosition);
  float closeBlend = 1.0 - smoothstep(15.0, 320.0, closeDistance);
  float fineGrass1 = valueNoise2D(vWorldPosition.xz * 1.6);
  float fineGrass2 = valueNoise2D(vWorldPosition.xz * 3.8 + vec2(1.7, 3.4));
  float turfStreak = (fineGrass1 * 0.6 + fineGrass2 * 0.4 - 0.5) * 0.16 * closeBlend;

  // 1. Rock Cliffs: steep slopes expose soft cliff rock (#827d70)
  float rockThreshold = 0.38 + macroNoise * 0.12;
  float rockFactor = smoothstep(rockThreshold - 0.08, rockThreshold + 0.18, slope);
  float rockStrata = sin(vWorldPosition.y * 0.45 + macroNoise * 4.0) * 0.08;
  vec3 rockColor = uRockColor * (1.0 + rockStrata);

  // 2. Sandy Coastline: low elevation near sea level (#d9c58b)
  float heightAboveSea = vWorldPosition.y - uSeaLevel;
  float beachHeightLimit = 3.5 + macroNoise * 2.2;
  float beachFactor = 1.0 - smoothstep(0.8, beachHeightLimit, heightAboveSea);
  beachFactor *= (1.0 - smoothstep(0.35, 0.60, slope));
  beachFactor = clamp(beachFactor, 0.0, 1.0);

  // 3. Valley Meadows (#3a7d28) in depressions and flat valley floors
  float valleyHeight = uSeaLevel + 35.0 + macroNoise * 14.0;
  float valleyFactor = 1.0 - smoothstep(uSeaLevel + 2.0, valleyHeight, smoothH);
  valleyFactor *= (1.0 - smoothstep(0.12, 0.35, slope));

  // 4. Sun-warmed yellow-green slopes (#a4c936)
  // Gentle rolling slopes oriented towards the sun
  vec2 horizNormal = normalize(N.xz + vec2(1e-5));
  vec2 horizSun = normalize(L.xz + vec2(1e-5));
  float sunFacing = clamp(dot(horizNormal, horizSun), 0.0, 1.0);
  float slopeAngleFactor = smoothstep(0.03, 0.42, slope);
  float warmSlopeFactor = sunFacing * slopeAngleFactor * 0.95;

  // Broad golden-green landscape field variation matching reference images
  float macroField = fbm2D(vWorldPosition.xz * 0.0028) * 0.5 + 0.5;
  vec3 grassBase = mix(uGrassColor, uSlopeColor, macroField * 0.42);
  grassBase = grassBase * (1.0 + microNoise * 0.12 + turfStreak);

  // Composite vegetated surface
  vec3 vegetatedColor = mix(grassBase, uMeadowColor, clamp(valleyFactor * 0.85, 0.0, 1.0));
  vegetatedColor = mix(vegetatedColor, uSlopeColor, clamp(warmSlopeFactor + macroNoise * 0.15, 0.0, 1.0));
  vegetatedColor = paintMeadow(vegetatedColor, vWorldPosition.xz, closeDistance);

  // Composite full procedural palette
  vec3 proceduralColor = mix(vegetatedColor, uBeachColor, beachFactor);
  proceduralColor = mix(proceduralColor, rockColor, rockFactor);

  // valley-sandbox ground paint, in the same order as there: paint, rock dabs, then hill light and shade
  float rockW = vgValleyEdge(rockFactor, vWorldPosition);
  float grassW = (1.0 - rockW) * (1.0 - beachFactor);
  proceduralColor = vgValleyGrass(proceduralColor, vWorldPosition.xz, grassW, closeDistance);
  proceduralColor = mix(proceduralColor, vgGrassGround(proceduralColor, vWorldPosition.xz, closeDistance), grassW);
  proceduralColor = vgValleyRock(proceduralColor, vWorldPosition, N, rockW);
  proceduralColor = vgValleyDepth(proceduralColor, N, L);

  vec3 surfaceColor = proceduralColor;

  // --- Lighting & Shadow Calculation ---
  // Animated drifting cloud shadows across terrain
  float cloudShadow = getCloudShadow(vWorldPosition.xz, uTime);

  // Smooth surface normal shading with Half-Lambert wrap for painterly illumination
  float NdotL = dot(N, L);
  float wrap = 0.28;
  float diffuse = clamp((NdotL + wrap) / (1.0 + wrap), 0.0, 1.0);
  diffuse = smoothstep(0.0, 1.0, diffuse);

  // Directional sunlight with warm highlights and cloud shadow occlusion
  vec3 directSun = uSunColor * (diffuse * uSunIntensity * cloudShadow);

  // In bright sunlight outside cloud shadows, add luminous golden-lime radiance matching reference
  float sunExposure = smoothstep(0.18, 0.95, cloudShadow * diffuse);
  vec3 responsiveSurface = mix(surfaceColor, uSlopeColor, sunExposure * 0.12 * (1.0 - rockFactor) * (1.0 - beachFactor));

  // Hemispheric ambient bounce: sky bounce from zenith, warm ground bounce from below
  float hemi = clamp(N.y * 0.5 + 0.5, 0.0, 1.0);
  vec3 ambientLight = mix(uGroundColor, uSkyColor, hemi) * uAmbientIntensity;

  // Total illuminated surface color
  vec3 litColor = responsiveSurface * (ambientLight + directSun);

  // Subtle warm specular sheen on sunlit grass slopes
  vec3 H = normalize(L + V);
  float NdotH = max(dot(N, H), 0.0);
  float spec = pow(NdotH, 32.0) * 0.07 * cloudShadow * (1.0 - rockFactor);
  litColor += uSunColor * spec;

  // --- Atmospheric Distance Fog ---
  float dist = length(uCameraPosition - vWorldPosition);
  float fogFactor = 1.0 - exp(-pow(dist * uFogDensity, 1.25));
  fogFactor = clamp(fogFactor, 0.0, 1.0);

  // Forward solar inscattering halo in fog
  float sunInscatter = pow(max(dot(-V, L), 0.0), 4.0) * 0.35;
  vec3 atmosphericFogColor = mix(uFogColor, uSunColor * 1.05, sunInscatter);

  vec3 finalColor = mix(litColor, atmosphericFogColor, fogFactor);

  fragColor = vec4(finalColor, 1.0);
}
`;
var MEADOW_TEX = new THREE.Texture();
MEADOW_TEX.wrapS = MEADOW_TEX.wrapT = THREE.MirroredRepeatWrapping;
MEADOW_TEX.colorSpace = THREE.SRGBColorSpace;
MEADOW_TEX.anisotropy = 8;
MEADOW_TEX.generateMipmaps = true;
MEADOW_TEX.minFilter = THREE.LinearMipmapLinearFilter;
new THREE.ImageLoader().load("/assets/toon-grass-painted-v2.jpg", (img) => {
	MEADOW_TEX.image = img;
	MEADOW_TEX.needsUpdate = true;
});
var TerrainMaterial = class extends THREE.ShaderMaterial {
	constructor(options = {}) {
		const grassColor = new THREE.Color(options.grassColor ?? "#62aa35");
		const slopeColor = new THREE.Color(options.slopeColor ?? "#a4c936");
		const meadowColor = new THREE.Color(options.meadowColor ?? "#3a7d28");
		const beachColor = new THREE.Color(options.beachColor ?? "#d9c58b");
		const rockColor = new THREE.Color(options.rockColor ?? "#827d70");
		const snowColor = new THREE.Color(options.snowColor ?? "#f0f4f8");
		const sunDir = options.sunDirection?.clone().normalize() ?? new THREE.Vector3(.58, .68, .45).normalize();
		const sunColor = new THREE.Color(options.sunColor ?? "#fff5dd");
		const skyColor = new THREE.Color(options.skyColor ?? "#69a9ec");
		const groundColor = new THREE.Color(options.groundColor ?? "#2d5420");
		const fogColor = new THREE.Color(options.fogColor ?? "#c7e3fc");
		const uniforms = {
			uTime: { value: 0 },
			uSunDirection: { value: sunDir },
			uSunColor: { value: sunColor },
			uSunIntensity: { value: options.sunIntensity ?? 1.35 },
			uSkyColor: { value: skyColor },
			uGroundColor: { value: groundColor },
			uAmbientIntensity: { value: options.ambientIntensity ?? .42 },
			uSeaLevel: { value: options.seaLevel ?? 0 },
			uFogColor: { value: fogColor },
			uFogDensity: { value: options.fogDensity ?? 38e-5 },
			uFogNear: { value: options.fogNear ?? 100 },
			uFogFar: { value: options.fogFar ?? 3500 },
			uCloudSpeed: { value: options.cloudSpeed ?? 14 },
			uCloudScale: { value: options.cloudScale ?? .0014 },
			uCloudDensity: { value: options.cloudDensity ?? .52 },
			uCloudDarkness: { value: options.cloudDarkness ?? .62 },
			uGrassColor: { value: grassColor },
			uSlopeColor: { value: slopeColor },
			uMeadowColor: { value: meadowColor },
			uBeachColor: { value: beachColor },
			uRockColor: { value: rockColor },
			uSnowColor: { value: snowColor },
			uCameraPosition: { value: new THREE.Vector3() },
			...GRASS_U,
			uMeadow: { value: MEADOW_TEX },
			tVgStrokes: { value: createStrokes() },
			uRingTex: { value: null },
			uParentTex: { value: null },
			uRingInfo: { value: new THREE.Vector3(0, 0, 1) },
			uParentInfo: { value: new THREE.Vector3(0, 0, 1) },
			uRingGrid: { value: new THREE.Vector3(0, 0, 64) },
			uRingSize: { value: 67 },
			uHasParent: { value: 0 },
			uUseRing: { value: 0 }
		};
		super({
			glslVersion: THREE.GLSL3,
			vertexShader,
			fragmentShader,
			uniforms,
			vertexColors: options.vertexColors ?? true,
			wireframe: options.wireframe ?? false
		});
	}
	update(deltaTime, camera, sunDirection) {
		this.uniforms.uTime.value += deltaTime;
		this.uniforms.uCameraPosition.value.copy(camera.position);
		if (sunDirection) this.uniforms.uSunDirection.value.copy(sunDirection).normalize();
	}
	setSeaLevel(seaLevel) {
		this.uniforms.uSeaLevel.value = seaLevel;
	}
	setFogDensity(density) {
		this.uniforms.uFogDensity.value = density;
	}
	setSunDirection(dir) {
		this.uniforms.uSunDirection.value.copy(dir).normalize();
	}
};
function createTerrainMaterial(options) {
	return new TerrainMaterial(options);
}
// src/clone-ground.ts
function createOurGround(scene, heightAt, sunDirection, opts = {}) {
	const E = .6;
	const world = {
		config: { seaLevel: 0 },
		getHeightAt: heightAt,
		getSlopeAt: (x, z) => {
			const nx = -(heightAt(x + E, z) - heightAt(x - E, z)) / (2 * E), nz = -(heightAt(x, z + E) - heightAt(x, z - E)) / (2 * E);
			return 1 - 1 / Math.hypot(nx, 1, nz);
		},
		getNormalAt: (x, z, out = new THREE.Vector3()) => {
			const nx = -(heightAt(x + E, z) - heightAt(x - E, z)) / (2 * E), nz = -(heightAt(x, z + E) - heightAt(x, z - E)) / (2 * E);
			const l = Math.hypot(nx, 1, nz);
			return out.set(nx / l, 1 / l, nz / l);
		}
	};
	const material = opts.material ?? createTerrainMaterial({
		sunDirection,
		sunColor: 16774884,
		sunIntensity: 1.4,
		ambientIntensity: .42,
		grassColor: 5942060,
		slopeColor: 13166139,
		meadowColor: 4028962,
		beachColor: 14666900,
		rockColor: 8749173,
		fogColor: 12376310,
		fogDensity: 22e-5,
		cloudSpeed: 16,
		cloudScale: .0011,
		cloudDensity: .52,
		cloudDarkness: .68
	});
	const clipmap = new GeometryClipmap({
		world,
		material,
		extra: opts.extra,
		gridSize: opts.gridSize,
		receiveShadow: !!opts.material,
		polygonOffsetFactor: opts.polygonOffsetFactor
	});
	scene.add(clipmap.group);
	return {
		group: clipmap.group,
		material,
		update(dt, camera, sun) {
			clipmap.update(camera);
			if (!opts.material) material.update(dt, camera, sun);
		},
		refresh() {
			clipmap.refresh();
		},
		repaint() {
			clipmap.repaint();
		}
	};
}
export { createOurGround };
