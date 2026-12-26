var process=globalThis.process||{env:{}};
(() => {
  var __defProp = Object.defineProperty;
  var __returnValue = (v) => v;
  function __exportSetter(name, newValue) {
    this[name] = __returnValue.bind(null, newValue);
  }
  var __export = (target, all) => {
    for (var name in all)
      __defProp(target, name, {
        get: all[name],
        enumerable: true,
        configurable: true,
        set: __exportSetter.bind(all, name)
      });
  };
  var __esm = (fn, res) => () => (fn && (res = fn(fn = 0)), res);

  // src/lib/pixel/crowned-genesis.ts
  function isCrownedGenesisHash(hash) {
    if (!hash || typeof hash !== "string")
      return false;
    const h = hash.toLowerCase();
    return h === CROWNED_GENESIS_HASH || h.startsWith(CROWNED_GENESIS_PREFIX);
  }
  var CROWNED_GENESIS_HASH = "f1d193f62d54e98230da5e4b40fbaebb31c176bef241fcb4a44e8f025c8df04f163e7525cc9f0e99172368380d1e1f5341c0a4b2099c17b1f4ba3c0b6739b777", CROWNED_GENESIS_PREFIX = "f1d193f62d54e982", PUBLIC_TIP_RPC_DEFAULT = "https://pixel-tip-production.up.railway.app", CROWNED_NETWORK_ID = 20553;

  // node_modules/@noble/hashes/utils.js
  function isBytes(a) {
    return a instanceof Uint8Array || ArrayBuffer.isView(a) && a.constructor.name === "Uint8Array" && "BYTES_PER_ELEMENT" in a && a.BYTES_PER_ELEMENT === 1;
  }
  function anumber(n, title = "") {
    if (typeof n !== "number") {
      const prefix = title && `"${title}" `;
      throw new TypeError(`${prefix}expected number, got ${typeof n}`);
    }
    if (!Number.isSafeInteger(n) || n < 0) {
      const prefix = title && `"${title}" `;
      throw new RangeError(`${prefix}expected integer >= 0, got ${n}`);
    }
  }
  function abytes(value, length, title = "") {
    const bytes = isBytes(value);
    const len = value?.length;
    const needsLen = length !== undefined;
    if (!bytes || needsLen && len !== length) {
      const prefix = title && `"${title}" `;
      const ofLen = needsLen ? ` of length ${length}` : "";
      const got = bytes ? `length=${len}` : `type=${typeof value}`;
      const message = prefix + "expected Uint8Array" + ofLen + ", got " + got;
      if (!bytes)
        throw new TypeError(message);
      throw new RangeError(message);
    }
    return value;
  }
  function aexists(instance, checkFinished = true) {
    if (instance.destroyed)
      throw new Error("Hash instance has been destroyed");
    if (checkFinished && instance.finished)
      throw new Error("Hash#digest() has already been called");
  }
  function aoutput(out, instance) {
    abytes(out, undefined, "digestInto() output");
    const min = instance.outputLen;
    if (out.length < min) {
      throw new RangeError('"digestInto() output" expected to be of length >=' + min);
    }
  }
  function u32(arr) {
    return new Uint32Array(arr.buffer, arr.byteOffset, Math.floor(arr.byteLength / 4));
  }
  function clean(...arrays) {
    for (let i = 0;i < arrays.length; i++) {
      arrays[i].fill(0);
    }
  }
  function createView(arr) {
    return new DataView(arr.buffer, arr.byteOffset, arr.byteLength);
  }
  function rotr(word, shift) {
    return word << 32 - shift | word >>> shift;
  }
  function byteSwap(word) {
    return word << 24 & 4278190080 | word << 8 & 16711680 | word >>> 8 & 65280 | word >>> 24 & 255;
  }
  function byteSwap32(arr) {
    for (let i = 0;i < arr.length; i++) {
      arr[i] = byteSwap(arr[i]);
    }
    return arr;
  }
  function concatBytes(...arrays) {
    let sum = 0;
    for (let i = 0;i < arrays.length; i++) {
      const a = arrays[i];
      abytes(a);
      sum += a.length;
    }
    const res = new Uint8Array(sum);
    for (let i = 0, pad = 0;i < arrays.length; i++) {
      const a = arrays[i];
      res.set(a, pad);
      pad += a.length;
    }
    return res;
  }
  function createHasher(hashCons, info = {}) {
    const hashC = (msg, opts) => hashCons(opts).update(msg).digest();
    const tmp = hashCons(undefined);
    hashC.outputLen = tmp.outputLen;
    hashC.blockLen = tmp.blockLen;
    hashC.canXOF = tmp.canXOF;
    hashC.create = (opts) => hashCons(opts);
    Object.assign(hashC, info);
    return Object.freeze(hashC);
  }
  function randomBytes(bytesLength = 32) {
    anumber(bytesLength, "bytesLength");
    const cr = typeof globalThis === "object" ? globalThis.crypto : null;
    if (typeof cr?.getRandomValues !== "function")
      throw new Error("crypto.getRandomValues must be defined");
    if (bytesLength > 65536)
      throw new RangeError(`"bytesLength" expected <= 65536, got ${bytesLength}`);
    return cr.getRandomValues(new Uint8Array(bytesLength));
  }
  var isLE, swap32IfBE, oidNist = (suffix) => ({
    oid: Uint8Array.from([6, 9, 96, 134, 72, 1, 101, 3, 4, 2, suffix])
  });
  var init_utils = __esm(() => {
    isLE = /* @__PURE__ */ (() => new Uint8Array(new Uint32Array([287454020]).buffer)[0] === 68)();
    swap32IfBE = isLE ? (u) => u : byteSwap32;
  });

  // node_modules/@noble/hashes/_md.js
  function Chi(a, b, c) {
    return a & b ^ ~a & c;
  }
  function Maj(a, b, c) {
    return a & b ^ a & c ^ b & c;
  }

  class HashMD {
    blockLen;
    outputLen;
    canXOF = false;
    padOffset;
    isLE;
    buffer;
    view;
    finished = false;
    length = 0;
    pos = 0;
    destroyed = false;
    constructor(blockLen, outputLen, padOffset, isLE2) {
      this.blockLen = blockLen;
      this.outputLen = outputLen;
      this.padOffset = padOffset;
      this.isLE = isLE2;
      this.buffer = new Uint8Array(blockLen);
      this.view = createView(this.buffer);
    }
    update(data) {
      aexists(this);
      abytes(data);
      const { view, buffer, blockLen } = this;
      const len = data.length;
      for (let pos = 0;pos < len; ) {
        const take = Math.min(blockLen - this.pos, len - pos);
        if (take === blockLen) {
          const dataView = createView(data);
          for (;blockLen <= len - pos; pos += blockLen)
            this.process(dataView, pos);
          continue;
        }
        buffer.set(data.subarray(pos, pos + take), this.pos);
        this.pos += take;
        pos += take;
        if (this.pos === blockLen) {
          this.process(view, 0);
          this.pos = 0;
        }
      }
      this.length += data.length;
      this.roundClean();
      return this;
    }
    digestInto(out) {
      aexists(this);
      aoutput(out, this);
      this.finished = true;
      const { buffer, view, blockLen, isLE: isLE2 } = this;
      let { pos } = this;
      buffer[pos++] = 128;
      clean(this.buffer.subarray(pos));
      if (this.padOffset > blockLen - pos) {
        this.process(view, 0);
        pos = 0;
      }
      for (let i = pos;i < blockLen; i++)
        buffer[i] = 0;
      view.setBigUint64(blockLen - 8, BigInt(this.length * 8), isLE2);
      this.process(view, 0);
      const oview = createView(out);
      const len = this.outputLen;
      if (len % 4)
        throw new Error("_sha2: outputLen must be aligned to 32bit");
      const outLen = len / 4;
      const state = this.get();
      if (outLen > state.length)
        throw new Error("_sha2: outputLen bigger than state");
      for (let i = 0;i < outLen; i++)
        oview.setUint32(4 * i, state[i], isLE2);
    }
    digest() {
      const { buffer, outputLen } = this;
      this.digestInto(buffer);
      const res = buffer.slice(0, outputLen);
      this.destroy();
      return res;
    }
    _cloneInto(to) {
      to ||= new this.constructor;
      to.set(...this.get());
      const { blockLen, buffer, length, finished, destroyed, pos } = this;
      to.destroyed = destroyed;
      to.finished = finished;
      to.length = length;
      to.pos = pos;
      if (length % blockLen)
        to.buffer.set(buffer);
      return to;
    }
    clone() {
      return this._cloneInto();
    }
  }
  var SHA256_IV, SHA224_IV, SHA384_IV, SHA512_IV;
  var init__md = __esm(() => {
    init_utils();
    SHA256_IV = /* @__PURE__ */ Uint32Array.from([
      1779033703,
      3144134277,
      1013904242,
      2773480762,
      1359893119,
      2600822924,
      528734635,
      1541459225
    ]);
    SHA224_IV = /* @__PURE__ */ Uint32Array.from([
      3238371032,
      914150663,
      812702999,
      4144912697,
      4290775857,
      1750603025,
      1694076839,
      3204075428
    ]);
    SHA384_IV = /* @__PURE__ */ Uint32Array.from([
      3418070365,
      3238371032,
      1654270250,
      914150663,
      2438529370,
      812702999,
      355462360,
      4144912697,
      1731405415,
      4290775857,
      2394180231,
      1750603025,
      3675008525,
      1694076839,
      1203062813,
      3204075428
    ]);
    SHA512_IV = /* @__PURE__ */ Uint32Array.from([
      1779033703,
      4089235720,
      3144134277,
      2227873595,
      1013904242,
      4271175723,
      2773480762,
      1595750129,
      1359893119,
      2917565137,
      2600822924,
      725511199,
      528734635,
      4215389547,
      1541459225,
      327033209
    ]);
  });

  // node_modules/@noble/hashes/_u64.js
  function fromBig(n, le = false) {
    if (le)
      return { h: Number(n & U32_MASK64), l: Number(n >> _32n & U32_MASK64) };
    return { h: Number(n >> _32n & U32_MASK64) | 0, l: Number(n & U32_MASK64) | 0 };
  }
  function split(lst, le = false) {
    const len = lst.length;
    let Ah = new Uint32Array(len);
    let Al = new Uint32Array(len);
    for (let i = 0;i < len; i++) {
      const { h, l } = fromBig(lst[i], le);
      [Ah[i], Al[i]] = [h, l];
    }
    return [Ah, Al];
  }
  function add(Ah, Al, Bh, Bl) {
    const l = (Al >>> 0) + (Bl >>> 0);
    return { h: Ah + Bh + (l / 2 ** 32 | 0) | 0, l: l | 0 };
  }
  var U32_MASK64, _32n, shrSH = (h, _l, s) => h >>> s, shrSL = (h, l, s) => h << 32 - s | l >>> s, rotrSH = (h, l, s) => h >>> s | l << 32 - s, rotrSL = (h, l, s) => h << 32 - s | l >>> s, rotrBH = (h, l, s) => h << 64 - s | l >>> s - 32, rotrBL = (h, l, s) => h >>> s - 32 | l << 64 - s, rotlSH = (h, l, s) => h << s | l >>> 32 - s, rotlSL = (h, l, s) => l << s | h >>> 32 - s, rotlBH = (h, l, s) => l << s - 32 | h >>> 64 - s, rotlBL = (h, l, s) => h << s - 32 | l >>> 64 - s, add3L = (Al, Bl, Cl) => (Al >>> 0) + (Bl >>> 0) + (Cl >>> 0), add3H = (low, Ah, Bh, Ch) => Ah + Bh + Ch + (low / 2 ** 32 | 0) | 0, add4L = (Al, Bl, Cl, Dl) => (Al >>> 0) + (Bl >>> 0) + (Cl >>> 0) + (Dl >>> 0), add4H = (low, Ah, Bh, Ch, Dh) => Ah + Bh + Ch + Dh + (low / 2 ** 32 | 0) | 0, add5L = (Al, Bl, Cl, Dl, El) => (Al >>> 0) + (Bl >>> 0) + (Cl >>> 0) + (Dl >>> 0) + (El >>> 0), add5H = (low, Ah, Bh, Ch, Dh, Eh) => Ah + Bh + Ch + Dh + Eh + (low / 2 ** 32 | 0) | 0;
  var init__u64 = __esm(() => {
    U32_MASK64 = /* @__PURE__ */ BigInt(2 ** 32 - 1);
    _32n = /* @__PURE__ */ BigInt(32);
  });

  // node_modules/@noble/hashes/sha2.js
  var SHA256_K, SHA256_W, SHA2_32B, _SHA256, _SHA224, K512, SHA512_Kh, SHA512_Kl, SHA512_W_H, SHA512_W_L, SHA2_64B, _SHA512, _SHA384, T224_IV, T256_IV, _SHA512_224, _SHA512_256, sha512;
  var init_sha2 = __esm(() => {
    init__md();
    init__u64();
    init_utils();
    SHA256_K = /* @__PURE__ */ Uint32Array.from([
      1116352408,
      1899447441,
      3049323471,
      3921009573,
      961987163,
      1508970993,
      2453635748,
      2870763221,
      3624381080,
      310598401,
      607225278,
      1426881987,
      1925078388,
      2162078206,
      2614888103,
      3248222580,
      3835390401,
      4022224774,
      264347078,
      604807628,
      770255983,
      1249150122,
      1555081692,
      1996064986,
      2554220882,
      2821834349,
      2952996808,
      3210313671,
      3336571891,
      3584528711,
      113926993,
      338241895,
      666307205,
      773529912,
      1294757372,
      1396182291,
      1695183700,
      1986661051,
      2177026350,
      2456956037,
      2730485921,
      2820302411,
      3259730800,
      3345764771,
      3516065817,
      3600352804,
      4094571909,
      275423344,
      430227734,
      506948616,
      659060556,
      883997877,
      958139571,
      1322822218,
      1537002063,
      1747873779,
      1955562222,
      2024104815,
      2227730452,
      2361852424,
      2428436474,
      2756734187,
      3204031479,
      3329325298
    ]);
    SHA256_W = /* @__PURE__ */ new Uint32Array(64);
    SHA2_32B = class SHA2_32B extends HashMD {
      constructor(outputLen) {
        super(64, outputLen, 8, false);
      }
      get() {
        const { A, B, C, D, E, F, G, H } = this;
        return [A, B, C, D, E, F, G, H];
      }
      set(A, B, C, D, E, F, G, H) {
        this.A = A | 0;
        this.B = B | 0;
        this.C = C | 0;
        this.D = D | 0;
        this.E = E | 0;
        this.F = F | 0;
        this.G = G | 0;
        this.H = H | 0;
      }
      process(view, offset) {
        for (let i = 0;i < 16; i++, offset += 4)
          SHA256_W[i] = view.getUint32(offset, false);
        for (let i = 16;i < 64; i++) {
          const W15 = SHA256_W[i - 15];
          const W2 = SHA256_W[i - 2];
          const s0 = rotr(W15, 7) ^ rotr(W15, 18) ^ W15 >>> 3;
          const s1 = rotr(W2, 17) ^ rotr(W2, 19) ^ W2 >>> 10;
          SHA256_W[i] = s1 + SHA256_W[i - 7] + s0 + SHA256_W[i - 16] | 0;
        }
        let { A, B, C, D, E, F, G, H } = this;
        for (let i = 0;i < 64; i++) {
          const sigma1 = rotr(E, 6) ^ rotr(E, 11) ^ rotr(E, 25);
          const T1 = H + sigma1 + Chi(E, F, G) + SHA256_K[i] + SHA256_W[i] | 0;
          const sigma0 = rotr(A, 2) ^ rotr(A, 13) ^ rotr(A, 22);
          const T2 = sigma0 + Maj(A, B, C) | 0;
          H = G;
          G = F;
          F = E;
          E = D + T1 | 0;
          D = C;
          C = B;
          B = A;
          A = T1 + T2 | 0;
        }
        A = A + this.A | 0;
        B = B + this.B | 0;
        C = C + this.C | 0;
        D = D + this.D | 0;
        E = E + this.E | 0;
        F = F + this.F | 0;
        G = G + this.G | 0;
        H = H + this.H | 0;
        this.set(A, B, C, D, E, F, G, H);
      }
      roundClean() {
        clean(SHA256_W);
      }
      destroy() {
        this.destroyed = true;
        this.set(0, 0, 0, 0, 0, 0, 0, 0);
        clean(this.buffer);
      }
    };
    _SHA256 = class _SHA256 extends SHA2_32B {
      A = SHA256_IV[0] | 0;
      B = SHA256_IV[1] | 0;
      C = SHA256_IV[2] | 0;
      D = SHA256_IV[3] | 0;
      E = SHA256_IV[4] | 0;
      F = SHA256_IV[5] | 0;
      G = SHA256_IV[6] | 0;
      H = SHA256_IV[7] | 0;
      constructor() {
        super(32);
      }
    };
    _SHA224 = class _SHA224 extends SHA2_32B {
      A = SHA224_IV[0] | 0;
      B = SHA224_IV[1] | 0;
      C = SHA224_IV[2] | 0;
      D = SHA224_IV[3] | 0;
      E = SHA224_IV[4] | 0;
      F = SHA224_IV[5] | 0;
      G = SHA224_IV[6] | 0;
      H = SHA224_IV[7] | 0;
      constructor() {
        super(28);
      }
    };
    K512 = /* @__PURE__ */ (() => split([
      "0x428a2f98d728ae22",
      "0x7137449123ef65cd",
      "0xb5c0fbcfec4d3b2f",
      "0xe9b5dba58189dbbc",
      "0x3956c25bf348b538",
      "0x59f111f1b605d019",
      "0x923f82a4af194f9b",
      "0xab1c5ed5da6d8118",
      "0xd807aa98a3030242",
      "0x12835b0145706fbe",
      "0x243185be4ee4b28c",
      "0x550c7dc3d5ffb4e2",
      "0x72be5d74f27b896f",
      "0x80deb1fe3b1696b1",
      "0x9bdc06a725c71235",
      "0xc19bf174cf692694",
      "0xe49b69c19ef14ad2",
      "0xefbe4786384f25e3",
      "0x0fc19dc68b8cd5b5",
      "0x240ca1cc77ac9c65",
      "0x2de92c6f592b0275",
      "0x4a7484aa6ea6e483",
      "0x5cb0a9dcbd41fbd4",
      "0x76f988da831153b5",
      "0x983e5152ee66dfab",
      "0xa831c66d2db43210",
      "0xb00327c898fb213f",
      "0xbf597fc7beef0ee4",
      "0xc6e00bf33da88fc2",
      "0xd5a79147930aa725",
      "0x06ca6351e003826f",
      "0x142929670a0e6e70",
      "0x27b70a8546d22ffc",
      "0x2e1b21385c26c926",
      "0x4d2c6dfc5ac42aed",
      "0x53380d139d95b3df",
      "0x650a73548baf63de",
      "0x766a0abb3c77b2a8",
      "0x81c2c92e47edaee6",
      "0x92722c851482353b",
      "0xa2bfe8a14cf10364",
      "0xa81a664bbc423001",
      "0xc24b8b70d0f89791",
      "0xc76c51a30654be30",
      "0xd192e819d6ef5218",
      "0xd69906245565a910",
      "0xf40e35855771202a",
      "0x106aa07032bbd1b8",
      "0x19a4c116b8d2d0c8",
      "0x1e376c085141ab53",
      "0x2748774cdf8eeb99",
      "0x34b0bcb5e19b48a8",
      "0x391c0cb3c5c95a63",
      "0x4ed8aa4ae3418acb",
      "0x5b9cca4f7763e373",
      "0x682e6ff3d6b2b8a3",
      "0x748f82ee5defb2fc",
      "0x78a5636f43172f60",
      "0x84c87814a1f0ab72",
      "0x8cc702081a6439ec",
      "0x90befffa23631e28",
      "0xa4506cebde82bde9",
      "0xbef9a3f7b2c67915",
      "0xc67178f2e372532b",
      "0xca273eceea26619c",
      "0xd186b8c721c0c207",
      "0xeada7dd6cde0eb1e",
      "0xf57d4f7fee6ed178",
      "0x06f067aa72176fba",
      "0x0a637dc5a2c898a6",
      "0x113f9804bef90dae",
      "0x1b710b35131c471b",
      "0x28db77f523047d84",
      "0x32caab7b40c72493",
      "0x3c9ebe0a15c9bebc",
      "0x431d67c49c100d4c",
      "0x4cc5d4becb3e42b6",
      "0x597f299cfc657e2a",
      "0x5fcb6fab3ad6faec",
      "0x6c44198c4a475817"
    ].map((n) => BigInt(n))))();
    SHA512_Kh = /* @__PURE__ */ (() => K512[0])();
    SHA512_Kl = /* @__PURE__ */ (() => K512[1])();
    SHA512_W_H = /* @__PURE__ */ new Uint32Array(80);
    SHA512_W_L = /* @__PURE__ */ new Uint32Array(80);
    SHA2_64B = class SHA2_64B extends HashMD {
      constructor(outputLen) {
        super(128, outputLen, 16, false);
      }
      get() {
        const { Ah, Al, Bh, Bl, Ch, Cl, Dh, Dl, Eh, El, Fh, Fl, Gh, Gl, Hh, Hl } = this;
        return [Ah, Al, Bh, Bl, Ch, Cl, Dh, Dl, Eh, El, Fh, Fl, Gh, Gl, Hh, Hl];
      }
      set(Ah, Al, Bh, Bl, Ch, Cl, Dh, Dl, Eh, El, Fh, Fl, Gh, Gl, Hh, Hl) {
        this.Ah = Ah | 0;
        this.Al = Al | 0;
        this.Bh = Bh | 0;
        this.Bl = Bl | 0;
        this.Ch = Ch | 0;
        this.Cl = Cl | 0;
        this.Dh = Dh | 0;
        this.Dl = Dl | 0;
        this.Eh = Eh | 0;
        this.El = El | 0;
        this.Fh = Fh | 0;
        this.Fl = Fl | 0;
        this.Gh = Gh | 0;
        this.Gl = Gl | 0;
        this.Hh = Hh | 0;
        this.Hl = Hl | 0;
      }
      process(view, offset) {
        for (let i = 0;i < 16; i++, offset += 4) {
          SHA512_W_H[i] = view.getUint32(offset);
          SHA512_W_L[i] = view.getUint32(offset += 4);
        }
        for (let i = 16;i < 80; i++) {
          const W15h = SHA512_W_H[i - 15] | 0;
          const W15l = SHA512_W_L[i - 15] | 0;
          const s0h = rotrSH(W15h, W15l, 1) ^ rotrSH(W15h, W15l, 8) ^ shrSH(W15h, W15l, 7);
          const s0l = rotrSL(W15h, W15l, 1) ^ rotrSL(W15h, W15l, 8) ^ shrSL(W15h, W15l, 7);
          const W2h = SHA512_W_H[i - 2] | 0;
          const W2l = SHA512_W_L[i - 2] | 0;
          const s1h = rotrSH(W2h, W2l, 19) ^ rotrBH(W2h, W2l, 61) ^ shrSH(W2h, W2l, 6);
          const s1l = rotrSL(W2h, W2l, 19) ^ rotrBL(W2h, W2l, 61) ^ shrSL(W2h, W2l, 6);
          const SUMl = add4L(s0l, s1l, SHA512_W_L[i - 7], SHA512_W_L[i - 16]);
          const SUMh = add4H(SUMl, s0h, s1h, SHA512_W_H[i - 7], SHA512_W_H[i - 16]);
          SHA512_W_H[i] = SUMh | 0;
          SHA512_W_L[i] = SUMl | 0;
        }
        let { Ah, Al, Bh, Bl, Ch, Cl, Dh, Dl, Eh, El, Fh, Fl, Gh, Gl, Hh, Hl } = this;
        for (let i = 0;i < 80; i++) {
          const sigma1h = rotrSH(Eh, El, 14) ^ rotrSH(Eh, El, 18) ^ rotrBH(Eh, El, 41);
          const sigma1l = rotrSL(Eh, El, 14) ^ rotrSL(Eh, El, 18) ^ rotrBL(Eh, El, 41);
          const CHIh = Eh & Fh ^ ~Eh & Gh;
          const CHIl = El & Fl ^ ~El & Gl;
          const T1ll = add5L(Hl, sigma1l, CHIl, SHA512_Kl[i], SHA512_W_L[i]);
          const T1h = add5H(T1ll, Hh, sigma1h, CHIh, SHA512_Kh[i], SHA512_W_H[i]);
          const T1l = T1ll | 0;
          const sigma0h = rotrSH(Ah, Al, 28) ^ rotrBH(Ah, Al, 34) ^ rotrBH(Ah, Al, 39);
          const sigma0l = rotrSL(Ah, Al, 28) ^ rotrBL(Ah, Al, 34) ^ rotrBL(Ah, Al, 39);
          const MAJh = Ah & Bh ^ Ah & Ch ^ Bh & Ch;
          const MAJl = Al & Bl ^ Al & Cl ^ Bl & Cl;
          Hh = Gh | 0;
          Hl = Gl | 0;
          Gh = Fh | 0;
          Gl = Fl | 0;
          Fh = Eh | 0;
          Fl = El | 0;
          ({ h: Eh, l: El } = add(Dh | 0, Dl | 0, T1h | 0, T1l | 0));
          Dh = Ch | 0;
          Dl = Cl | 0;
          Ch = Bh | 0;
          Cl = Bl | 0;
          Bh = Ah | 0;
          Bl = Al | 0;
          const All = add3L(T1l, sigma0l, MAJl);
          Ah = add3H(All, T1h, sigma0h, MAJh);
          Al = All | 0;
        }
        ({ h: Ah, l: Al } = add(this.Ah | 0, this.Al | 0, Ah | 0, Al | 0));
        ({ h: Bh, l: Bl } = add(this.Bh | 0, this.Bl | 0, Bh | 0, Bl | 0));
        ({ h: Ch, l: Cl } = add(this.Ch | 0, this.Cl | 0, Ch | 0, Cl | 0));
        ({ h: Dh, l: Dl } = add(this.Dh | 0, this.Dl | 0, Dh | 0, Dl | 0));
        ({ h: Eh, l: El } = add(this.Eh | 0, this.El | 0, Eh | 0, El | 0));
        ({ h: Fh, l: Fl } = add(this.Fh | 0, this.Fl | 0, Fh | 0, Fl | 0));
        ({ h: Gh, l: Gl } = add(this.Gh | 0, this.Gl | 0, Gh | 0, Gl | 0));
        ({ h: Hh, l: Hl } = add(this.Hh | 0, this.Hl | 0, Hh | 0, Hl | 0));
        this.set(Ah, Al, Bh, Bl, Ch, Cl, Dh, Dl, Eh, El, Fh, Fl, Gh, Gl, Hh, Hl);
      }
      roundClean() {
        clean(SHA512_W_H, SHA512_W_L);
      }
      destroy() {
        this.destroyed = true;
        clean(this.buffer);
        this.set(0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0);
      }
    };
    _SHA512 = class _SHA512 extends SHA2_64B {
      Ah = SHA512_IV[0] | 0;
      Al = SHA512_IV[1] | 0;
      Bh = SHA512_IV[2] | 0;
      Bl = SHA512_IV[3] | 0;
      Ch = SHA512_IV[4] | 0;
      Cl = SHA512_IV[5] | 0;
      Dh = SHA512_IV[6] | 0;
      Dl = SHA512_IV[7] | 0;
      Eh = SHA512_IV[8] | 0;
      El = SHA512_IV[9] | 0;
      Fh = SHA512_IV[10] | 0;
      Fl = SHA512_IV[11] | 0;
      Gh = SHA512_IV[12] | 0;
      Gl = SHA512_IV[13] | 0;
      Hh = SHA512_IV[14] | 0;
      Hl = SHA512_IV[15] | 0;
      constructor() {
        super(64);
      }
    };
    _SHA384 = class _SHA384 extends SHA2_64B {
      Ah = SHA384_IV[0] | 0;
      Al = SHA384_IV[1] | 0;
      Bh = SHA384_IV[2] | 0;
      Bl = SHA384_IV[3] | 0;
      Ch = SHA384_IV[4] | 0;
      Cl = SHA384_IV[5] | 0;
      Dh = SHA384_IV[6] | 0;
      Dl = SHA384_IV[7] | 0;
      Eh = SHA384_IV[8] | 0;
      El = SHA384_IV[9] | 0;
      Fh = SHA384_IV[10] | 0;
      Fl = SHA384_IV[11] | 0;
      Gh = SHA384_IV[12] | 0;
      Gl = SHA384_IV[13] | 0;
      Hh = SHA384_IV[14] | 0;
      Hl = SHA384_IV[15] | 0;
      constructor() {
        super(48);
      }
    };
    T224_IV = /* @__PURE__ */ Uint32Array.from([
      2352822216,
      424955298,
      1944164710,
      2312950998,
      502970286,
      855612546,
      1738396948,
      1479516111,
      258812777,
      2077511080,
      2011393907,
      79989058,
      1067287976,
      1780299464,
      286451373,
      2446758561
    ]);
    T256_IV = /* @__PURE__ */ Uint32Array.from([
      573645204,
      4230739756,
      2673172387,
      3360449730,
      596883563,
      1867755857,
      2520282905,
      1497426621,
      2519219938,
      2827943907,
      3193839141,
      1401305490,
      721525244,
      746961066,
      246885852,
      2177182882
    ]);
    _SHA512_224 = class _SHA512_224 extends SHA2_64B {
      Ah = T224_IV[0] | 0;
      Al = T224_IV[1] | 0;
      Bh = T224_IV[2] | 0;
      Bl = T224_IV[3] | 0;
      Ch = T224_IV[4] | 0;
      Cl = T224_IV[5] | 0;
      Dh = T224_IV[6] | 0;
      Dl = T224_IV[7] | 0;
      Eh = T224_IV[8] | 0;
      El = T224_IV[9] | 0;
      Fh = T224_IV[10] | 0;
      Fl = T224_IV[11] | 0;
      Gh = T224_IV[12] | 0;
      Gl = T224_IV[13] | 0;
      Hh = T224_IV[14] | 0;
      Hl = T224_IV[15] | 0;
      constructor() {
        super(28);
      }
    };
    _SHA512_256 = class _SHA512_256 extends SHA2_64B {
      Ah = T256_IV[0] | 0;
      Al = T256_IV[1] | 0;
      Bh = T256_IV[2] | 0;
      Bl = T256_IV[3] | 0;
      Ch = T256_IV[4] | 0;
      Cl = T256_IV[5] | 0;
      Dh = T256_IV[6] | 0;
      Dl = T256_IV[7] | 0;
      Eh = T256_IV[8] | 0;
      El = T256_IV[9] | 0;
      Fh = T256_IV[10] | 0;
      Fl = T256_IV[11] | 0;
      Gh = T256_IV[12] | 0;
      Gl = T256_IV[13] | 0;
      Hh = T256_IV[14] | 0;
      Hl = T256_IV[15] | 0;
      constructor() {
        super(32);
      }
    };
    sha512 = /* @__PURE__ */ createHasher(() => new _SHA512, /* @__PURE__ */ oidNist(3));
  });

  // node_modules/zod/v3/helpers/util.js
  var util, objectUtil, ZodParsedType, getParsedType = (data) => {
    const t = typeof data;
    switch (t) {
      case "undefined":
        return ZodParsedType.undefined;
      case "string":
        return ZodParsedType.string;
      case "number":
        return Number.isNaN(data) ? ZodParsedType.nan : ZodParsedType.number;
      case "boolean":
        return ZodParsedType.boolean;
      case "function":
        return ZodParsedType.function;
      case "bigint":
        return ZodParsedType.bigint;
      case "symbol":
        return ZodParsedType.symbol;
      case "object":
        if (Array.isArray(data)) {
          return ZodParsedType.array;
        }
        if (data === null) {
          return ZodParsedType.null;
        }
        if (data.then && typeof data.then === "function" && data.catch && typeof data.catch === "function") {
          return ZodParsedType.promise;
        }
        if (typeof Map !== "undefined" && data instanceof Map) {
          return ZodParsedType.map;
        }
        if (typeof Set !== "undefined" && data instanceof Set) {
          return ZodParsedType.set;
        }
        if (typeof Date !== "undefined" && data instanceof Date) {
          return ZodParsedType.date;
        }
        return ZodParsedType.object;
      default:
        return ZodParsedType.unknown;
    }
  };
  var init_util = __esm(() => {
    (function(util2) {
      util2.assertEqual = (_) => {};
      function assertIs(_arg) {}
      util2.assertIs = assertIs;
      function assertNever(_x) {
        throw new Error;
      }
      util2.assertNever = assertNever;
      util2.arrayToEnum = (items) => {
        const obj = {};
        for (const item of items) {
          obj[item] = item;
        }
        return obj;
      };
      util2.getValidEnumValues = (obj) => {
        const validKeys = util2.objectKeys(obj).filter((k) => typeof obj[obj[k]] !== "number");
        const filtered = {};
        for (const k of validKeys) {
          filtered[k] = obj[k];
        }
        return util2.objectValues(filtered);
      };
      util2.objectValues = (obj) => {
        return util2.objectKeys(obj).map(function(e) {
          return obj[e];
        });
      };
      util2.objectKeys = typeof Object.keys === "function" ? (obj) => Object.keys(obj) : (object) => {
        const keys = [];
        for (const key in object) {
          if (Object.prototype.hasOwnProperty.call(object, key)) {
            keys.push(key);
          }
        }
        return keys;
      };
      util2.find = (arr, checker) => {
        for (const item of arr) {
          if (checker(item))
            return item;
        }
        return;
      };
      util2.isInteger = typeof Number.isInteger === "function" ? (val) => Number.isInteger(val) : (val) => typeof val === "number" && Number.isFinite(val) && Math.floor(val) === val;
      function joinValues(array, separator = " | ") {
        return array.map((val) => typeof val === "string" ? `'${val}'` : val).join(separator);
      }
      util2.joinValues = joinValues;
      util2.jsonStringifyReplacer = (_, value) => {
        if (typeof value === "bigint") {
          return value.toString();
        }
        return value;
      };
    })(util || (util = {}));
    (function(objectUtil2) {
      objectUtil2.mergeShapes = (first, second) => {
        return {
          ...first,
          ...second
        };
      };
    })(objectUtil || (objectUtil = {}));
    ZodParsedType = util.arrayToEnum([
      "string",
      "nan",
      "number",
      "integer",
      "float",
      "boolean",
      "date",
      "bigint",
      "symbol",
      "function",
      "undefined",
      "null",
      "array",
      "object",
      "unknown",
      "promise",
      "void",
      "never",
      "map",
      "set"
    ]);
  });

  // node_modules/zod/v3/ZodError.js
  var ZodIssueCode, quotelessJson = (obj) => {
    const json = JSON.stringify(obj, null, 2);
    return json.replace(/"([^"]+)":/g, "$1:");
  }, ZodError;
  var init_ZodError = __esm(() => {
    init_util();
    ZodIssueCode = util.arrayToEnum([
      "invalid_type",
      "invalid_literal",
      "custom",
      "invalid_union",
      "invalid_union_discriminator",
      "invalid_enum_value",
      "unrecognized_keys",
      "invalid_arguments",
      "invalid_return_type",
      "invalid_date",
      "invalid_string",
      "too_small",
      "too_big",
      "invalid_intersection_types",
      "not_multiple_of",
      "not_finite"
    ]);
    ZodError = class ZodError extends Error {
      get errors() {
        return this.issues;
      }
      constructor(issues) {
        super();
        this.issues = [];
        this.addIssue = (sub) => {
          this.issues = [...this.issues, sub];
        };
        this.addIssues = (subs = []) => {
          this.issues = [...this.issues, ...subs];
        };
        const actualProto = new.target.prototype;
        if (Object.setPrototypeOf) {
          Object.setPrototypeOf(this, actualProto);
        } else {
          this.__proto__ = actualProto;
        }
        this.name = "ZodError";
        this.issues = issues;
      }
      format(_mapper) {
        const mapper = _mapper || function(issue) {
          return issue.message;
        };
        const fieldErrors = { _errors: [] };
        const processError = (error) => {
          for (const issue of error.issues) {
            if (issue.code === "invalid_union") {
              issue.unionErrors.map(processError);
            } else if (issue.code === "invalid_return_type") {
              processError(issue.returnTypeError);
            } else if (issue.code === "invalid_arguments") {
              processError(issue.argumentsError);
            } else if (issue.path.length === 0) {
              fieldErrors._errors.push(mapper(issue));
            } else {
              let curr = fieldErrors;
              let i = 0;
              while (i < issue.path.length) {
                const el = issue.path[i];
                const terminal = i === issue.path.length - 1;
                if (!terminal) {
                  curr[el] = curr[el] || { _errors: [] };
                } else {
                  curr[el] = curr[el] || { _errors: [] };
                  curr[el]._errors.push(mapper(issue));
                }
                curr = curr[el];
                i++;
              }
            }
          }
        };
        processError(this);
        return fieldErrors;
      }
      static assert(value) {
        if (!(value instanceof ZodError)) {
          throw new Error(`Not a ZodError: ${value}`);
        }
      }
      toString() {
        return this.message;
      }
      get message() {
        return JSON.stringify(this.issues, util.jsonStringifyReplacer, 2);
      }
      get isEmpty() {
        return this.issues.length === 0;
      }
      flatten(mapper = (issue) => issue.message) {
        const fieldErrors = {};
        const formErrors = [];
        for (const sub of this.issues) {
          if (sub.path.length > 0) {
            const firstEl = sub.path[0];
            fieldErrors[firstEl] = fieldErrors[firstEl] || [];
            fieldErrors[firstEl].push(mapper(sub));
          } else {
            formErrors.push(mapper(sub));
          }
        }
        return { formErrors, fieldErrors };
      }
      get formErrors() {
        return this.flatten();
      }
    };
    ZodError.create = (issues) => {
      const error = new ZodError(issues);
      return error;
    };
  });

  // node_modules/zod/v3/locales/en.js
  var errorMap = (issue, _ctx) => {
    let message;
    switch (issue.code) {
      case ZodIssueCode.invalid_type:
        if (issue.received === ZodParsedType.undefined) {
          message = "Required";
        } else {
          message = `Expected ${issue.expected}, received ${issue.received}`;
        }
        break;
      case ZodIssueCode.invalid_literal:
        message = `Invalid literal value, expected ${JSON.stringify(issue.expected, util.jsonStringifyReplacer)}`;
        break;
      case ZodIssueCode.unrecognized_keys:
        message = `Unrecognized key(s) in object: ${util.joinValues(issue.keys, ", ")}`;
        break;
      case ZodIssueCode.invalid_union:
        message = `Invalid input`;
        break;
      case ZodIssueCode.invalid_union_discriminator:
        message = `Invalid discriminator value. Expected ${util.joinValues(issue.options)}`;
        break;
      case ZodIssueCode.invalid_enum_value:
        message = `Invalid enum value. Expected ${util.joinValues(issue.options)}, received '${issue.received}'`;
        break;
      case ZodIssueCode.invalid_arguments:
        message = `Invalid function arguments`;
        break;
      case ZodIssueCode.invalid_return_type:
        message = `Invalid function return type`;
        break;
      case ZodIssueCode.invalid_date:
        message = `Invalid date`;
        break;
      case ZodIssueCode.invalid_string:
        if (typeof issue.validation === "object") {
          if ("includes" in issue.validation) {
            message = `Invalid input: must include "${issue.validation.includes}"`;
            if (typeof issue.validation.position === "number") {
              message = `${message} at one or more positions greater than or equal to ${issue.validation.position}`;
            }
          } else if ("startsWith" in issue.validation) {
            message = `Invalid input: must start with "${issue.validation.startsWith}"`;
          } else if ("endsWith" in issue.validation) {
            message = `Invalid input: must end with "${issue.validation.endsWith}"`;
          } else {
            util.assertNever(issue.validation);
          }
        } else if (issue.validation !== "regex") {
          message = `Invalid ${issue.validation}`;
        } else {
          message = "Invalid";
        }
        break;
      case ZodIssueCode.too_small:
        if (issue.type === "array")
          message = `Array must contain ${issue.exact ? "exactly" : issue.inclusive ? `at least` : `more than`} ${issue.minimum} element(s)`;
        else if (issue.type === "string")
          message = `String must contain ${issue.exact ? "exactly" : issue.inclusive ? `at least` : `over`} ${issue.minimum} character(s)`;
        else if (issue.type === "number")
          message = `Number must be ${issue.exact ? `exactly equal to ` : issue.inclusive ? `greater than or equal to ` : `greater than `}${issue.minimum}`;
        else if (issue.type === "bigint")
          message = `Number must be ${issue.exact ? `exactly equal to ` : issue.inclusive ? `greater than or equal to ` : `greater than `}${issue.minimum}`;
        else if (issue.type === "date")
          message = `Date must be ${issue.exact ? `exactly equal to ` : issue.inclusive ? `greater than or equal to ` : `greater than `}${new Date(Number(issue.minimum))}`;
        else
          message = "Invalid input";
        break;
      case ZodIssueCode.too_big:
        if (issue.type === "array")
          message = `Array must contain ${issue.exact ? `exactly` : issue.inclusive ? `at most` : `less than`} ${issue.maximum} element(s)`;
        else if (issue.type === "string")
          message = `String must contain ${issue.exact ? `exactly` : issue.inclusive ? `at most` : `under`} ${issue.maximum} character(s)`;
        else if (issue.type === "number")
          message = `Number must be ${issue.exact ? `exactly` : issue.inclusive ? `less than or equal to` : `less than`} ${issue.maximum}`;
        else if (issue.type === "bigint")
          message = `BigInt must be ${issue.exact ? `exactly` : issue.inclusive ? `less than or equal to` : `less than`} ${issue.maximum}`;
        else if (issue.type === "date")
          message = `Date must be ${issue.exact ? `exactly` : issue.inclusive ? `smaller than or equal to` : `smaller than`} ${new Date(Number(issue.maximum))}`;
        else
          message = "Invalid input";
        break;
      case ZodIssueCode.custom:
        message = `Invalid input`;
        break;
      case ZodIssueCode.invalid_intersection_types:
        message = `Intersection results could not be merged`;
        break;
      case ZodIssueCode.not_multiple_of:
        message = `Number must be a multiple of ${issue.multipleOf}`;
        break;
      case ZodIssueCode.not_finite:
        message = "Number must be finite";
        break;
      default:
        message = _ctx.defaultError;
        util.assertNever(issue);
    }
    return { message };
  }, en_default;
  var init_en = __esm(() => {
    init_ZodError();
    init_util();
    en_default = errorMap;
  });

  // node_modules/zod/v3/errors.js
  function setErrorMap(map) {
    overrideErrorMap = map;
  }
  function getErrorMap() {
    return overrideErrorMap;
  }
  var overrideErrorMap;
  var init_errors = __esm(() => {
    init_en();
    overrideErrorMap = en_default;
  });

  // node_modules/zod/v3/helpers/parseUtil.js
  function addIssueToContext(ctx, issueData) {
    const overrideMap = getErrorMap();
    const issue = makeIssue({
      issueData,
      data: ctx.data,
      path: ctx.path,
      errorMaps: [
        ctx.common.contextualErrorMap,
        ctx.schemaErrorMap,
        overrideMap,
        overrideMap === en_default ? undefined : en_default
      ].filter((x) => !!x)
    });
    ctx.common.issues.push(issue);
  }

  class ParseStatus {
    constructor() {
      this.value = "valid";
    }
    dirty() {
      if (this.value === "valid")
        this.value = "dirty";
    }
    abort() {
      if (this.value !== "aborted")
        this.value = "aborted";
    }
    static mergeArray(status, results) {
      const arrayValue = [];
      for (const s of results) {
        if (s.status === "aborted")
          return INVALID;
        if (s.status === "dirty")
          status.dirty();
        arrayValue.push(s.value);
      }
      return { status: status.value, value: arrayValue };
    }
    static async mergeObjectAsync(status, pairs) {
      const syncPairs = [];
      for (const pair of pairs) {
        const key = await pair.key;
        const value = await pair.value;
        syncPairs.push({
          key,
          value
        });
      }
      return ParseStatus.mergeObjectSync(status, syncPairs);
    }
    static mergeObjectSync(status, pairs) {
      const finalObject = {};
      for (const pair of pairs) {
        const { key, value } = pair;
        if (key.status === "aborted")
          return INVALID;
        if (value.status === "aborted")
          return INVALID;
        if (key.status === "dirty")
          status.dirty();
        if (value.status === "dirty")
          status.dirty();
        if (key.value !== "__proto__" && (typeof value.value !== "undefined" || pair.alwaysSet)) {
          finalObject[key.value] = value.value;
        }
      }
      return { status: status.value, value: finalObject };
    }
  }
  var makeIssue = (params) => {
    const { data, path, errorMaps, issueData } = params;
    const fullPath = [...path, ...issueData.path || []];
    const fullIssue = {
      ...issueData,
      path: fullPath
    };
    if (issueData.message !== undefined) {
      return {
        ...issueData,
        path: fullPath,
        message: issueData.message
      };
    }
    let errorMessage = "";
    const maps = errorMaps.filter((m) => !!m).slice().reverse();
    for (const map of maps) {
      errorMessage = map(fullIssue, { data, defaultError: errorMessage }).message;
    }
    return {
      ...issueData,
      path: fullPath,
      message: errorMessage
    };
  }, EMPTY_PATH, INVALID, DIRTY = (value) => ({ status: "dirty", value }), OK = (value) => ({ status: "valid", value }), isAborted = (x) => x.status === "aborted", isDirty = (x) => x.status === "dirty", isValid = (x) => x.status === "valid", isAsync = (x) => typeof Promise !== "undefined" && x instanceof Promise;
  var init_parseUtil = __esm(() => {
    init_errors();
    init_en();
    EMPTY_PATH = [];
    INVALID = Object.freeze({
      status: "aborted"
    });
  });

  // node_modules/zod/v3/helpers/typeAliases.js
  var init_typeAliases = () => {};

  // node_modules/zod/v3/helpers/errorUtil.js
  var errorUtil;
  var init_errorUtil = __esm(() => {
    (function(errorUtil2) {
      errorUtil2.errToObj = (message) => typeof message === "string" ? { message } : message || {};
      errorUtil2.toString = (message) => typeof message === "string" ? message : message?.message;
    })(errorUtil || (errorUtil = {}));
  });

  // node_modules/zod/v3/types.js
  class ParseInputLazyPath {
    constructor(parent, value, path, key) {
      this._cachedPath = [];
      this.parent = parent;
      this.data = value;
      this._path = path;
      this._key = key;
    }
    get path() {
      if (!this._cachedPath.length) {
        if (Array.isArray(this._key)) {
          this._cachedPath.push(...this._path, ...this._key);
        } else {
          this._cachedPath.push(...this._path, this._key);
        }
      }
      return this._cachedPath;
    }
  }
  function processCreateParams(params) {
    if (!params)
      return {};
    const { errorMap: errorMap2, invalid_type_error, required_error, description } = params;
    if (errorMap2 && (invalid_type_error || required_error)) {
      throw new Error(`Can't use "invalid_type_error" or "required_error" in conjunction with custom error map.`);
    }
    if (errorMap2)
      return { errorMap: errorMap2, description };
    const customMap = (iss, ctx) => {
      const { message } = params;
      if (iss.code === "invalid_enum_value") {
        return { message: message ?? ctx.defaultError };
      }
      if (typeof ctx.data === "undefined") {
        return { message: message ?? required_error ?? ctx.defaultError };
      }
      if (iss.code !== "invalid_type")
        return { message: ctx.defaultError };
      return { message: message ?? invalid_type_error ?? ctx.defaultError };
    };
    return { errorMap: customMap, description };
  }

  class ZodType {
    get description() {
      return this._def.description;
    }
    _getType(input) {
      return getParsedType(input.data);
    }
    _getOrReturnCtx(input, ctx) {
      return ctx || {
        common: input.parent.common,
        data: input.data,
        parsedType: getParsedType(input.data),
        schemaErrorMap: this._def.errorMap,
        path: input.path,
        parent: input.parent
      };
    }
    _processInputParams(input) {
      return {
        status: new ParseStatus,
        ctx: {
          common: input.parent.common,
          data: input.data,
          parsedType: getParsedType(input.data),
          schemaErrorMap: this._def.errorMap,
          path: input.path,
          parent: input.parent
        }
      };
    }
    _parseSync(input) {
      const result = this._parse(input);
      if (isAsync(result)) {
        throw new Error("Synchronous parse encountered promise.");
      }
      return result;
    }
    _parseAsync(input) {
      const result = this._parse(input);
      return Promise.resolve(result);
    }
    parse(data, params) {
      const result = this.safeParse(data, params);
      if (result.success)
        return result.data;
      throw result.error;
    }
    safeParse(data, params) {
      const ctx = {
        common: {
          issues: [],
          async: params?.async ?? false,
          contextualErrorMap: params?.errorMap
        },
        path: params?.path || [],
        schemaErrorMap: this._def.errorMap,
        parent: null,
        data,
        parsedType: getParsedType(data)
      };
      const result = this._parseSync({ data, path: ctx.path, parent: ctx });
      return handleResult(ctx, result);
    }
    "~validate"(data) {
      const ctx = {
        common: {
          issues: [],
          async: !!this["~standard"].async
        },
        path: [],
        schemaErrorMap: this._def.errorMap,
        parent: null,
        data,
        parsedType: getParsedType(data)
      };
      if (!this["~standard"].async) {
        try {
          const result = this._parseSync({ data, path: [], parent: ctx });
          return isValid(result) ? {
            value: result.value
          } : {
            issues: ctx.common.issues
          };
        } catch (err) {
          if (err?.message?.toLowerCase()?.includes("encountered")) {
            this["~standard"].async = true;
          }
          ctx.common = {
            issues: [],
            async: true
          };
        }
      }
      return this._parseAsync({ data, path: [], parent: ctx }).then((result) => isValid(result) ? {
        value: result.value
      } : {
        issues: ctx.common.issues
      });
    }
    async parseAsync(data, params) {
      const result = await this.safeParseAsync(data, params);
      if (result.success)
        return result.data;
      throw result.error;
    }
    async safeParseAsync(data, params) {
      const ctx = {
        common: {
          issues: [],
          contextualErrorMap: params?.errorMap,
          async: true
        },
        path: params?.path || [],
        schemaErrorMap: this._def.errorMap,
        parent: null,
        data,
        parsedType: getParsedType(data)
      };
      const maybeAsyncResult = this._parse({ data, path: ctx.path, parent: ctx });
      const result = await (isAsync(maybeAsyncResult) ? maybeAsyncResult : Promise.resolve(maybeAsyncResult));
      return handleResult(ctx, result);
    }
    refine(check, message) {
      const getIssueProperties = (val) => {
        if (typeof message === "string" || typeof message === "undefined") {
          return { message };
        } else if (typeof message === "function") {
          return message(val);
        } else {
          return message;
        }
      };
      return this._refinement((val, ctx) => {
        const result = check(val);
        const setError = () => ctx.addIssue({
          code: ZodIssueCode.custom,
          ...getIssueProperties(val)
        });
        if (typeof Promise !== "undefined" && result instanceof Promise) {
          return result.then((data) => {
            if (!data) {
              setError();
              return false;
            } else {
              return true;
            }
          });
        }
        if (!result) {
          setError();
          return false;
        } else {
          return true;
        }
      });
    }
    refinement(check, refinementData) {
      return this._refinement((val, ctx) => {
        if (!check(val)) {
          ctx.addIssue(typeof refinementData === "function" ? refinementData(val, ctx) : refinementData);
          return false;
        } else {
          return true;
        }
      });
    }
    _refinement(refinement) {
      return new ZodEffects({
        schema: this,
        typeName: ZodFirstPartyTypeKind.ZodEffects,
        effect: { type: "refinement", refinement }
      });
    }
    superRefine(refinement) {
      return this._refinement(refinement);
    }
    constructor(def) {
      this.spa = this.safeParseAsync;
      this._def = def;
      this.parse = this.parse.bind(this);
      this.safeParse = this.safeParse.bind(this);
      this.parseAsync = this.parseAsync.bind(this);
      this.safeParseAsync = this.safeParseAsync.bind(this);
      this.spa = this.spa.bind(this);
      this.refine = this.refine.bind(this);
      this.refinement = this.refinement.bind(this);
      this.superRefine = this.superRefine.bind(this);
      this.optional = this.optional.bind(this);
      this.nullable = this.nullable.bind(this);
      this.nullish = this.nullish.bind(this);
      this.array = this.array.bind(this);
      this.promise = this.promise.bind(this);
      this.or = this.or.bind(this);
      this.and = this.and.bind(this);
      this.transform = this.transform.bind(this);
      this.brand = this.brand.bind(this);
      this.default = this.default.bind(this);
      this.catch = this.catch.bind(this);
      this.describe = this.describe.bind(this);
      this.pipe = this.pipe.bind(this);
      this.readonly = this.readonly.bind(this);
      this.isNullable = this.isNullable.bind(this);
      this.isOptional = this.isOptional.bind(this);
      this["~standard"] = {
        version: 1,
        vendor: "zod",
        validate: (data) => this["~validate"](data)
      };
    }
    optional() {
      return ZodOptional.create(this, this._def);
    }
    nullable() {
      return ZodNullable.create(this, this._def);
    }
    nullish() {
      return this.nullable().optional();
    }
    array() {
      return ZodArray.create(this);
    }
    promise() {
      return ZodPromise.create(this, this._def);
    }
    or(option) {
      return ZodUnion.create([this, option], this._def);
    }
    and(incoming) {
      return ZodIntersection.create(this, incoming, this._def);
    }
    transform(transform) {
      return new ZodEffects({
        ...processCreateParams(this._def),
        schema: this,
        typeName: ZodFirstPartyTypeKind.ZodEffects,
        effect: { type: "transform", transform }
      });
    }
    default(def) {
      const defaultValueFunc = typeof def === "function" ? def : () => def;
      return new ZodDefault({
        ...processCreateParams(this._def),
        innerType: this,
        defaultValue: defaultValueFunc,
        typeName: ZodFirstPartyTypeKind.ZodDefault
      });
    }
    brand() {
      return new ZodBranded({
        typeName: ZodFirstPartyTypeKind.ZodBranded,
        type: this,
        ...processCreateParams(this._def)
      });
    }
    catch(def) {
      const catchValueFunc = typeof def === "function" ? def : () => def;
      return new ZodCatch({
        ...processCreateParams(this._def),
        innerType: this,
        catchValue: catchValueFunc,
        typeName: ZodFirstPartyTypeKind.ZodCatch
      });
    }
    describe(description) {
      const This = this.constructor;
      return new This({
        ...this._def,
        description
      });
    }
    pipe(target) {
      return ZodPipeline.create(this, target);
    }
    readonly() {
      return ZodReadonly.create(this);
    }
    isOptional() {
      return this.safeParse(undefined).success;
    }
    isNullable() {
      return this.safeParse(null).success;
    }
  }
  function timeRegexSource(args) {
    let secondsRegexSource = `[0-5]\\d`;
    if (args.precision) {
      secondsRegexSource = `${secondsRegexSource}\\.\\d{${args.precision}}`;
    } else if (args.precision == null) {
      secondsRegexSource = `${secondsRegexSource}(\\.\\d+)?`;
    }
    const secondsQuantifier = args.precision ? "+" : "?";
    return `([01]\\d|2[0-3]):[0-5]\\d(:${secondsRegexSource})${secondsQuantifier}`;
  }
  function timeRegex(args) {
    return new RegExp(`^${timeRegexSource(args)}$`);
  }
  function datetimeRegex(args) {
    let regex = `${dateRegexSource}T${timeRegexSource(args)}`;
    const opts = [];
    opts.push(args.local ? `Z?` : `Z`);
    if (args.offset)
      opts.push(`([+-]\\d{2}:?\\d{2})`);
    regex = `${regex}(${opts.join("|")})`;
    return new RegExp(`^${regex}$`);
  }
  function isValidIP(ip, version) {
    if ((version === "v4" || !version) && ipv4Regex.test(ip)) {
      return true;
    }
    if ((version === "v6" || !version) && ipv6Regex.test(ip)) {
      return true;
    }
    return false;
  }
  function isValidJWT(jwt, alg) {
    if (!jwtRegex.test(jwt))
      return false;
    try {
      const [header] = jwt.split(".");
      if (!header)
        return false;
      const base64 = header.replace(/-/g, "+").replace(/_/g, "/").padEnd(header.length + (4 - header.length % 4) % 4, "=");
      const decoded = JSON.parse(atob(base64));
      if (typeof decoded !== "object" || decoded === null)
        return false;
      if ("typ" in decoded && decoded?.typ !== "JWT")
        return false;
      if (!decoded.alg)
        return false;
      if (alg && decoded.alg !== alg)
        return false;
      return true;
    } catch {
      return false;
    }
  }
  function isValidCidr(ip, version) {
    if ((version === "v4" || !version) && ipv4CidrRegex.test(ip)) {
      return true;
    }
    if ((version === "v6" || !version) && ipv6CidrRegex.test(ip)) {
      return true;
    }
    return false;
  }
  function floatSafeRemainder(val, step) {
    const valDecCount = (val.toString().split(".")[1] || "").length;
    const stepDecCount = (step.toString().split(".")[1] || "").length;
    const decCount = valDecCount > stepDecCount ? valDecCount : stepDecCount;
    const valInt = Number.parseInt(val.toFixed(decCount).replace(".", ""));
    const stepInt = Number.parseInt(step.toFixed(decCount).replace(".", ""));
    return valInt % stepInt / 10 ** decCount;
  }
  function deepPartialify(schema) {
    if (schema instanceof ZodObject) {
      const newShape = {};
      for (const key in schema.shape) {
        const fieldSchema = schema.shape[key];
        newShape[key] = ZodOptional.create(deepPartialify(fieldSchema));
      }
      return new ZodObject({
        ...schema._def,
        shape: () => newShape
      });
    } else if (schema instanceof ZodArray) {
      return new ZodArray({
        ...schema._def,
        type: deepPartialify(schema.element)
      });
    } else if (schema instanceof ZodOptional) {
      return ZodOptional.create(deepPartialify(schema.unwrap()));
    } else if (schema instanceof ZodNullable) {
      return ZodNullable.create(deepPartialify(schema.unwrap()));
    } else if (schema instanceof ZodTuple) {
      return ZodTuple.create(schema.items.map((item) => deepPartialify(item)));
    } else {
      return schema;
    }
  }
  function mergeValues(a, b) {
    const aType = getParsedType(a);
    const bType = getParsedType(b);
    if (a === b) {
      return { valid: true, data: a };
    } else if (aType === ZodParsedType.object && bType === ZodParsedType.object) {
      const bKeys = util.objectKeys(b);
      const sharedKeys = util.objectKeys(a).filter((key) => bKeys.indexOf(key) !== -1);
      const newObj = { ...a, ...b };
      for (const key of sharedKeys) {
        const sharedValue = mergeValues(a[key], b[key]);
        if (!sharedValue.valid) {
          return { valid: false };
        }
        newObj[key] = sharedValue.data;
      }
      return { valid: true, data: newObj };
    } else if (aType === ZodParsedType.array && bType === ZodParsedType.array) {
      if (a.length !== b.length) {
        return { valid: false };
      }
      const newArray = [];
      for (let index = 0;index < a.length; index++) {
        const itemA = a[index];
        const itemB = b[index];
        const sharedValue = mergeValues(itemA, itemB);
        if (!sharedValue.valid) {
          return { valid: false };
        }
        newArray.push(sharedValue.data);
      }
      return { valid: true, data: newArray };
    } else if (aType === ZodParsedType.date && bType === ZodParsedType.date && +a === +b) {
      return { valid: true, data: a };
    } else {
      return { valid: false };
    }
  }
  function createZodEnum(values, params) {
    return new ZodEnum({
      values,
      typeName: ZodFirstPartyTypeKind.ZodEnum,
      ...processCreateParams(params)
    });
  }
  function cleanParams(params, data) {
    const p = typeof params === "function" ? params(data) : typeof params === "string" ? { message: params } : params;
    const p2 = typeof p === "string" ? { message: p } : p;
    return p2;
  }
  function custom(check, _params = {}, fatal) {
    if (check)
      return ZodAny.create().superRefine((data, ctx) => {
        const r = check(data);
        if (r instanceof Promise) {
          return r.then((r2) => {
            if (!r2) {
              const params = cleanParams(_params, data);
              const _fatal = params.fatal ?? fatal ?? true;
              ctx.addIssue({ code: "custom", ...params, fatal: _fatal });
            }
          });
        }
        if (!r) {
          const params = cleanParams(_params, data);
          const _fatal = params.fatal ?? fatal ?? true;
          ctx.addIssue({ code: "custom", ...params, fatal: _fatal });
        }
        return;
      });
    return ZodAny.create();
  }
  var handleResult = (ctx, result) => {
    if (isValid(result)) {
      return { success: true, data: result.value };
    } else {
      if (!ctx.common.issues.length) {
        throw new Error("Validation failed but no issues detected.");
      }
      return {
        success: false,
        get error() {
          if (this._error)
            return this._error;
          const error = new ZodError(ctx.common.issues);
          this._error = error;
          return this._error;
        }
      };
    }
  }, cuidRegex, cuid2Regex, ulidRegex, uuidRegex, nanoidRegex, jwtRegex, durationRegex, emailRegex, _emojiRegex = `^(\\p{Extended_Pictographic}|\\p{Emoji_Component})+$`, emojiRegex, ipv4Regex, ipv4CidrRegex, ipv6Regex, ipv6CidrRegex, base64Regex, base64urlRegex, dateRegexSource = `((\\d\\d[2468][048]|\\d\\d[13579][26]|\\d\\d0[48]|[02468][048]00|[13579][26]00)-02-29|\\d{4}-((0[13578]|1[02])-(0[1-9]|[12]\\d|3[01])|(0[469]|11)-(0[1-9]|[12]\\d|30)|(02)-(0[1-9]|1\\d|2[0-8])))`, dateRegex, ZodString, ZodNumber, ZodBigInt, ZodBoolean, ZodDate, ZodSymbol, ZodUndefined, ZodNull, ZodAny, ZodUnknown, ZodNever, ZodVoid, ZodArray, ZodObject, ZodUnion, getDiscriminator = (type) => {
    if (type instanceof ZodLazy) {
      return getDiscriminator(type.schema);
    } else if (type instanceof ZodEffects) {
      return getDiscriminator(type.innerType());
    } else if (type instanceof ZodLiteral) {
      return [type.value];
    } else if (type instanceof ZodEnum) {
      return type.options;
    } else if (type instanceof ZodNativeEnum) {
      return util.objectValues(type.enum);
    } else if (type instanceof ZodDefault) {
      return getDiscriminator(type._def.innerType);
    } else if (type instanceof ZodUndefined) {
      return [undefined];
    } else if (type instanceof ZodNull) {
      return [null];
    } else if (type instanceof ZodOptional) {
      return [undefined, ...getDiscriminator(type.unwrap())];
    } else if (type instanceof ZodNullable) {
      return [null, ...getDiscriminator(type.unwrap())];
    } else if (type instanceof ZodBranded) {
      return getDiscriminator(type.unwrap());
    } else if (type instanceof ZodReadonly) {
      return getDiscriminator(type.unwrap());
    } else if (type instanceof ZodCatch) {
      return getDiscriminator(type._def.innerType);
    } else {
      return [];
    }
  }, ZodDiscriminatedUnion, ZodIntersection, ZodTuple, ZodRecord, ZodMap, ZodSet, ZodFunction, ZodLazy, ZodLiteral, ZodEnum, ZodNativeEnum, ZodPromise, ZodEffects, ZodOptional, ZodNullable, ZodDefault, ZodCatch, ZodNaN, BRAND, ZodBranded, ZodPipeline, ZodReadonly, late, ZodFirstPartyTypeKind, instanceOfType = (cls, params = {
    message: `Input not instance of ${cls.name}`
  }) => custom((data) => data instanceof cls, params), stringType, numberType, nanType, bigIntType, booleanType, dateType, symbolType, undefinedType, nullType, anyType, unknownType, neverType, voidType, arrayType, objectType, strictObjectType, unionType, discriminatedUnionType, intersectionType, tupleType, recordType, mapType, setType, functionType, lazyType, literalType, enumType, nativeEnumType, promiseType, effectsType, optionalType, nullableType, preprocessType, pipelineType, ostring = () => stringType().optional(), onumber = () => numberType().optional(), oboolean = () => booleanType().optional(), coerce, NEVER;
  var init_types = __esm(() => {
    init_ZodError();
    init_errors();
    init_errorUtil();
    init_parseUtil();
    init_util();
    cuidRegex = /^c[^\s-]{8,}$/i;
    cuid2Regex = /^[0-9a-z]+$/;
    ulidRegex = /^[0-9A-HJKMNP-TV-Z]{26}$/i;
    uuidRegex = /^[0-9a-fA-F]{8}\b-[0-9a-fA-F]{4}\b-[0-9a-fA-F]{4}\b-[0-9a-fA-F]{4}\b-[0-9a-fA-F]{12}$/i;
    nanoidRegex = /^[a-z0-9_-]{21}$/i;
    jwtRegex = /^[A-Za-z0-9-_]+\.[A-Za-z0-9-_]+\.[A-Za-z0-9-_]*$/;
    durationRegex = /^[-+]?P(?!$)(?:(?:[-+]?\d+Y)|(?:[-+]?\d+[.,]\d+Y$))?(?:(?:[-+]?\d+M)|(?:[-+]?\d+[.,]\d+M$))?(?:(?:[-+]?\d+W)|(?:[-+]?\d+[.,]\d+W$))?(?:(?:[-+]?\d+D)|(?:[-+]?\d+[.,]\d+D$))?(?:T(?=[\d+-])(?:(?:[-+]?\d+H)|(?:[-+]?\d+[.,]\d+H$))?(?:(?:[-+]?\d+M)|(?:[-+]?\d+[.,]\d+M$))?(?:[-+]?\d+(?:[.,]\d+)?S)?)??$/;
    emailRegex = /^(?!\.)(?!.*\.\.)([A-Z0-9_'+\-\.]*)[A-Z0-9_+-]@([A-Z0-9][A-Z0-9\-]*\.)+[A-Z]{2,}$/i;
    ipv4Regex = /^(?:(?:25[0-5]|2[0-4][0-9]|1[0-9][0-9]|[1-9][0-9]|[0-9])\.){3}(?:25[0-5]|2[0-4][0-9]|1[0-9][0-9]|[1-9][0-9]|[0-9])$/;
    ipv4CidrRegex = /^(?:(?:25[0-5]|2[0-4][0-9]|1[0-9][0-9]|[1-9][0-9]|[0-9])\.){3}(?:25[0-5]|2[0-4][0-9]|1[0-9][0-9]|[1-9][0-9]|[0-9])\/(3[0-2]|[12]?[0-9])$/;
    ipv6Regex = /^(([0-9a-fA-F]{1,4}:){7,7}[0-9a-fA-F]{1,4}|([0-9a-fA-F]{1,4}:){1,7}:|([0-9a-fA-F]{1,4}:){1,6}:[0-9a-fA-F]{1,4}|([0-9a-fA-F]{1,4}:){1,5}(:[0-9a-fA-F]{1,4}){1,2}|([0-9a-fA-F]{1,4}:){1,4}(:[0-9a-fA-F]{1,4}){1,3}|([0-9a-fA-F]{1,4}:){1,3}(:[0-9a-fA-F]{1,4}){1,4}|([0-9a-fA-F]{1,4}:){1,2}(:[0-9a-fA-F]{1,4}){1,5}|[0-9a-fA-F]{1,4}:((:[0-9a-fA-F]{1,4}){1,6})|:((:[0-9a-fA-F]{1,4}){1,7}|:)|fe80:(:[0-9a-fA-F]{0,4}){0,4}%[0-9a-zA-Z]{1,}|::(ffff(:0{1,4}){0,1}:){0,1}((25[0-5]|(2[0-4]|1{0,1}[0-9]){0,1}[0-9])\.){3,3}(25[0-5]|(2[0-4]|1{0,1}[0-9]){0,1}[0-9])|([0-9a-fA-F]{1,4}:){1,4}:((25[0-5]|(2[0-4]|1{0,1}[0-9]){0,1}[0-9])\.){3,3}(25[0-5]|(2[0-4]|1{0,1}[0-9]){0,1}[0-9]))$/;
    ipv6CidrRegex = /^(([0-9a-fA-F]{1,4}:){7,7}[0-9a-fA-F]{1,4}|([0-9a-fA-F]{1,4}:){1,7}:|([0-9a-fA-F]{1,4}:){1,6}:[0-9a-fA-F]{1,4}|([0-9a-fA-F]{1,4}:){1,5}(:[0-9a-fA-F]{1,4}){1,2}|([0-9a-fA-F]{1,4}:){1,4}(:[0-9a-fA-F]{1,4}){1,3}|([0-9a-fA-F]{1,4}:){1,3}(:[0-9a-fA-F]{1,4}){1,4}|([0-9a-fA-F]{1,4}:){1,2}(:[0-9a-fA-F]{1,4}){1,5}|[0-9a-fA-F]{1,4}:((:[0-9a-fA-F]{1,4}){1,6})|:((:[0-9a-fA-F]{1,4}){1,7}|:)|fe80:(:[0-9a-fA-F]{0,4}){0,4}%[0-9a-zA-Z]{1,}|::(ffff(:0{1,4}){0,1}:){0,1}((25[0-5]|(2[0-4]|1{0,1}[0-9]){0,1}[0-9])\.){3,3}(25[0-5]|(2[0-4]|1{0,1}[0-9]){0,1}[0-9])|([0-9a-fA-F]{1,4}:){1,4}:((25[0-5]|(2[0-4]|1{0,1}[0-9]){0,1}[0-9])\.){3,3}(25[0-5]|(2[0-4]|1{0,1}[0-9]){0,1}[0-9]))\/(12[0-8]|1[01][0-9]|[1-9]?[0-9])$/;
    base64Regex = /^([0-9a-zA-Z+/]{4})*(([0-9a-zA-Z+/]{2}==)|([0-9a-zA-Z+/]{3}=))?$/;
    base64urlRegex = /^([0-9a-zA-Z-_]{4})*(([0-9a-zA-Z-_]{2}(==)?)|([0-9a-zA-Z-_]{3}(=)?))?$/;
    dateRegex = new RegExp(`^${dateRegexSource}$`);
    ZodString = class ZodString extends ZodType {
      _parse(input) {
        if (this._def.coerce) {
          input.data = String(input.data);
        }
        const parsedType = this._getType(input);
        if (parsedType !== ZodParsedType.string) {
          const ctx2 = this._getOrReturnCtx(input);
          addIssueToContext(ctx2, {
            code: ZodIssueCode.invalid_type,
            expected: ZodParsedType.string,
            received: ctx2.parsedType
          });
          return INVALID;
        }
        const status = new ParseStatus;
        let ctx = undefined;
        for (const check of this._def.checks) {
          if (check.kind === "min") {
            if (input.data.length < check.value) {
              ctx = this._getOrReturnCtx(input, ctx);
              addIssueToContext(ctx, {
                code: ZodIssueCode.too_small,
                minimum: check.value,
                type: "string",
                inclusive: true,
                exact: false,
                message: check.message
              });
              status.dirty();
            }
          } else if (check.kind === "max") {
            if (input.data.length > check.value) {
              ctx = this._getOrReturnCtx(input, ctx);
              addIssueToContext(ctx, {
                code: ZodIssueCode.too_big,
                maximum: check.value,
                type: "string",
                inclusive: true,
                exact: false,
                message: check.message
              });
              status.dirty();
            }
          } else if (check.kind === "length") {
            const tooBig = input.data.length > check.value;
            const tooSmall = input.data.length < check.value;
            if (tooBig || tooSmall) {
              ctx = this._getOrReturnCtx(input, ctx);
              if (tooBig) {
                addIssueToContext(ctx, {
                  code: ZodIssueCode.too_big,
                  maximum: check.value,
                  type: "string",
                  inclusive: true,
                  exact: true,
                  message: check.message
                });
              } else if (tooSmall) {
                addIssueToContext(ctx, {
                  code: ZodIssueCode.too_small,
                  minimum: check.value,
                  type: "string",
                  inclusive: true,
                  exact: true,
                  message: check.message
                });
              }
              status.dirty();
            }
          } else if (check.kind === "email") {
            if (!emailRegex.test(input.data)) {
              ctx = this._getOrReturnCtx(input, ctx);
              addIssueToContext(ctx, {
                validation: "email",
                code: ZodIssueCode.invalid_string,
                message: check.message
              });
              status.dirty();
            }
          } else if (check.kind === "emoji") {
            if (!emojiRegex) {
              emojiRegex = new RegExp(_emojiRegex, "u");
            }
            if (!emojiRegex.test(input.data)) {
              ctx = this._getOrReturnCtx(input, ctx);
              addIssueToContext(ctx, {
                validation: "emoji",
                code: ZodIssueCode.invalid_string,
                message: check.message
              });
              status.dirty();
            }
          } else if (check.kind === "uuid") {
            if (!uuidRegex.test(input.data)) {
              ctx = this._getOrReturnCtx(input, ctx);
              addIssueToContext(ctx, {
                validation: "uuid",
                code: ZodIssueCode.invalid_string,
                message: check.message
              });
              status.dirty();
            }
          } else if (check.kind === "nanoid") {
            if (!nanoidRegex.test(input.data)) {
              ctx = this._getOrReturnCtx(input, ctx);
              addIssueToContext(ctx, {
                validation: "nanoid",
                code: ZodIssueCode.invalid_string,
                message: check.message
              });
              status.dirty();
            }
          } else if (check.kind === "cuid") {
            if (!cuidRegex.test(input.data)) {
              ctx = this._getOrReturnCtx(input, ctx);
              addIssueToContext(ctx, {
                validation: "cuid",
                code: ZodIssueCode.invalid_string,
                message: check.message
              });
              status.dirty();
            }
          } else if (check.kind === "cuid2") {
            if (!cuid2Regex.test(input.data)) {
              ctx = this._getOrReturnCtx(input, ctx);
              addIssueToContext(ctx, {
                validation: "cuid2",
                code: ZodIssueCode.invalid_string,
                message: check.message
              });
              status.dirty();
            }
          } else if (check.kind === "ulid") {
            if (!ulidRegex.test(input.data)) {
              ctx = this._getOrReturnCtx(input, ctx);
              addIssueToContext(ctx, {
                validation: "ulid",
                code: ZodIssueCode.invalid_string,
                message: check.message
              });
              status.dirty();
            }
          } else if (check.kind === "url") {
            try {
              new URL(input.data);
            } catch {
              ctx = this._getOrReturnCtx(input, ctx);
              addIssueToContext(ctx, {
                validation: "url",
                code: ZodIssueCode.invalid_string,
                message: check.message
              });
              status.dirty();
            }
          } else if (check.kind === "regex") {
            check.regex.lastIndex = 0;
            const testResult = check.regex.test(input.data);
            if (!testResult) {
              ctx = this._getOrReturnCtx(input, ctx);
              addIssueToContext(ctx, {
                validation: "regex",
                code: ZodIssueCode.invalid_string,
                message: check.message
              });
              status.dirty();
            }
          } else if (check.kind === "trim") {
            input.data = input.data.trim();
          } else if (check.kind === "includes") {
            if (!input.data.includes(check.value, check.position)) {
              ctx = this._getOrReturnCtx(input, ctx);
              addIssueToContext(ctx, {
                code: ZodIssueCode.invalid_string,
                validation: { includes: check.value, position: check.position },
                message: check.message
              });
              status.dirty();
            }
          } else if (check.kind === "toLowerCase") {
            input.data = input.data.toLowerCase();
          } else if (check.kind === "toUpperCase") {
            input.data = input.data.toUpperCase();
          } else if (check.kind === "startsWith") {
            if (!input.data.startsWith(check.value)) {
              ctx = this._getOrReturnCtx(input, ctx);
              addIssueToContext(ctx, {
                code: ZodIssueCode.invalid_string,
                validation: { startsWith: check.value },
                message: check.message
              });
              status.dirty();
            }
          } else if (check.kind === "endsWith") {
            if (!input.data.endsWith(check.value)) {
              ctx = this._getOrReturnCtx(input, ctx);
              addIssueToContext(ctx, {
                code: ZodIssueCode.invalid_string,
                validation: { endsWith: check.value },
                message: check.message
              });
              status.dirty();
            }
          } else if (check.kind === "datetime") {
            const regex = datetimeRegex(check);
            if (!regex.test(input.data)) {
              ctx = this._getOrReturnCtx(input, ctx);
              addIssueToContext(ctx, {
                code: ZodIssueCode.invalid_string,
                validation: "datetime",
                message: check.message
              });
              status.dirty();
            }
          } else if (check.kind === "date") {
            const regex = dateRegex;
            if (!regex.test(input.data)) {
              ctx = this._getOrReturnCtx(input, ctx);
              addIssueToContext(ctx, {
                code: ZodIssueCode.invalid_string,
                validation: "date",
                message: check.message
              });
              status.dirty();
            }
          } else if (check.kind === "time") {
            const regex = timeRegex(check);
            if (!regex.test(input.data)) {
              ctx = this._getOrReturnCtx(input, ctx);
              addIssueToContext(ctx, {
                code: ZodIssueCode.invalid_string,
                validation: "time",
                message: check.message
              });
              status.dirty();
            }
          } else if (check.kind === "duration") {
            if (!durationRegex.test(input.data)) {
              ctx = this._getOrReturnCtx(input, ctx);
              addIssueToContext(ctx, {
                validation: "duration",
                code: ZodIssueCode.invalid_string,
                message: check.message
              });
              status.dirty();
            }
          } else if (check.kind === "ip") {
            if (!isValidIP(input.data, check.version)) {
              ctx = this._getOrReturnCtx(input, ctx);
              addIssueToContext(ctx, {
                validation: "ip",
                code: ZodIssueCode.invalid_string,
                message: check.message
              });
              status.dirty();
            }
          } else if (check.kind === "jwt") {
            if (!isValidJWT(input.data, check.alg)) {
              ctx = this._getOrReturnCtx(input, ctx);
              addIssueToContext(ctx, {
                validation: "jwt",
                code: ZodIssueCode.invalid_string,
                message: check.message
              });
              status.dirty();
            }
          } else if (check.kind === "cidr") {
            if (!isValidCidr(input.data, check.version)) {
              ctx = this._getOrReturnCtx(input, ctx);
              addIssueToContext(ctx, {
                validation: "cidr",
                code: ZodIssueCode.invalid_string,
                message: check.message
              });
              status.dirty();
            }
          } else if (check.kind === "base64") {
            if (!base64Regex.test(input.data)) {
              ctx = this._getOrReturnCtx(input, ctx);
              addIssueToContext(ctx, {
                validation: "base64",
                code: ZodIssueCode.invalid_string,
                message: check.message
              });
              status.dirty();
            }
          } else if (check.kind === "base64url") {
            if (!base64urlRegex.test(input.data)) {
              ctx = this._getOrReturnCtx(input, ctx);
              addIssueToContext(ctx, {
                validation: "base64url",
                code: ZodIssueCode.invalid_string,
                message: check.message
              });
              status.dirty();
            }
          } else {
            util.assertNever(check);
          }
        }
        return { status: status.value, value: input.data };
      }
      _regex(regex, validation, message) {
        return this.refinement((data) => regex.test(data), {
          validation,
          code: ZodIssueCode.invalid_string,
          ...errorUtil.errToObj(message)
        });
      }
      _addCheck(check) {
        return new ZodString({
          ...this._def,
          checks: [...this._def.checks, check]
        });
      }
      email(message) {
        return this._addCheck({ kind: "email", ...errorUtil.errToObj(message) });
      }
      url(message) {
        return this._addCheck({ kind: "url", ...errorUtil.errToObj(message) });
      }
      emoji(message) {
        return this._addCheck({ kind: "emoji", ...errorUtil.errToObj(message) });
      }
      uuid(message) {
        return this._addCheck({ kind: "uuid", ...errorUtil.errToObj(message) });
      }
      nanoid(message) {
        return this._addCheck({ kind: "nanoid", ...errorUtil.errToObj(message) });
      }
      cuid(message) {
        return this._addCheck({ kind: "cuid", ...errorUtil.errToObj(message) });
      }
      cuid2(message) {
        return this._addCheck({ kind: "cuid2", ...errorUtil.errToObj(message) });
      }
      ulid(message) {
        return this._addCheck({ kind: "ulid", ...errorUtil.errToObj(message) });
      }
      base64(message) {
        return this._addCheck({ kind: "base64", ...errorUtil.errToObj(message) });
      }
      base64url(message) {
        return this._addCheck({
          kind: "base64url",
          ...errorUtil.errToObj(message)
        });
      }
      jwt(options) {
        return this._addCheck({ kind: "jwt", ...errorUtil.errToObj(options) });
      }
      ip(options) {
        return this._addCheck({ kind: "ip", ...errorUtil.errToObj(options) });
      }
      cidr(options) {
        return this._addCheck({ kind: "cidr", ...errorUtil.errToObj(options) });
      }
      datetime(options) {
        if (typeof options === "string") {
          return this._addCheck({
            kind: "datetime",
            precision: null,
            offset: false,
            local: false,
            message: options
          });
        }
        return this._addCheck({
          kind: "datetime",
          precision: typeof options?.precision === "undefined" ? null : options?.precision,
          offset: options?.offset ?? false,
          local: options?.local ?? false,
          ...errorUtil.errToObj(options?.message)
        });
      }
      date(message) {
        return this._addCheck({ kind: "date", message });
      }
      time(options) {
        if (typeof options === "string") {
          return this._addCheck({
            kind: "time",
            precision: null,
            message: options
          });
        }
        return this._addCheck({
          kind: "time",
          precision: typeof options?.precision === "undefined" ? null : options?.precision,
          ...errorUtil.errToObj(options?.message)
        });
      }
      duration(message) {
        return this._addCheck({ kind: "duration", ...errorUtil.errToObj(message) });
      }
      regex(regex, message) {
        return this._addCheck({
          kind: "regex",
          regex,
          ...errorUtil.errToObj(message)
        });
      }
      includes(value, options) {
        return this._addCheck({
          kind: "includes",
          value,
          position: options?.position,
          ...errorUtil.errToObj(options?.message)
        });
      }
      startsWith(value, message) {
        return this._addCheck({
          kind: "startsWith",
          value,
          ...errorUtil.errToObj(message)
        });
      }
      endsWith(value, message) {
        return this._addCheck({
          kind: "endsWith",
          value,
          ...errorUtil.errToObj(message)
        });
      }
      min(minLength, message) {
        return this._addCheck({
          kind: "min",
          value: minLength,
          ...errorUtil.errToObj(message)
        });
      }
      max(maxLength, message) {
        return this._addCheck({
          kind: "max",
          value: maxLength,
          ...errorUtil.errToObj(message)
        });
      }
      length(len, message) {
        return this._addCheck({
          kind: "length",
          value: len,
          ...errorUtil.errToObj(message)
        });
      }
      nonempty(message) {
        return this.min(1, errorUtil.errToObj(message));
      }
      trim() {
        return new ZodString({
          ...this._def,
          checks: [...this._def.checks, { kind: "trim" }]
        });
      }
      toLowerCase() {
        return new ZodString({
          ...this._def,
          checks: [...this._def.checks, { kind: "toLowerCase" }]
        });
      }
      toUpperCase() {
        return new ZodString({
          ...this._def,
          checks: [...this._def.checks, { kind: "toUpperCase" }]
        });
      }
      get isDatetime() {
        return !!this._def.checks.find((ch) => ch.kind === "datetime");
      }
      get isDate() {
        return !!this._def.checks.find((ch) => ch.kind === "date");
      }
      get isTime() {
        return !!this._def.checks.find((ch) => ch.kind === "time");
      }
      get isDuration() {
        return !!this._def.checks.find((ch) => ch.kind === "duration");
      }
      get isEmail() {
        return !!this._def.checks.find((ch) => ch.kind === "email");
      }
      get isURL() {
        return !!this._def.checks.find((ch) => ch.kind === "url");
      }
      get isEmoji() {
        return !!this._def.checks.find((ch) => ch.kind === "emoji");
      }
      get isUUID() {
        return !!this._def.checks.find((ch) => ch.kind === "uuid");
      }
      get isNANOID() {
        return !!this._def.checks.find((ch) => ch.kind === "nanoid");
      }
      get isCUID() {
        return !!this._def.checks.find((ch) => ch.kind === "cuid");
      }
      get isCUID2() {
        return !!this._def.checks.find((ch) => ch.kind === "cuid2");
      }
      get isULID() {
        return !!this._def.checks.find((ch) => ch.kind === "ulid");
      }
      get isIP() {
        return !!this._def.checks.find((ch) => ch.kind === "ip");
      }
      get isCIDR() {
        return !!this._def.checks.find((ch) => ch.kind === "cidr");
      }
      get isBase64() {
        return !!this._def.checks.find((ch) => ch.kind === "base64");
      }
      get isBase64url() {
        return !!this._def.checks.find((ch) => ch.kind === "base64url");
      }
      get minLength() {
        let min = null;
        for (const ch of this._def.checks) {
          if (ch.kind === "min") {
            if (min === null || ch.value > min)
              min = ch.value;
          }
        }
        return min;
      }
      get maxLength() {
        let max = null;
        for (const ch of this._def.checks) {
          if (ch.kind === "max") {
            if (max === null || ch.value < max)
              max = ch.value;
          }
        }
        return max;
      }
    };
    ZodString.create = (params) => {
      return new ZodString({
        checks: [],
        typeName: ZodFirstPartyTypeKind.ZodString,
        coerce: params?.coerce ?? false,
        ...processCreateParams(params)
      });
    };
    ZodNumber = class ZodNumber extends ZodType {
      constructor() {
        super(...arguments);
        this.min = this.gte;
        this.max = this.lte;
        this.step = this.multipleOf;
      }
      _parse(input) {
        if (this._def.coerce) {
          input.data = Number(input.data);
        }
        const parsedType = this._getType(input);
        if (parsedType !== ZodParsedType.number) {
          const ctx2 = this._getOrReturnCtx(input);
          addIssueToContext(ctx2, {
            code: ZodIssueCode.invalid_type,
            expected: ZodParsedType.number,
            received: ctx2.parsedType
          });
          return INVALID;
        }
        let ctx = undefined;
        const status = new ParseStatus;
        for (const check of this._def.checks) {
          if (check.kind === "int") {
            if (!util.isInteger(input.data)) {
              ctx = this._getOrReturnCtx(input, ctx);
              addIssueToContext(ctx, {
                code: ZodIssueCode.invalid_type,
                expected: "integer",
                received: "float",
                message: check.message
              });
              status.dirty();
            }
          } else if (check.kind === "min") {
            const tooSmall = check.inclusive ? input.data < check.value : input.data <= check.value;
            if (tooSmall) {
              ctx = this._getOrReturnCtx(input, ctx);
              addIssueToContext(ctx, {
                code: ZodIssueCode.too_small,
                minimum: check.value,
                type: "number",
                inclusive: check.inclusive,
                exact: false,
                message: check.message
              });
              status.dirty();
            }
          } else if (check.kind === "max") {
            const tooBig = check.inclusive ? input.data > check.value : input.data >= check.value;
            if (tooBig) {
              ctx = this._getOrReturnCtx(input, ctx);
              addIssueToContext(ctx, {
                code: ZodIssueCode.too_big,
                maximum: check.value,
                type: "number",
                inclusive: check.inclusive,
                exact: false,
                message: check.message
              });
              status.dirty();
            }
          } else if (check.kind === "multipleOf") {
            if (floatSafeRemainder(input.data, check.value) !== 0) {
              ctx = this._getOrReturnCtx(input, ctx);
              addIssueToContext(ctx, {
                code: ZodIssueCode.not_multiple_of,
                multipleOf: check.value,
                message: check.message
              });
              status.dirty();
            }
          } else if (check.kind === "finite") {
            if (!Number.isFinite(input.data)) {
              ctx = this._getOrReturnCtx(input, ctx);
              addIssueToContext(ctx, {
                code: ZodIssueCode.not_finite,
                message: check.message
              });
              status.dirty();
            }
          } else {
            util.assertNever(check);
          }
        }
        return { status: status.value, value: input.data };
      }
      gte(value, message) {
        return this.setLimit("min", value, true, errorUtil.toString(message));
      }
      gt(value, message) {
        return this.setLimit("min", value, false, errorUtil.toString(message));
      }
      lte(value, message) {
        return this.setLimit("max", value, true, errorUtil.toString(message));
      }
      lt(value, message) {
        return this.setLimit("max", value, false, errorUtil.toString(message));
      }
      setLimit(kind, value, inclusive, message) {
        return new ZodNumber({
          ...this._def,
          checks: [
            ...this._def.checks,
            {
              kind,
              value,
              inclusive,
              message: errorUtil.toString(message)
            }
          ]
        });
      }
      _addCheck(check) {
        return new ZodNumber({
          ...this._def,
          checks: [...this._def.checks, check]
        });
      }
      int(message) {
        return this._addCheck({
          kind: "int",
          message: errorUtil.toString(message)
        });
      }
      positive(message) {
        return this._addCheck({
          kind: "min",
          value: 0,
          inclusive: false,
          message: errorUtil.toString(message)
        });
      }
      negative(message) {
        return this._addCheck({
          kind: "max",
          value: 0,
          inclusive: false,
          message: errorUtil.toString(message)
        });
      }
      nonpositive(message) {
        return this._addCheck({
          kind: "max",
          value: 0,
          inclusive: true,
          message: errorUtil.toString(message)
        });
      }
      nonnegative(message) {
        return this._addCheck({
          kind: "min",
          value: 0,
          inclusive: true,
          message: errorUtil.toString(message)
        });
      }
      multipleOf(value, message) {
        return this._addCheck({
          kind: "multipleOf",
          value,
          message: errorUtil.toString(message)
        });
      }
      finite(message) {
        return this._addCheck({
          kind: "finite",
          message: errorUtil.toString(message)
        });
      }
      safe(message) {
        return this._addCheck({
          kind: "min",
          inclusive: true,
          value: Number.MIN_SAFE_INTEGER,
          message: errorUtil.toString(message)
        })._addCheck({
          kind: "max",
          inclusive: true,
          value: Number.MAX_SAFE_INTEGER,
          message: errorUtil.toString(message)
        });
      }
      get minValue() {
        let min = null;
        for (const ch of this._def.checks) {
          if (ch.kind === "min") {
            if (min === null || ch.value > min)
              min = ch.value;
          }
        }
        return min;
      }
      get maxValue() {
        let max = null;
        for (const ch of this._def.checks) {
          if (ch.kind === "max") {
            if (max === null || ch.value < max)
              max = ch.value;
          }
        }
        return max;
      }
      get isInt() {
        return !!this._def.checks.find((ch) => ch.kind === "int" || ch.kind === "multipleOf" && util.isInteger(ch.value));
      }
      get isFinite() {
        let max = null;
        let min = null;
        for (const ch of this._def.checks) {
          if (ch.kind === "finite" || ch.kind === "int" || ch.kind === "multipleOf") {
            return true;
          } else if (ch.kind === "min") {
            if (min === null || ch.value > min)
              min = ch.value;
          } else if (ch.kind === "max") {
            if (max === null || ch.value < max)
              max = ch.value;
          }
        }
        return Number.isFinite(min) && Number.isFinite(max);
      }
    };
    ZodNumber.create = (params) => {
      return new ZodNumber({
        checks: [],
        typeName: ZodFirstPartyTypeKind.ZodNumber,
        coerce: params?.coerce || false,
        ...processCreateParams(params)
      });
    };
    ZodBigInt = class ZodBigInt extends ZodType {
      constructor() {
        super(...arguments);
        this.min = this.gte;
        this.max = this.lte;
      }
      _parse(input) {
        if (this._def.coerce) {
          try {
            input.data = BigInt(input.data);
          } catch {
            return this._getInvalidInput(input);
          }
        }
        const parsedType = this._getType(input);
        if (parsedType !== ZodParsedType.bigint) {
          return this._getInvalidInput(input);
        }
        let ctx = undefined;
        const status = new ParseStatus;
        for (const check of this._def.checks) {
          if (check.kind === "min") {
            const tooSmall = check.inclusive ? input.data < check.value : input.data <= check.value;
            if (tooSmall) {
              ctx = this._getOrReturnCtx(input, ctx);
              addIssueToContext(ctx, {
                code: ZodIssueCode.too_small,
                type: "bigint",
                minimum: check.value,
                inclusive: check.inclusive,
                message: check.message
              });
              status.dirty();
            }
          } else if (check.kind === "max") {
            const tooBig = check.inclusive ? input.data > check.value : input.data >= check.value;
            if (tooBig) {
              ctx = this._getOrReturnCtx(input, ctx);
              addIssueToContext(ctx, {
                code: ZodIssueCode.too_big,
                type: "bigint",
                maximum: check.value,
                inclusive: check.inclusive,
                message: check.message
              });
              status.dirty();
            }
          } else if (check.kind === "multipleOf") {
            if (input.data % check.value !== BigInt(0)) {
              ctx = this._getOrReturnCtx(input, ctx);
              addIssueToContext(ctx, {
                code: ZodIssueCode.not_multiple_of,
                multipleOf: check.value,
                message: check.message
              });
              status.dirty();
            }
          } else {
            util.assertNever(check);
          }
        }
        return { status: status.value, value: input.data };
      }
      _getInvalidInput(input) {
        const ctx = this._getOrReturnCtx(input);
        addIssueToContext(ctx, {
          code: ZodIssueCode.invalid_type,
          expected: ZodParsedType.bigint,
          received: ctx.parsedType
        });
        return INVALID;
      }
      gte(value, message) {
        return this.setLimit("min", value, true, errorUtil.toString(message));
      }
      gt(value, message) {
        return this.setLimit("min", value, false, errorUtil.toString(message));
      }
      lte(value, message) {
        return this.setLimit("max", value, true, errorUtil.toString(message));
      }
      lt(value, message) {
        return this.setLimit("max", value, false, errorUtil.toString(message));
      }
      setLimit(kind, value, inclusive, message) {
        return new ZodBigInt({
          ...this._def,
          checks: [
            ...this._def.checks,
            {
              kind,
              value,
              inclusive,
              message: errorUtil.toString(message)
            }
          ]
        });
      }
      _addCheck(check) {
        return new ZodBigInt({
          ...this._def,
          checks: [...this._def.checks, check]
        });
      }
      positive(message) {
        return this._addCheck({
          kind: "min",
          value: BigInt(0),
          inclusive: false,
          message: errorUtil.toString(message)
        });
      }
      negative(message) {
        return this._addCheck({
          kind: "max",
          value: BigInt(0),
          inclusive: false,
          message: errorUtil.toString(message)
        });
      }
      nonpositive(message) {
        return this._addCheck({
          kind: "max",
          value: BigInt(0),
          inclusive: true,
          message: errorUtil.toString(message)
        });
      }
      nonnegative(message) {
        return this._addCheck({
          kind: "min",
          value: BigInt(0),
          inclusive: true,
          message: errorUtil.toString(message)
        });
      }
      multipleOf(value, message) {
        return this._addCheck({
          kind: "multipleOf",
          value,
          message: errorUtil.toString(message)
        });
      }
      get minValue() {
        let min = null;
        for (const ch of this._def.checks) {
          if (ch.kind === "min") {
            if (min === null || ch.value > min)
              min = ch.value;
          }
        }
        return min;
      }
      get maxValue() {
        let max = null;
        for (const ch of this._def.checks) {
          if (ch.kind === "max") {
            if (max === null || ch.value < max)
              max = ch.value;
          }
        }
        return max;
      }
    };
    ZodBigInt.create = (params) => {
      return new ZodBigInt({
        checks: [],
        typeName: ZodFirstPartyTypeKind.ZodBigInt,
        coerce: params?.coerce ?? false,
        ...processCreateParams(params)
      });
    };
    ZodBoolean = class ZodBoolean extends ZodType {
      _parse(input) {
        if (this._def.coerce) {
          input.data = Boolean(input.data);
        }
        const parsedType = this._getType(input);
        if (parsedType !== ZodParsedType.boolean) {
          const ctx = this._getOrReturnCtx(input);
          addIssueToContext(ctx, {
            code: ZodIssueCode.invalid_type,
            expected: ZodParsedType.boolean,
            received: ctx.parsedType
          });
          return INVALID;
        }
        return OK(input.data);
      }
    };
    ZodBoolean.create = (params) => {
      return new ZodBoolean({
        typeName: ZodFirstPartyTypeKind.ZodBoolean,
        coerce: params?.coerce || false,
        ...processCreateParams(params)
      });
    };
    ZodDate = class ZodDate extends ZodType {
      _parse(input) {
        if (this._def.coerce) {
          input.data = new Date(input.data);
        }
        const parsedType = this._getType(input);
        if (parsedType !== ZodParsedType.date) {
          const ctx2 = this._getOrReturnCtx(input);
          addIssueToContext(ctx2, {
            code: ZodIssueCode.invalid_type,
            expected: ZodParsedType.date,
            received: ctx2.parsedType
          });
          return INVALID;
        }
        if (Number.isNaN(input.data.getTime())) {
          const ctx2 = this._getOrReturnCtx(input);
          addIssueToContext(ctx2, {
            code: ZodIssueCode.invalid_date
          });
          return INVALID;
        }
        const status = new ParseStatus;
        let ctx = undefined;
        for (const check of this._def.checks) {
          if (check.kind === "min") {
            if (input.data.getTime() < check.value) {
              ctx = this._getOrReturnCtx(input, ctx);
              addIssueToContext(ctx, {
                code: ZodIssueCode.too_small,
                message: check.message,
                inclusive: true,
                exact: false,
                minimum: check.value,
                type: "date"
              });
              status.dirty();
            }
          } else if (check.kind === "max") {
            if (input.data.getTime() > check.value) {
              ctx = this._getOrReturnCtx(input, ctx);
              addIssueToContext(ctx, {
                code: ZodIssueCode.too_big,
                message: check.message,
                inclusive: true,
                exact: false,
                maximum: check.value,
                type: "date"
              });
              status.dirty();
            }
          } else {
            util.assertNever(check);
          }
        }
        return {
          status: status.value,
          value: new Date(input.data.getTime())
        };
      }
      _addCheck(check) {
        return new ZodDate({
          ...this._def,
          checks: [...this._def.checks, check]
        });
      }
      min(minDate, message) {
        return this._addCheck({
          kind: "min",
          value: minDate.getTime(),
          message: errorUtil.toString(message)
        });
      }
      max(maxDate, message) {
        return this._addCheck({
          kind: "max",
          value: maxDate.getTime(),
          message: errorUtil.toString(message)
        });
      }
      get minDate() {
        let min = null;
        for (const ch of this._def.checks) {
          if (ch.kind === "min") {
            if (min === null || ch.value > min)
              min = ch.value;
          }
        }
        return min != null ? new Date(min) : null;
      }
      get maxDate() {
        let max = null;
        for (const ch of this._def.checks) {
          if (ch.kind === "max") {
            if (max === null || ch.value < max)
              max = ch.value;
          }
        }
        return max != null ? new Date(max) : null;
      }
    };
    ZodDate.create = (params) => {
      return new ZodDate({
        checks: [],
        coerce: params?.coerce || false,
        typeName: ZodFirstPartyTypeKind.ZodDate,
        ...processCreateParams(params)
      });
    };
    ZodSymbol = class ZodSymbol extends ZodType {
      _parse(input) {
        const parsedType = this._getType(input);
        if (parsedType !== ZodParsedType.symbol) {
          const ctx = this._getOrReturnCtx(input);
          addIssueToContext(ctx, {
            code: ZodIssueCode.invalid_type,
            expected: ZodParsedType.symbol,
            received: ctx.parsedType
          });
          return INVALID;
        }
        return OK(input.data);
      }
    };
    ZodSymbol.create = (params) => {
      return new ZodSymbol({
        typeName: ZodFirstPartyTypeKind.ZodSymbol,
        ...processCreateParams(params)
      });
    };
    ZodUndefined = class ZodUndefined extends ZodType {
      _parse(input) {
        const parsedType = this._getType(input);
        if (parsedType !== ZodParsedType.undefined) {
          const ctx = this._getOrReturnCtx(input);
          addIssueToContext(ctx, {
            code: ZodIssueCode.invalid_type,
            expected: ZodParsedType.undefined,
            received: ctx.parsedType
          });
          return INVALID;
        }
        return OK(input.data);
      }
    };
    ZodUndefined.create = (params) => {
      return new ZodUndefined({
        typeName: ZodFirstPartyTypeKind.ZodUndefined,
        ...processCreateParams(params)
      });
    };
    ZodNull = class ZodNull extends ZodType {
      _parse(input) {
        const parsedType = this._getType(input);
        if (parsedType !== ZodParsedType.null) {
          const ctx = this._getOrReturnCtx(input);
          addIssueToContext(ctx, {
            code: ZodIssueCode.invalid_type,
            expected: ZodParsedType.null,
            received: ctx.parsedType
          });
          return INVALID;
        }
        return OK(input.data);
      }
    };
    ZodNull.create = (params) => {
      return new ZodNull({
        typeName: ZodFirstPartyTypeKind.ZodNull,
        ...processCreateParams(params)
      });
    };
    ZodAny = class ZodAny extends ZodType {
      constructor() {
        super(...arguments);
        this._any = true;
      }
      _parse(input) {
        return OK(input.data);
      }
    };
    ZodAny.create = (params) => {
      return new ZodAny({
        typeName: ZodFirstPartyTypeKind.ZodAny,
        ...processCreateParams(params)
      });
    };
    ZodUnknown = class ZodUnknown extends ZodType {
      constructor() {
        super(...arguments);
        this._unknown = true;
      }
      _parse(input) {
        return OK(input.data);
      }
    };
    ZodUnknown.create = (params) => {
      return new ZodUnknown({
        typeName: ZodFirstPartyTypeKind.ZodUnknown,
        ...processCreateParams(params)
      });
    };
    ZodNever = class ZodNever extends ZodType {
      _parse(input) {
        const ctx = this._getOrReturnCtx(input);
        addIssueToContext(ctx, {
          code: ZodIssueCode.invalid_type,
          expected: ZodParsedType.never,
          received: ctx.parsedType
        });
        return INVALID;
      }
    };
    ZodNever.create = (params) => {
      return new ZodNever({
        typeName: ZodFirstPartyTypeKind.ZodNever,
        ...processCreateParams(params)
      });
    };
    ZodVoid = class ZodVoid extends ZodType {
      _parse(input) {
        const parsedType = this._getType(input);
        if (parsedType !== ZodParsedType.undefined) {
          const ctx = this._getOrReturnCtx(input);
          addIssueToContext(ctx, {
            code: ZodIssueCode.invalid_type,
            expected: ZodParsedType.void,
            received: ctx.parsedType
          });
          return INVALID;
        }
        return OK(input.data);
      }
    };
    ZodVoid.create = (params) => {
      return new ZodVoid({
        typeName: ZodFirstPartyTypeKind.ZodVoid,
        ...processCreateParams(params)
      });
    };
    ZodArray = class ZodArray extends ZodType {
      _parse(input) {
        const { ctx, status } = this._processInputParams(input);
        const def = this._def;
        if (ctx.parsedType !== ZodParsedType.array) {
          addIssueToContext(ctx, {
            code: ZodIssueCode.invalid_type,
            expected: ZodParsedType.array,
            received: ctx.parsedType
          });
          return INVALID;
        }
        if (def.exactLength !== null) {
          const tooBig = ctx.data.length > def.exactLength.value;
          const tooSmall = ctx.data.length < def.exactLength.value;
          if (tooBig || tooSmall) {
            addIssueToContext(ctx, {
              code: tooBig ? ZodIssueCode.too_big : ZodIssueCode.too_small,
              minimum: tooSmall ? def.exactLength.value : undefined,
              maximum: tooBig ? def.exactLength.value : undefined,
              type: "array",
              inclusive: true,
              exact: true,
              message: def.exactLength.message
            });
            status.dirty();
          }
        }
        if (def.minLength !== null) {
          if (ctx.data.length < def.minLength.value) {
            addIssueToContext(ctx, {
              code: ZodIssueCode.too_small,
              minimum: def.minLength.value,
              type: "array",
              inclusive: true,
              exact: false,
              message: def.minLength.message
            });
            status.dirty();
          }
        }
        if (def.maxLength !== null) {
          if (ctx.data.length > def.maxLength.value) {
            addIssueToContext(ctx, {
              code: ZodIssueCode.too_big,
              maximum: def.maxLength.value,
              type: "array",
              inclusive: true,
              exact: false,
              message: def.maxLength.message
            });
            status.dirty();
          }
        }
        if (ctx.common.async) {
          return Promise.all([...ctx.data].map((item, i) => {
            return def.type._parseAsync(new ParseInputLazyPath(ctx, item, ctx.path, i));
          })).then((result2) => {
            return ParseStatus.mergeArray(status, result2);
          });
        }
        const result = [...ctx.data].map((item, i) => {
          return def.type._parseSync(new ParseInputLazyPath(ctx, item, ctx.path, i));
        });
        return ParseStatus.mergeArray(status, result);
      }
      get element() {
        return this._def.type;
      }
      min(minLength, message) {
        return new ZodArray({
          ...this._def,
          minLength: { value: minLength, message: errorUtil.toString(message) }
        });
      }
      max(maxLength, message) {
        return new ZodArray({
          ...this._def,
          maxLength: { value: maxLength, message: errorUtil.toString(message) }
        });
      }
      length(len, message) {
        return new ZodArray({
          ...this._def,
          exactLength: { value: len, message: errorUtil.toString(message) }
        });
      }
      nonempty(message) {
        return this.min(1, message);
      }
    };
    ZodArray.create = (schema, params) => {
      return new ZodArray({
        type: schema,
        minLength: null,
        maxLength: null,
        exactLength: null,
        typeName: ZodFirstPartyTypeKind.ZodArray,
        ...processCreateParams(params)
      });
    };
    ZodObject = class ZodObject extends ZodType {
      constructor() {
        super(...arguments);
        this._cached = null;
        this.nonstrict = this.passthrough;
        this.augment = this.extend;
      }
      _getCached() {
        if (this._cached !== null)
          return this._cached;
        const shape = this._def.shape();
        const keys = util.objectKeys(shape);
        this._cached = { shape, keys };
        return this._cached;
      }
      _parse(input) {
        const parsedType = this._getType(input);
        if (parsedType !== ZodParsedType.object) {
          const ctx2 = this._getOrReturnCtx(input);
          addIssueToContext(ctx2, {
            code: ZodIssueCode.invalid_type,
            expected: ZodParsedType.object,
            received: ctx2.parsedType
          });
          return INVALID;
        }
        const { status, ctx } = this._processInputParams(input);
        const { shape, keys: shapeKeys } = this._getCached();
        const extraKeys = [];
        if (!(this._def.catchall instanceof ZodNever && this._def.unknownKeys === "strip")) {
          for (const key in ctx.data) {
            if (!shapeKeys.includes(key)) {
              extraKeys.push(key);
            }
          }
        }
        const pairs = [];
        for (const key of shapeKeys) {
          const keyValidator = shape[key];
          const value = ctx.data[key];
          pairs.push({
            key: { status: "valid", value: key },
            value: keyValidator._parse(new ParseInputLazyPath(ctx, value, ctx.path, key)),
            alwaysSet: key in ctx.data
          });
        }
        if (this._def.catchall instanceof ZodNever) {
          const unknownKeys = this._def.unknownKeys;
          if (unknownKeys === "passthrough") {
            for (const key of extraKeys) {
              pairs.push({
                key: { status: "valid", value: key },
                value: { status: "valid", value: ctx.data[key] }
              });
            }
          } else if (unknownKeys === "strict") {
            if (extraKeys.length > 0) {
              addIssueToContext(ctx, {
                code: ZodIssueCode.unrecognized_keys,
                keys: extraKeys
              });
              status.dirty();
            }
          } else if (unknownKeys === "strip") {} else {
            throw new Error(`Internal ZodObject error: invalid unknownKeys value.`);
          }
        } else {
          const catchall = this._def.catchall;
          for (const key of extraKeys) {
            const value = ctx.data[key];
            pairs.push({
              key: { status: "valid", value: key },
              value: catchall._parse(new ParseInputLazyPath(ctx, value, ctx.path, key)),
              alwaysSet: key in ctx.data
            });
          }
        }
        if (ctx.common.async) {
          return Promise.resolve().then(async () => {
            const syncPairs = [];
            for (const pair of pairs) {
              const key = await pair.key;
              const value = await pair.value;
              syncPairs.push({
                key,
                value,
                alwaysSet: pair.alwaysSet
              });
            }
            return syncPairs;
          }).then((syncPairs) => {
            return ParseStatus.mergeObjectSync(status, syncPairs);
          });
        } else {
          return ParseStatus.mergeObjectSync(status, pairs);
        }
      }
      get shape() {
        return this._def.shape();
      }
      strict(message) {
        errorUtil.errToObj;
        return new ZodObject({
          ...this._def,
          unknownKeys: "strict",
          ...message !== undefined ? {
            errorMap: (issue, ctx) => {
              const defaultError = this._def.errorMap?.(issue, ctx).message ?? ctx.defaultError;
              if (issue.code === "unrecognized_keys")
                return {
                  message: errorUtil.errToObj(message).message ?? defaultError
                };
              return {
                message: defaultError
              };
            }
          } : {}
        });
      }
      strip() {
        return new ZodObject({
          ...this._def,
          unknownKeys: "strip"
        });
      }
      passthrough() {
        return new ZodObject({
          ...this._def,
          unknownKeys: "passthrough"
        });
      }
      extend(augmentation) {
        return new ZodObject({
          ...this._def,
          shape: () => ({
            ...this._def.shape(),
            ...augmentation
          })
        });
      }
      merge(merging) {
        const merged = new ZodObject({
          unknownKeys: merging._def.unknownKeys,
          catchall: merging._def.catchall,
          shape: () => ({
            ...this._def.shape(),
            ...merging._def.shape()
          }),
          typeName: ZodFirstPartyTypeKind.ZodObject
        });
        return merged;
      }
      setKey(key, schema) {
        return this.augment({ [key]: schema });
      }
      catchall(index) {
        return new ZodObject({
          ...this._def,
          catchall: index
        });
      }
      pick(mask) {
        const shape = {};
        for (const key of util.objectKeys(mask)) {
          if (mask[key] && this.shape[key]) {
            shape[key] = this.shape[key];
          }
        }
        return new ZodObject({
          ...this._def,
          shape: () => shape
        });
      }
      omit(mask) {
        const shape = {};
        for (const key of util.objectKeys(this.shape)) {
          if (!mask[key]) {
            shape[key] = this.shape[key];
          }
        }
        return new ZodObject({
          ...this._def,
          shape: () => shape
        });
      }
      deepPartial() {
        return deepPartialify(this);
      }
      partial(mask) {
        const newShape = {};
        for (const key of util.objectKeys(this.shape)) {
          const fieldSchema = this.shape[key];
          if (mask && !mask[key]) {
            newShape[key] = fieldSchema;
          } else {
            newShape[key] = fieldSchema.optional();
          }
        }
        return new ZodObject({
          ...this._def,
          shape: () => newShape
        });
      }
      required(mask) {
        const newShape = {};
        for (const key of util.objectKeys(this.shape)) {
          if (mask && !mask[key]) {
            newShape[key] = this.shape[key];
          } else {
            const fieldSchema = this.shape[key];
            let newField = fieldSchema;
            while (newField instanceof ZodOptional) {
              newField = newField._def.innerType;
            }
            newShape[key] = newField;
          }
        }
        return new ZodObject({
          ...this._def,
          shape: () => newShape
        });
      }
      keyof() {
        return createZodEnum(util.objectKeys(this.shape));
      }
    };
    ZodObject.create = (shape, params) => {
      return new ZodObject({
        shape: () => shape,
        unknownKeys: "strip",
        catchall: ZodNever.create(),
        typeName: ZodFirstPartyTypeKind.ZodObject,
        ...processCreateParams(params)
      });
    };
    ZodObject.strictCreate = (shape, params) => {
      return new ZodObject({
        shape: () => shape,
        unknownKeys: "strict",
        catchall: ZodNever.create(),
        typeName: ZodFirstPartyTypeKind.ZodObject,
        ...processCreateParams(params)
      });
    };
    ZodObject.lazycreate = (shape, params) => {
      return new ZodObject({
        shape,
        unknownKeys: "strip",
        catchall: ZodNever.create(),
        typeName: ZodFirstPartyTypeKind.ZodObject,
        ...processCreateParams(params)
      });
    };
    ZodUnion = class ZodUnion extends ZodType {
      _parse(input) {
        const { ctx } = this._processInputParams(input);
        const options = this._def.options;
        function handleResults(results) {
          for (const result of results) {
            if (result.result.status === "valid") {
              return result.result;
            }
          }
          for (const result of results) {
            if (result.result.status === "dirty") {
              ctx.common.issues.push(...result.ctx.common.issues);
              return result.result;
            }
          }
          const unionErrors = results.map((result) => new ZodError(result.ctx.common.issues));
          addIssueToContext(ctx, {
            code: ZodIssueCode.invalid_union,
            unionErrors
          });
          return INVALID;
        }
        if (ctx.common.async) {
          return Promise.all(options.map(async (option) => {
            const childCtx = {
              ...ctx,
              common: {
                ...ctx.common,
                issues: []
              },
              parent: null
            };
            return {
              result: await option._parseAsync({
                data: ctx.data,
                path: ctx.path,
                parent: childCtx
              }),
              ctx: childCtx
            };
          })).then(handleResults);
        } else {
          let dirty = undefined;
          const issues = [];
          for (const option of options) {
            const childCtx = {
              ...ctx,
              common: {
                ...ctx.common,
                issues: []
              },
              parent: null
            };
            const result = option._parseSync({
              data: ctx.data,
              path: ctx.path,
              parent: childCtx
            });
            if (result.status === "valid") {
              return result;
            } else if (result.status === "dirty" && !dirty) {
              dirty = { result, ctx: childCtx };
            }
            if (childCtx.common.issues.length) {
              issues.push(childCtx.common.issues);
            }
          }
          if (dirty) {
            ctx.common.issues.push(...dirty.ctx.common.issues);
            return dirty.result;
          }
          const unionErrors = issues.map((issues2) => new ZodError(issues2));
          addIssueToContext(ctx, {
            code: ZodIssueCode.invalid_union,
            unionErrors
          });
          return INVALID;
        }
      }
      get options() {
        return this._def.options;
      }
    };
    ZodUnion.create = (types, params) => {
      return new ZodUnion({
        options: types,
        typeName: ZodFirstPartyTypeKind.ZodUnion,
        ...processCreateParams(params)
      });
    };
    ZodDiscriminatedUnion = class ZodDiscriminatedUnion extends ZodType {
      _parse(input) {
        const { ctx } = this._processInputParams(input);
        if (ctx.parsedType !== ZodParsedType.object) {
          addIssueToContext(ctx, {
            code: ZodIssueCode.invalid_type,
            expected: ZodParsedType.object,
            received: ctx.parsedType
          });
          return INVALID;
        }
        const discriminator = this.discriminator;
        const discriminatorValue = ctx.data[discriminator];
        const option = this.optionsMap.get(discriminatorValue);
        if (!option) {
          addIssueToContext(ctx, {
            code: ZodIssueCode.invalid_union_discriminator,
            options: Array.from(this.optionsMap.keys()),
            path: [discriminator]
          });
          return INVALID;
        }
        if (ctx.common.async) {
          return option._parseAsync({
            data: ctx.data,
            path: ctx.path,
            parent: ctx
          });
        } else {
          return option._parseSync({
            data: ctx.data,
            path: ctx.path,
            parent: ctx
          });
        }
      }
      get discriminator() {
        return this._def.discriminator;
      }
      get options() {
        return this._def.options;
      }
      get optionsMap() {
        return this._def.optionsMap;
      }
      static create(discriminator, options, params) {
        const optionsMap = new Map;
        for (const type of options) {
          const discriminatorValues = getDiscriminator(type.shape[discriminator]);
          if (!discriminatorValues.length) {
            throw new Error(`A discriminator value for key \`${discriminator}\` could not be extracted from all schema options`);
          }
          for (const value of discriminatorValues) {
            if (optionsMap.has(value)) {
              throw new Error(`Discriminator property ${String(discriminator)} has duplicate value ${String(value)}`);
            }
            optionsMap.set(value, type);
          }
        }
        return new ZodDiscriminatedUnion({
          typeName: ZodFirstPartyTypeKind.ZodDiscriminatedUnion,
          discriminator,
          options,
          optionsMap,
          ...processCreateParams(params)
        });
      }
    };
    ZodIntersection = class ZodIntersection extends ZodType {
      _parse(input) {
        const { status, ctx } = this._processInputParams(input);
        const handleParsed = (parsedLeft, parsedRight) => {
          if (isAborted(parsedLeft) || isAborted(parsedRight)) {
            return INVALID;
          }
          const merged = mergeValues(parsedLeft.value, parsedRight.value);
          if (!merged.valid) {
            addIssueToContext(ctx, {
              code: ZodIssueCode.invalid_intersection_types
            });
            return INVALID;
          }
          if (isDirty(parsedLeft) || isDirty(parsedRight)) {
            status.dirty();
          }
          return { status: status.value, value: merged.data };
        };
        if (ctx.common.async) {
          return Promise.all([
            this._def.left._parseAsync({
              data: ctx.data,
              path: ctx.path,
              parent: ctx
            }),
            this._def.right._parseAsync({
              data: ctx.data,
              path: ctx.path,
              parent: ctx
            })
          ]).then(([left, right]) => handleParsed(left, right));
        } else {
          return handleParsed(this._def.left._parseSync({
            data: ctx.data,
            path: ctx.path,
            parent: ctx
          }), this._def.right._parseSync({
            data: ctx.data,
            path: ctx.path,
            parent: ctx
          }));
        }
      }
    };
    ZodIntersection.create = (left, right, params) => {
      return new ZodIntersection({
        left,
        right,
        typeName: ZodFirstPartyTypeKind.ZodIntersection,
        ...processCreateParams(params)
      });
    };
    ZodTuple = class ZodTuple extends ZodType {
      _parse(input) {
        const { status, ctx } = this._processInputParams(input);
        if (ctx.parsedType !== ZodParsedType.array) {
          addIssueToContext(ctx, {
            code: ZodIssueCode.invalid_type,
            expected: ZodParsedType.array,
            received: ctx.parsedType
          });
          return INVALID;
        }
        if (ctx.data.length < this._def.items.length) {
          addIssueToContext(ctx, {
            code: ZodIssueCode.too_small,
            minimum: this._def.items.length,
            inclusive: true,
            exact: false,
            type: "array"
          });
          return INVALID;
        }
        const rest = this._def.rest;
        if (!rest && ctx.data.length > this._def.items.length) {
          addIssueToContext(ctx, {
            code: ZodIssueCode.too_big,
            maximum: this._def.items.length,
            inclusive: true,
            exact: false,
            type: "array"
          });
          status.dirty();
        }
        const items = [...ctx.data].map((item, itemIndex) => {
          const schema = this._def.items[itemIndex] || this._def.rest;
          if (!schema)
            return null;
          return schema._parse(new ParseInputLazyPath(ctx, item, ctx.path, itemIndex));
        }).filter((x) => !!x);
        if (ctx.common.async) {
          return Promise.all(items).then((results) => {
            return ParseStatus.mergeArray(status, results);
          });
        } else {
          return ParseStatus.mergeArray(status, items);
        }
      }
      get items() {
        return this._def.items;
      }
      rest(rest) {
        return new ZodTuple({
          ...this._def,
          rest
        });
      }
    };
    ZodTuple.create = (schemas, params) => {
      if (!Array.isArray(schemas)) {
        throw new Error("You must pass an array of schemas to z.tuple([ ... ])");
      }
      return new ZodTuple({
        items: schemas,
        typeName: ZodFirstPartyTypeKind.ZodTuple,
        rest: null,
        ...processCreateParams(params)
      });
    };
    ZodRecord = class ZodRecord extends ZodType {
      get keySchema() {
        return this._def.keyType;
      }
      get valueSchema() {
        return this._def.valueType;
      }
      _parse(input) {
        const { status, ctx } = this._processInputParams(input);
        if (ctx.parsedType !== ZodParsedType.object) {
          addIssueToContext(ctx, {
            code: ZodIssueCode.invalid_type,
            expected: ZodParsedType.object,
            received: ctx.parsedType
          });
          return INVALID;
        }
        const pairs = [];
        const keyType = this._def.keyType;
        const valueType = this._def.valueType;
        for (const key in ctx.data) {
          pairs.push({
            key: keyType._parse(new ParseInputLazyPath(ctx, key, ctx.path, key)),
            value: valueType._parse(new ParseInputLazyPath(ctx, ctx.data[key], ctx.path, key)),
            alwaysSet: key in ctx.data
          });
        }
        if (ctx.common.async) {
          return ParseStatus.mergeObjectAsync(status, pairs);
        } else {
          return ParseStatus.mergeObjectSync(status, pairs);
        }
      }
      get element() {
        return this._def.valueType;
      }
      static create(first, second, third) {
        if (second instanceof ZodType) {
          return new ZodRecord({
            keyType: first,
            valueType: second,
            typeName: ZodFirstPartyTypeKind.ZodRecord,
            ...processCreateParams(third)
          });
        }
        return new ZodRecord({
          keyType: ZodString.create(),
          valueType: first,
          typeName: ZodFirstPartyTypeKind.ZodRecord,
          ...processCreateParams(second)
        });
      }
    };
    ZodMap = class ZodMap extends ZodType {
      get keySchema() {
        return this._def.keyType;
      }
      get valueSchema() {
        return this._def.valueType;
      }
      _parse(input) {
        const { status, ctx } = this._processInputParams(input);
        if (ctx.parsedType !== ZodParsedType.map) {
          addIssueToContext(ctx, {
            code: ZodIssueCode.invalid_type,
            expected: ZodParsedType.map,
            received: ctx.parsedType
          });
          return INVALID;
        }
        const keyType = this._def.keyType;
        const valueType = this._def.valueType;
        const pairs = [...ctx.data.entries()].map(([key, value], index) => {
          return {
            key: keyType._parse(new ParseInputLazyPath(ctx, key, ctx.path, [index, "key"])),
            value: valueType._parse(new ParseInputLazyPath(ctx, value, ctx.path, [index, "value"]))
          };
        });
        if (ctx.common.async) {
          const finalMap = new Map;
          return Promise.resolve().then(async () => {
            for (const pair of pairs) {
              const key = await pair.key;
              const value = await pair.value;
              if (key.status === "aborted" || value.status === "aborted") {
                return INVALID;
              }
              if (key.status === "dirty" || value.status === "dirty") {
                status.dirty();
              }
              finalMap.set(key.value, value.value);
            }
            return { status: status.value, value: finalMap };
          });
        } else {
          const finalMap = new Map;
          for (const pair of pairs) {
            const key = pair.key;
            const value = pair.value;
            if (key.status === "aborted" || value.status === "aborted") {
              return INVALID;
            }
            if (key.status === "dirty" || value.status === "dirty") {
              status.dirty();
            }
            finalMap.set(key.value, value.value);
          }
          return { status: status.value, value: finalMap };
        }
      }
    };
    ZodMap.create = (keyType, valueType, params) => {
      return new ZodMap({
        valueType,
        keyType,
        typeName: ZodFirstPartyTypeKind.ZodMap,
        ...processCreateParams(params)
      });
    };
    ZodSet = class ZodSet extends ZodType {
      _parse(input) {
        const { status, ctx } = this._processInputParams(input);
        if (ctx.parsedType !== ZodParsedType.set) {
          addIssueToContext(ctx, {
            code: ZodIssueCode.invalid_type,
            expected: ZodParsedType.set,
            received: ctx.parsedType
          });
          return INVALID;
        }
        const def = this._def;
        if (def.minSize !== null) {
          if (ctx.data.size < def.minSize.value) {
            addIssueToContext(ctx, {
              code: ZodIssueCode.too_small,
              minimum: def.minSize.value,
              type: "set",
              inclusive: true,
              exact: false,
              message: def.minSize.message
            });
            status.dirty();
          }
        }
        if (def.maxSize !== null) {
          if (ctx.data.size > def.maxSize.value) {
            addIssueToContext(ctx, {
              code: ZodIssueCode.too_big,
              maximum: def.maxSize.value,
              type: "set",
              inclusive: true,
              exact: false,
              message: def.maxSize.message
            });
            status.dirty();
          }
        }
        const valueType = this._def.valueType;
        function finalizeSet(elements2) {
          const parsedSet = new Set;
          for (const element of elements2) {
            if (element.status === "aborted")
              return INVALID;
            if (element.status === "dirty")
              status.dirty();
            parsedSet.add(element.value);
          }
          return { status: status.value, value: parsedSet };
        }
        const elements = [...ctx.data.values()].map((item, i) => valueType._parse(new ParseInputLazyPath(ctx, item, ctx.path, i)));
        if (ctx.common.async) {
          return Promise.all(elements).then((elements2) => finalizeSet(elements2));
        } else {
          return finalizeSet(elements);
        }
      }
      min(minSize, message) {
        return new ZodSet({
          ...this._def,
          minSize: { value: minSize, message: errorUtil.toString(message) }
        });
      }
      max(maxSize, message) {
        return new ZodSet({
          ...this._def,
          maxSize: { value: maxSize, message: errorUtil.toString(message) }
        });
      }
      size(size, message) {
        return this.min(size, message).max(size, message);
      }
      nonempty(message) {
        return this.min(1, message);
      }
    };
    ZodSet.create = (valueType, params) => {
      return new ZodSet({
        valueType,
        minSize: null,
        maxSize: null,
        typeName: ZodFirstPartyTypeKind.ZodSet,
        ...processCreateParams(params)
      });
    };
    ZodFunction = class ZodFunction extends ZodType {
      constructor() {
        super(...arguments);
        this.validate = this.implement;
      }
      _parse(input) {
        const { ctx } = this._processInputParams(input);
        if (ctx.parsedType !== ZodParsedType.function) {
          addIssueToContext(ctx, {
            code: ZodIssueCode.invalid_type,
            expected: ZodParsedType.function,
            received: ctx.parsedType
          });
          return INVALID;
        }
        function makeArgsIssue(args, error) {
          return makeIssue({
            data: args,
            path: ctx.path,
            errorMaps: [ctx.common.contextualErrorMap, ctx.schemaErrorMap, getErrorMap(), en_default].filter((x) => !!x),
            issueData: {
              code: ZodIssueCode.invalid_arguments,
              argumentsError: error
            }
          });
        }
        function makeReturnsIssue(returns, error) {
          return makeIssue({
            data: returns,
            path: ctx.path,
            errorMaps: [ctx.common.contextualErrorMap, ctx.schemaErrorMap, getErrorMap(), en_default].filter((x) => !!x),
            issueData: {
              code: ZodIssueCode.invalid_return_type,
              returnTypeError: error
            }
          });
        }
        const params = { errorMap: ctx.common.contextualErrorMap };
        const fn = ctx.data;
        if (this._def.returns instanceof ZodPromise) {
          const me = this;
          return OK(async function(...args) {
            const error = new ZodError([]);
            const parsedArgs = await me._def.args.parseAsync(args, params).catch((e) => {
              error.addIssue(makeArgsIssue(args, e));
              throw error;
            });
            const result = await Reflect.apply(fn, this, parsedArgs);
            const parsedReturns = await me._def.returns._def.type.parseAsync(result, params).catch((e) => {
              error.addIssue(makeReturnsIssue(result, e));
              throw error;
            });
            return parsedReturns;
          });
        } else {
          const me = this;
          return OK(function(...args) {
            const parsedArgs = me._def.args.safeParse(args, params);
            if (!parsedArgs.success) {
              throw new ZodError([makeArgsIssue(args, parsedArgs.error)]);
            }
            const result = Reflect.apply(fn, this, parsedArgs.data);
            const parsedReturns = me._def.returns.safeParse(result, params);
            if (!parsedReturns.success) {
              throw new ZodError([makeReturnsIssue(result, parsedReturns.error)]);
            }
            return parsedReturns.data;
          });
        }
      }
      parameters() {
        return this._def.args;
      }
      returnType() {
        return this._def.returns;
      }
      args(...items) {
        return new ZodFunction({
          ...this._def,
          args: ZodTuple.create(items).rest(ZodUnknown.create())
        });
      }
      returns(returnType) {
        return new ZodFunction({
          ...this._def,
          returns: returnType
        });
      }
      implement(func) {
        const validatedFunc = this.parse(func);
        return validatedFunc;
      }
      strictImplement(func) {
        const validatedFunc = this.parse(func);
        return validatedFunc;
      }
      static create(args, returns, params) {
        return new ZodFunction({
          args: args ? args : ZodTuple.create([]).rest(ZodUnknown.create()),
          returns: returns || ZodUnknown.create(),
          typeName: ZodFirstPartyTypeKind.ZodFunction,
          ...processCreateParams(params)
        });
      }
    };
    ZodLazy = class ZodLazy extends ZodType {
      get schema() {
        return this._def.getter();
      }
      _parse(input) {
        const { ctx } = this._processInputParams(input);
        const lazySchema = this._def.getter();
        return lazySchema._parse({ data: ctx.data, path: ctx.path, parent: ctx });
      }
    };
    ZodLazy.create = (getter, params) => {
      return new ZodLazy({
        getter,
        typeName: ZodFirstPartyTypeKind.ZodLazy,
        ...processCreateParams(params)
      });
    };
    ZodLiteral = class ZodLiteral extends ZodType {
      _parse(input) {
        if (input.data !== this._def.value) {
          const ctx = this._getOrReturnCtx(input);
          addIssueToContext(ctx, {
            received: ctx.data,
            code: ZodIssueCode.invalid_literal,
            expected: this._def.value
          });
          return INVALID;
        }
        return { status: "valid", value: input.data };
      }
      get value() {
        return this._def.value;
      }
    };
    ZodLiteral.create = (value, params) => {
      return new ZodLiteral({
        value,
        typeName: ZodFirstPartyTypeKind.ZodLiteral,
        ...processCreateParams(params)
      });
    };
    ZodEnum = class ZodEnum extends ZodType {
      _parse(input) {
        if (typeof input.data !== "string") {
          const ctx = this._getOrReturnCtx(input);
          const expectedValues = this._def.values;
          addIssueToContext(ctx, {
            expected: util.joinValues(expectedValues),
            received: ctx.parsedType,
            code: ZodIssueCode.invalid_type
          });
          return INVALID;
        }
        if (!this._cache) {
          this._cache = new Set(this._def.values);
        }
        if (!this._cache.has(input.data)) {
          const ctx = this._getOrReturnCtx(input);
          const expectedValues = this._def.values;
          addIssueToContext(ctx, {
            received: ctx.data,
            code: ZodIssueCode.invalid_enum_value,
            options: expectedValues
          });
          return INVALID;
        }
        return OK(input.data);
      }
      get options() {
        return this._def.values;
      }
      get enum() {
        const enumValues = {};
        for (const val of this._def.values) {
          enumValues[val] = val;
        }
        return enumValues;
      }
      get Values() {
        const enumValues = {};
        for (const val of this._def.values) {
          enumValues[val] = val;
        }
        return enumValues;
      }
      get Enum() {
        const enumValues = {};
        for (const val of this._def.values) {
          enumValues[val] = val;
        }
        return enumValues;
      }
      extract(values, newDef = this._def) {
        return ZodEnum.create(values, {
          ...this._def,
          ...newDef
        });
      }
      exclude(values, newDef = this._def) {
        return ZodEnum.create(this.options.filter((opt) => !values.includes(opt)), {
          ...this._def,
          ...newDef
        });
      }
    };
    ZodEnum.create = createZodEnum;
    ZodNativeEnum = class ZodNativeEnum extends ZodType {
      _parse(input) {
        const nativeEnumValues = util.getValidEnumValues(this._def.values);
        const ctx = this._getOrReturnCtx(input);
        if (ctx.parsedType !== ZodParsedType.string && ctx.parsedType !== ZodParsedType.number) {
          const expectedValues = util.objectValues(nativeEnumValues);
          addIssueToContext(ctx, {
            expected: util.joinValues(expectedValues),
            received: ctx.parsedType,
            code: ZodIssueCode.invalid_type
          });
          return INVALID;
        }
        if (!this._cache) {
          this._cache = new Set(util.getValidEnumValues(this._def.values));
        }
        if (!this._cache.has(input.data)) {
          const expectedValues = util.objectValues(nativeEnumValues);
          addIssueToContext(ctx, {
            received: ctx.data,
            code: ZodIssueCode.invalid_enum_value,
            options: expectedValues
          });
          return INVALID;
        }
        return OK(input.data);
      }
      get enum() {
        return this._def.values;
      }
    };
    ZodNativeEnum.create = (values, params) => {
      return new ZodNativeEnum({
        values,
        typeName: ZodFirstPartyTypeKind.ZodNativeEnum,
        ...processCreateParams(params)
      });
    };
    ZodPromise = class ZodPromise extends ZodType {
      unwrap() {
        return this._def.type;
      }
      _parse(input) {
        const { ctx } = this._processInputParams(input);
        if (ctx.parsedType !== ZodParsedType.promise && ctx.common.async === false) {
          addIssueToContext(ctx, {
            code: ZodIssueCode.invalid_type,
            expected: ZodParsedType.promise,
            received: ctx.parsedType
          });
          return INVALID;
        }
        const promisified = ctx.parsedType === ZodParsedType.promise ? ctx.data : Promise.resolve(ctx.data);
        return OK(promisified.then((data) => {
          return this._def.type.parseAsync(data, {
            path: ctx.path,
            errorMap: ctx.common.contextualErrorMap
          });
        }));
      }
    };
    ZodPromise.create = (schema, params) => {
      return new ZodPromise({
        type: schema,
        typeName: ZodFirstPartyTypeKind.ZodPromise,
        ...processCreateParams(params)
      });
    };
    ZodEffects = class ZodEffects extends ZodType {
      innerType() {
        return this._def.schema;
      }
      sourceType() {
        return this._def.schema._def.typeName === ZodFirstPartyTypeKind.ZodEffects ? this._def.schema.sourceType() : this._def.schema;
      }
      _parse(input) {
        const { status, ctx } = this._processInputParams(input);
        const effect = this._def.effect || null;
        const checkCtx = {
          addIssue: (arg) => {
            addIssueToContext(ctx, arg);
            if (arg.fatal) {
              status.abort();
            } else {
              status.dirty();
            }
          },
          get path() {
            return ctx.path;
          }
        };
        checkCtx.addIssue = checkCtx.addIssue.bind(checkCtx);
        if (effect.type === "preprocess") {
          const processed = effect.transform(ctx.data, checkCtx);
          if (ctx.common.async) {
            return Promise.resolve(processed).then(async (processed2) => {
              if (status.value === "aborted")
                return INVALID;
              const result = await this._def.schema._parseAsync({
                data: processed2,
                path: ctx.path,
                parent: ctx
              });
              if (result.status === "aborted")
                return INVALID;
              if (result.status === "dirty")
                return DIRTY(result.value);
              if (status.value === "dirty")
                return DIRTY(result.value);
              return result;
            });
          } else {
            if (status.value === "aborted")
              return INVALID;
            const result = this._def.schema._parseSync({
              data: processed,
              path: ctx.path,
              parent: ctx
            });
            if (result.status === "aborted")
              return INVALID;
            if (result.status === "dirty")
              return DIRTY(result.value);
            if (status.value === "dirty")
              return DIRTY(result.value);
            return result;
          }
        }
        if (effect.type === "refinement") {
          const executeRefinement = (acc) => {
            const result = effect.refinement(acc, checkCtx);
            if (ctx.common.async) {
              return Promise.resolve(result);
            }
            if (result instanceof Promise) {
              throw new Error("Async refinement encountered during synchronous parse operation. Use .parseAsync instead.");
            }
            return acc;
          };
          if (ctx.common.async === false) {
            const inner = this._def.schema._parseSync({
              data: ctx.data,
              path: ctx.path,
              parent: ctx
            });
            if (inner.status === "aborted")
              return INVALID;
            if (inner.status === "dirty")
              status.dirty();
            executeRefinement(inner.value);
            return { status: status.value, value: inner.value };
          } else {
            return this._def.schema._parseAsync({ data: ctx.data, path: ctx.path, parent: ctx }).then((inner) => {
              if (inner.status === "aborted")
                return INVALID;
              if (inner.status === "dirty")
                status.dirty();
              return executeRefinement(inner.value).then(() => {
                return { status: status.value, value: inner.value };
              });
            });
          }
        }
        if (effect.type === "transform") {
          if (ctx.common.async === false) {
            const base = this._def.schema._parseSync({
              data: ctx.data,
              path: ctx.path,
              parent: ctx
            });
            if (!isValid(base))
              return INVALID;
            const result = effect.transform(base.value, checkCtx);
            if (result instanceof Promise) {
              throw new Error(`Asynchronous transform encountered during synchronous parse operation. Use .parseAsync instead.`);
            }
            return { status: status.value, value: result };
          } else {
            return this._def.schema._parseAsync({ data: ctx.data, path: ctx.path, parent: ctx }).then((base) => {
              if (!isValid(base))
                return INVALID;
              return Promise.resolve(effect.transform(base.value, checkCtx)).then((result) => ({
                status: status.value,
                value: result
              }));
            });
          }
        }
        util.assertNever(effect);
      }
    };
    ZodEffects.create = (schema, effect, params) => {
      return new ZodEffects({
        schema,
        typeName: ZodFirstPartyTypeKind.ZodEffects,
        effect,
        ...processCreateParams(params)
      });
    };
    ZodEffects.createWithPreprocess = (preprocess, schema, params) => {
      return new ZodEffects({
        schema,
        effect: { type: "preprocess", transform: preprocess },
        typeName: ZodFirstPartyTypeKind.ZodEffects,
        ...processCreateParams(params)
      });
    };
    ZodOptional = class ZodOptional extends ZodType {
      _parse(input) {
        const parsedType = this._getType(input);
        if (parsedType === ZodParsedType.undefined) {
          return OK(undefined);
        }
        return this._def.innerType._parse(input);
      }
      unwrap() {
        return this._def.innerType;
      }
    };
    ZodOptional.create = (type, params) => {
      return new ZodOptional({
        innerType: type,
        typeName: ZodFirstPartyTypeKind.ZodOptional,
        ...processCreateParams(params)
      });
    };
    ZodNullable = class ZodNullable extends ZodType {
      _parse(input) {
        const parsedType = this._getType(input);
        if (parsedType === ZodParsedType.null) {
          return OK(null);
        }
        return this._def.innerType._parse(input);
      }
      unwrap() {
        return this._def.innerType;
      }
    };
    ZodNullable.create = (type, params) => {
      return new ZodNullable({
        innerType: type,
        typeName: ZodFirstPartyTypeKind.ZodNullable,
        ...processCreateParams(params)
      });
    };
    ZodDefault = class ZodDefault extends ZodType {
      _parse(input) {
        const { ctx } = this._processInputParams(input);
        let data = ctx.data;
        if (ctx.parsedType === ZodParsedType.undefined) {
          data = this._def.defaultValue();
        }
        return this._def.innerType._parse({
          data,
          path: ctx.path,
          parent: ctx
        });
      }
      removeDefault() {
        return this._def.innerType;
      }
    };
    ZodDefault.create = (type, params) => {
      return new ZodDefault({
        innerType: type,
        typeName: ZodFirstPartyTypeKind.ZodDefault,
        defaultValue: typeof params.default === "function" ? params.default : () => params.default,
        ...processCreateParams(params)
      });
    };
    ZodCatch = class ZodCatch extends ZodType {
      _parse(input) {
        const { ctx } = this._processInputParams(input);
        const newCtx = {
          ...ctx,
          common: {
            ...ctx.common,
            issues: []
          }
        };
        const result = this._def.innerType._parse({
          data: newCtx.data,
          path: newCtx.path,
          parent: {
            ...newCtx
          }
        });
        if (isAsync(result)) {
          return result.then((result2) => {
            return {
              status: "valid",
              value: result2.status === "valid" ? result2.value : this._def.catchValue({
                get error() {
                  return new ZodError(newCtx.common.issues);
                },
                input: newCtx.data
              })
            };
          });
        } else {
          return {
            status: "valid",
            value: result.status === "valid" ? result.value : this._def.catchValue({
              get error() {
                return new ZodError(newCtx.common.issues);
              },
              input: newCtx.data
            })
          };
        }
      }
      removeCatch() {
        return this._def.innerType;
      }
    };
    ZodCatch.create = (type, params) => {
      return new ZodCatch({
        innerType: type,
        typeName: ZodFirstPartyTypeKind.ZodCatch,
        catchValue: typeof params.catch === "function" ? params.catch : () => params.catch,
        ...processCreateParams(params)
      });
    };
    ZodNaN = class ZodNaN extends ZodType {
      _parse(input) {
        const parsedType = this._getType(input);
        if (parsedType !== ZodParsedType.nan) {
          const ctx = this._getOrReturnCtx(input);
          addIssueToContext(ctx, {
            code: ZodIssueCode.invalid_type,
            expected: ZodParsedType.nan,
            received: ctx.parsedType
          });
          return INVALID;
        }
        return { status: "valid", value: input.data };
      }
    };
    ZodNaN.create = (params) => {
      return new ZodNaN({
        typeName: ZodFirstPartyTypeKind.ZodNaN,
        ...processCreateParams(params)
      });
    };
    BRAND = Symbol("zod_brand");
    ZodBranded = class ZodBranded extends ZodType {
      _parse(input) {
        const { ctx } = this._processInputParams(input);
        const data = ctx.data;
        return this._def.type._parse({
          data,
          path: ctx.path,
          parent: ctx
        });
      }
      unwrap() {
        return this._def.type;
      }
    };
    ZodPipeline = class ZodPipeline extends ZodType {
      _parse(input) {
        const { status, ctx } = this._processInputParams(input);
        if (ctx.common.async) {
          const handleAsync = async () => {
            const inResult = await this._def.in._parseAsync({
              data: ctx.data,
              path: ctx.path,
              parent: ctx
            });
            if (inResult.status === "aborted")
              return INVALID;
            if (inResult.status === "dirty") {
              status.dirty();
              return DIRTY(inResult.value);
            } else {
              return this._def.out._parseAsync({
                data: inResult.value,
                path: ctx.path,
                parent: ctx
              });
            }
          };
          return handleAsync();
        } else {
          const inResult = this._def.in._parseSync({
            data: ctx.data,
            path: ctx.path,
            parent: ctx
          });
          if (inResult.status === "aborted")
            return INVALID;
          if (inResult.status === "dirty") {
            status.dirty();
            return {
              status: "dirty",
              value: inResult.value
            };
          } else {
            return this._def.out._parseSync({
              data: inResult.value,
              path: ctx.path,
              parent: ctx
            });
          }
        }
      }
      static create(a, b) {
        return new ZodPipeline({
          in: a,
          out: b,
          typeName: ZodFirstPartyTypeKind.ZodPipeline
        });
      }
    };
    ZodReadonly = class ZodReadonly extends ZodType {
      _parse(input) {
        const result = this._def.innerType._parse(input);
        const freeze = (data) => {
          if (isValid(data)) {
            data.value = Object.freeze(data.value);
          }
          return data;
        };
        return isAsync(result) ? result.then((data) => freeze(data)) : freeze(result);
      }
      unwrap() {
        return this._def.innerType;
      }
    };
    ZodReadonly.create = (type, params) => {
      return new ZodReadonly({
        innerType: type,
        typeName: ZodFirstPartyTypeKind.ZodReadonly,
        ...processCreateParams(params)
      });
    };
    late = {
      object: ZodObject.lazycreate
    };
    (function(ZodFirstPartyTypeKind2) {
      ZodFirstPartyTypeKind2["ZodString"] = "ZodString";
      ZodFirstPartyTypeKind2["ZodNumber"] = "ZodNumber";
      ZodFirstPartyTypeKind2["ZodNaN"] = "ZodNaN";
      ZodFirstPartyTypeKind2["ZodBigInt"] = "ZodBigInt";
      ZodFirstPartyTypeKind2["ZodBoolean"] = "ZodBoolean";
      ZodFirstPartyTypeKind2["ZodDate"] = "ZodDate";
      ZodFirstPartyTypeKind2["ZodSymbol"] = "ZodSymbol";
      ZodFirstPartyTypeKind2["ZodUndefined"] = "ZodUndefined";
      ZodFirstPartyTypeKind2["ZodNull"] = "ZodNull";
      ZodFirstPartyTypeKind2["ZodAny"] = "ZodAny";
      ZodFirstPartyTypeKind2["ZodUnknown"] = "ZodUnknown";
      ZodFirstPartyTypeKind2["ZodNever"] = "ZodNever";
      ZodFirstPartyTypeKind2["ZodVoid"] = "ZodVoid";
      ZodFirstPartyTypeKind2["ZodArray"] = "ZodArray";
      ZodFirstPartyTypeKind2["ZodObject"] = "ZodObject";
      ZodFirstPartyTypeKind2["ZodUnion"] = "ZodUnion";
      ZodFirstPartyTypeKind2["ZodDiscriminatedUnion"] = "ZodDiscriminatedUnion";
      ZodFirstPartyTypeKind2["ZodIntersection"] = "ZodIntersection";
      ZodFirstPartyTypeKind2["ZodTuple"] = "ZodTuple";
      ZodFirstPartyTypeKind2["ZodRecord"] = "ZodRecord";
      ZodFirstPartyTypeKind2["ZodMap"] = "ZodMap";
      ZodFirstPartyTypeKind2["ZodSet"] = "ZodSet";
      ZodFirstPartyTypeKind2["ZodFunction"] = "ZodFunction";
      ZodFirstPartyTypeKind2["ZodLazy"] = "ZodLazy";
      ZodFirstPartyTypeKind2["ZodLiteral"] = "ZodLiteral";
      ZodFirstPartyTypeKind2["ZodEnum"] = "ZodEnum";
      ZodFirstPartyTypeKind2["ZodEffects"] = "ZodEffects";
      ZodFirstPartyTypeKind2["ZodNativeEnum"] = "ZodNativeEnum";
      ZodFirstPartyTypeKind2["ZodOptional"] = "ZodOptional";
      ZodFirstPartyTypeKind2["ZodNullable"] = "ZodNullable";
      ZodFirstPartyTypeKind2["ZodDefault"] = "ZodDefault";
      ZodFirstPartyTypeKind2["ZodCatch"] = "ZodCatch";
      ZodFirstPartyTypeKind2["ZodPromise"] = "ZodPromise";
      ZodFirstPartyTypeKind2["ZodBranded"] = "ZodBranded";
      ZodFirstPartyTypeKind2["ZodPipeline"] = "ZodPipeline";
      ZodFirstPartyTypeKind2["ZodReadonly"] = "ZodReadonly";
    })(ZodFirstPartyTypeKind || (ZodFirstPartyTypeKind = {}));
    stringType = ZodString.create;
    numberType = ZodNumber.create;
    nanType = ZodNaN.create;
    bigIntType = ZodBigInt.create;
    booleanType = ZodBoolean.create;
    dateType = ZodDate.create;
    symbolType = ZodSymbol.create;
    undefinedType = ZodUndefined.create;
    nullType = ZodNull.create;
    anyType = ZodAny.create;
    unknownType = ZodUnknown.create;
    neverType = ZodNever.create;
    voidType = ZodVoid.create;
    arrayType = ZodArray.create;
    objectType = ZodObject.create;
    strictObjectType = ZodObject.strictCreate;
    unionType = ZodUnion.create;
    discriminatedUnionType = ZodDiscriminatedUnion.create;
    intersectionType = ZodIntersection.create;
    tupleType = ZodTuple.create;
    recordType = ZodRecord.create;
    mapType = ZodMap.create;
    setType = ZodSet.create;
    functionType = ZodFunction.create;
    lazyType = ZodLazy.create;
    literalType = ZodLiteral.create;
    enumType = ZodEnum.create;
    nativeEnumType = ZodNativeEnum.create;
    promiseType = ZodPromise.create;
    effectsType = ZodEffects.create;
    optionalType = ZodOptional.create;
    nullableType = ZodNullable.create;
    preprocessType = ZodEffects.createWithPreprocess;
    pipelineType = ZodPipeline.create;
    coerce = {
      string: (arg) => ZodString.create({ ...arg, coerce: true }),
      number: (arg) => ZodNumber.create({ ...arg, coerce: true }),
      boolean: (arg) => ZodBoolean.create({
        ...arg,
        coerce: true
      }),
      bigint: (arg) => ZodBigInt.create({ ...arg, coerce: true }),
      date: (arg) => ZodDate.create({ ...arg, coerce: true })
    };
    NEVER = INVALID;
  });

  // node_modules/zod/v3/external.js
  var exports_external = {};
  __export(exports_external, {
    void: () => voidType,
    util: () => util,
    unknown: () => unknownType,
    union: () => unionType,
    undefined: () => undefinedType,
    tuple: () => tupleType,
    transformer: () => effectsType,
    symbol: () => symbolType,
    string: () => stringType,
    strictObject: () => strictObjectType,
    setErrorMap: () => setErrorMap,
    set: () => setType,
    record: () => recordType,
    quotelessJson: () => quotelessJson,
    promise: () => promiseType,
    preprocess: () => preprocessType,
    pipeline: () => pipelineType,
    ostring: () => ostring,
    optional: () => optionalType,
    onumber: () => onumber,
    oboolean: () => oboolean,
    objectUtil: () => objectUtil,
    object: () => objectType,
    number: () => numberType,
    nullable: () => nullableType,
    null: () => nullType,
    never: () => neverType,
    nativeEnum: () => nativeEnumType,
    nan: () => nanType,
    map: () => mapType,
    makeIssue: () => makeIssue,
    literal: () => literalType,
    lazy: () => lazyType,
    late: () => late,
    isValid: () => isValid,
    isDirty: () => isDirty,
    isAsync: () => isAsync,
    isAborted: () => isAborted,
    intersection: () => intersectionType,
    instanceof: () => instanceOfType,
    getParsedType: () => getParsedType,
    getErrorMap: () => getErrorMap,
    function: () => functionType,
    enum: () => enumType,
    effect: () => effectsType,
    discriminatedUnion: () => discriminatedUnionType,
    defaultErrorMap: () => en_default,
    datetimeRegex: () => datetimeRegex,
    date: () => dateType,
    custom: () => custom,
    coerce: () => coerce,
    boolean: () => booleanType,
    bigint: () => bigIntType,
    array: () => arrayType,
    any: () => anyType,
    addIssueToContext: () => addIssueToContext,
    ZodVoid: () => ZodVoid,
    ZodUnknown: () => ZodUnknown,
    ZodUnion: () => ZodUnion,
    ZodUndefined: () => ZodUndefined,
    ZodType: () => ZodType,
    ZodTuple: () => ZodTuple,
    ZodTransformer: () => ZodEffects,
    ZodSymbol: () => ZodSymbol,
    ZodString: () => ZodString,
    ZodSet: () => ZodSet,
    ZodSchema: () => ZodType,
    ZodRecord: () => ZodRecord,
    ZodReadonly: () => ZodReadonly,
    ZodPromise: () => ZodPromise,
    ZodPipeline: () => ZodPipeline,
    ZodParsedType: () => ZodParsedType,
    ZodOptional: () => ZodOptional,
    ZodObject: () => ZodObject,
    ZodNumber: () => ZodNumber,
    ZodNullable: () => ZodNullable,
    ZodNull: () => ZodNull,
    ZodNever: () => ZodNever,
    ZodNativeEnum: () => ZodNativeEnum,
    ZodNaN: () => ZodNaN,
    ZodMap: () => ZodMap,
    ZodLiteral: () => ZodLiteral,
    ZodLazy: () => ZodLazy,
    ZodIssueCode: () => ZodIssueCode,
    ZodIntersection: () => ZodIntersection,
    ZodFunction: () => ZodFunction,
    ZodFirstPartyTypeKind: () => ZodFirstPartyTypeKind,
    ZodError: () => ZodError,
    ZodEnum: () => ZodEnum,
    ZodEffects: () => ZodEffects,
    ZodDiscriminatedUnion: () => ZodDiscriminatedUnion,
    ZodDefault: () => ZodDefault,
    ZodDate: () => ZodDate,
    ZodCatch: () => ZodCatch,
    ZodBranded: () => ZodBranded,
    ZodBoolean: () => ZodBoolean,
    ZodBigInt: () => ZodBigInt,
    ZodArray: () => ZodArray,
    ZodAny: () => ZodAny,
    Schema: () => ZodType,
    ParseStatus: () => ParseStatus,
    OK: () => OK,
    NEVER: () => NEVER,
    INVALID: () => INVALID,
    EMPTY_PATH: () => EMPTY_PATH,
    DIRTY: () => DIRTY,
    BRAND: () => BRAND
  });
  var init_external = __esm(() => {
    init_errors();
    init_parseUtil();
    init_typeAliases();
    init_util();
    init_types();
    init_ZodError();
  });

  // node_modules/zod/index.js
  var init_zod = __esm(() => {
    init_external();
    init_external();
  });

  // src/lib/pixel/validators.ts
  function assertJsonSize(raw, maxBytes, label = "JSON") {
    if (raw.length > maxBytes) {
      throw new ValidationError(`${label} exceeds ${maxBytes} bytes (got ${raw.length} chars)`);
    }
  }
  function parseJsonWithSchema(raw, schema, opts) {
    assertJsonSize(raw, opts.maxBytes, opts.label ?? "JSON");
    let value;
    try {
      value = JSON.parse(raw);
    } catch {
      throw new ValidationError(`${opts.label ?? "JSON"}: malformed JSON`);
    }
    const parsed = schema.safeParse(value);
    if (!parsed.success) {
      throw new ValidationError(`${opts.label ?? "JSON"}: schema rejected`, parsed.error.flatten());
    }
    return value;
  }
  function tryParseJsonWithSchema(raw, schema, opts) {
    try {
      return parseJsonWithSchema(raw, schema, opts);
    } catch {
      return null;
    }
  }
  function parseOtsSignatureJson(signatureJson) {
    return tryParseJsonWithSchema(signatureJson, otsSignatureSchema, {
      maxBytes: MAX_SIGNATURE_JSON_BYTES
    });
  }
  function parseMldsaSignatureJson(signatureJson) {
    return tryParseJsonWithSchema(signatureJson, mldsaSignatureSchema, {
      maxBytes: MAX_SIGNATURE_JSON_BYTES
    });
  }
  function parseSignatureEnvelope(signatureJson) {
    return tryParseJsonWithSchema(signatureJson, signatureEnvelopeSchema, {
      maxBytes: MAX_SIGNATURE_JSON_BYTES
    });
  }
  var OTS_LEAF_COUNT = 32, OTS_AUTH_DEPTH = 5, OTS_MSG_BITS = 256, MAX_SIGNATURE_JSON_BYTES = 65536, MAX_HEX_FIELD = 16384, hexString, pixAddress, otsSignatureSchema, mldsaSignatureSchema, signatureEnvelopeSchema, otsLeafPeekSchema, txInputSchema, txOutputSchema, transactionBase, transactionSchema, blockTransactionSchema, sequencerRecordSchema, jsonRpcRequestSchema, ValidationError;
  var init_validators = __esm(() => {
    init_zod();
    hexString = exports_external.string().regex(/^[0-9a-fA-F]+$/, "expected hex").max(MAX_HEX_FIELD);
    pixAddress = exports_external.string().regex(/^pix1[a-f0-9]{38}$/, "invalid pix1 address");
    otsSignatureSchema = exports_external.object({
      alg: exports_external.literal("PIX-HASH-OTS-128"),
      leafIndex: exports_external.number().int().min(0).max(OTS_LEAF_COUNT - 1),
      leafPublicKey: hexString,
      authPath: exports_external.array(hexString).length(OTS_AUTH_DEPTH),
      revealed: exports_external.array(exports_external.string().min(1).max(128)).length(OTS_MSG_BITS),
      complements: exports_external.array(exports_external.string().length(64)).length(OTS_MSG_BITS),
      pubCommit: exports_external.string().optional()
    }).strict();
    mldsaSignatureSchema = exports_external.object({
      alg: exports_external.literal("PIX-ML-DSA-65"),
      sig: hexString.min(64).max(MAX_HEX_FIELD)
    }).strict();
    signatureEnvelopeSchema = exports_external.union([otsSignatureSchema, mldsaSignatureSchema]);
    otsLeafPeekSchema = exports_external.object({
      alg: exports_external.string(),
      leafIndex: exports_external.number().int().optional()
    });
    txInputSchema = exports_external.object({
      txid: exports_external.string().min(1).max(256),
      vout: exports_external.number().int().min(0).max(1e6),
      signature: exports_external.string().max(MAX_SIGNATURE_JSON_BYTES).optional(),
      publicKey: hexString.optional()
    });
    txOutputSchema = exports_external.object({
      address: pixAddress,
      amount: exports_external.number().finite().positive().max(Number.MAX_SAFE_INTEGER)
    });
    transactionBase = {
      txid: exports_external.string().min(1).max(256),
      outputs: exports_external.array(txOutputSchema).min(1).max(64),
      metadata: exports_external.object({
        description: exports_external.string().max(2048).optional(),
        recipientLabel: exports_external.string().max(256).optional(),
        reference: exports_external.string().max(256).optional(),
        kind: exports_external.enum(["gift", "record"]).optional()
      }).strict(),
      commitment: hexString,
      state: exports_external.enum(["superposition", "revealed", "final"]),
      privacy: exports_external.enum(["public", "private", "selective"]).optional(),
      timestamp: exports_external.number().finite(),
      lightSequence: exports_external.number().int().optional(),
      revealedAt: exports_external.number().finite().optional()
    };
    transactionSchema = exports_external.object({
      ...transactionBase,
      inputs: exports_external.array(txInputSchema).min(1).max(64)
    });
    blockTransactionSchema = exports_external.object({
      ...transactionBase,
      inputs: exports_external.array(txInputSchema).max(64)
    });
    sequencerRecordSchema = exports_external.object({
      kind: exports_external.enum(["sequencer-join", "sequencer-leave", "sequencer-bond-join"]),
      address: pixAddress,
      publicKey: hexString,
      scheme: exports_external.enum(["PIX-HASH-OTS-128", "PIX-ML-DSA-65"]),
      includedAt: exports_external.number().int().min(0),
      possession: exports_external.string().min(1).max(262144),
      authorizedBy: pixAddress,
      authorization: exports_external.string().min(1).max(262144),
      bondUnits: exports_external.number().int().min(0).optional()
    }).strict();
    jsonRpcRequestSchema = exports_external.object({
      jsonrpc: exports_external.literal("2.0"),
      id: exports_external.union([exports_external.string(), exports_external.number(), exports_external.null()]).optional(),
      method: exports_external.string().min(1).max(128),
      params: exports_external.array(exports_external.unknown()).max(32).optional()
    });
    ValidationError = class ValidationError extends Error {
      details;
      constructor(message, details) {
        super(message);
        this.details = details;
        this.name = "ValidationError";
      }
    };
  });

  // src/lib/pixel/crypto.ts
  var exports_crypto = {};
  __export(exports_crypto, {
    verifyLightFull: () => verifyLightFull,
    verifyLight: () => verifyLight,
    signLightFull: () => signLightFull,
    sha512SyncHex: () => sha512SyncHex,
    sha512Sync: () => sha512Sync,
    sha512Hex: () => sha512Hex,
    sha512: () => sha5122,
    restoreLightKeypair: () => restoreLightKeypair,
    randomBytes: () => randomBytes2,
    publicKeyMatchesAddress: () => publicKeyMatchesAddress,
    parseOtsLeafIndex: () => parseOtsLeafIndex,
    otsUsageKey: () => otsUsageKey,
    otsSignedPayload: () => otsSignedPayload,
    isPixelAddress: () => isPixelAddress,
    hexToBytes: () => hexToBytes,
    generateLightKeypair: () => generateLightKeypair,
    concatBytes: () => concatBytes2,
    canonicalizeHex: () => canonicalizeHex,
    bytesToHex: () => bytesToHex,
    assertPixelAddress: () => assertPixelAddress,
    asBufferSource: () => asBufferSource,
    addressFromPublicKey: () => addressFromPublicKey,
    OTS_SIG_DOMAIN: () => OTS_SIG_DOMAIN,
    OTS_LEAF_COUNT: () => OTS_LEAF_COUNT2,
    OTS_CURSOR_UNKNOWN: () => OTS_CURSOR_UNKNOWN
  });
  function bytesToHex(bytes) {
    return Array.from(bytes).map((b) => b.toString(16).padStart(2, "0")).join("");
  }
  function canonicalizeHex(hex) {
    if (typeof hex !== "string")
      throw new Error("canonicalizeHex: expected string");
    const normalized = hex.startsWith("0x") || hex.startsWith("0X") ? hex.slice(2) : hex;
    if (normalized.length === 0)
      return "";
    if (!/^[0-9a-fA-F]+$/.test(normalized)) {
      throw new Error(`canonicalizeHex: non-hex input (${normalized.slice(0, 24)}…)`);
    }
    if (normalized.length % 2 !== 0) {
      throw new Error(`canonicalizeHex: odd length (${normalized.length})`);
    }
    return normalized.toLowerCase();
  }
  function hexToBytes(hex) {
    if (typeof hex !== "string")
      throw new Error("hexToBytes: expected string");
    const normalized = hex.startsWith("0x") || hex.startsWith("0X") ? hex.slice(2) : hex;
    if (normalized.length === 0)
      return new Uint8Array(0);
    if (!/^[0-9a-fA-F]+$/.test(normalized)) {
      throw new Error(`hexToBytes: non-hex input (${normalized.slice(0, 24)}…)`);
    }
    const lower = normalized.toLowerCase();
    const clean2 = lower.length % 2 === 0 ? lower : `0${lower}`;
    const out = new Uint8Array(clean2.length / 2);
    for (let i = 0;i < out.length; i++) {
      out[i] = parseInt(clean2.slice(i * 2, i * 2 + 2), 16);
    }
    return out;
  }
  function concatBytes2(...parts) {
    const len = parts.reduce((n, p) => n + p.length, 0);
    const out = new Uint8Array(len);
    let offset = 0;
    for (const part of parts) {
      out.set(part, offset);
      offset += part.length;
    }
    return out;
  }
  async function sha5122(data) {
    const bytes = typeof data === "string" ? textEncoder.encode(data) : data;
    const digest = await crypto.subtle.digest("SHA-512", bytes);
    return new Uint8Array(digest);
  }
  async function sha512Hex(data) {
    return bytesToHex(await sha5122(data));
  }
  function sha512Sync(data) {
    const bytes = typeof data === "string" ? textEncoder.encode(data) : data;
    return sha512(bytes);
  }
  function sha512SyncHex(data) {
    return bytesToHex(sha512Sync(data));
  }
  function asBufferSource(bytes) {
    return bytes.buffer instanceof ArrayBuffer ? bytes : new Uint8Array(bytes);
  }
  function randomBytes2(length) {
    const out = new Uint8Array(length);
    crypto.getRandomValues(out);
    return out;
  }
  async function addressFromPublicKey(publicKey) {
    const pk = canonicalizeHex(publicKey);
    const digest = sha512SyncHex(`pix-addr|${pk}`);
    return `pix1${digest.slice(0, 38)}`;
  }
  function isPixelAddress(address) {
    return /^pix1[a-f0-9]{38}$/.test(address);
  }
  function assertPixelAddress(address, label = "address") {
    if (!isPixelAddress(address)) {
      throw new Error(`Invalid ${label}: expected pix1 + 38 hex chars (got ${JSON.stringify(address.slice(0, 48))})`);
    }
  }
  function otsSignedPayload(message) {
    return `${OTS_SIG_DOMAIN}${message.length}:${message}`;
  }
  function otsPayload(message) {
    return otsSignedPayload(message);
  }
  function hashChainSync(seed, label) {
    return sha512Sync(concatBytes2(seed, textEncoder.encode(label)));
  }
  function deriveLeafSeedSync(master, index) {
    return sha512Sync(concatBytes2(master, textEncoder.encode(`ots-leaf|${index}`))).slice(0, 32);
  }
  function leafMaterialSync(master, index) {
    const s = deriveLeafSeedSync(master, index);
    const privatePairs = [];
    const publicParts = [];
    for (let i = 0;i < MSG_BITS; i++) {
      const zero = hashChainSync(s, `sk|${i}|0`);
      const one = hashChainSync(s, `sk|${i}|1`);
      privatePairs.push([bytesToHex(zero.slice(0, CHUNK)), bytesToHex(one.slice(0, CHUNK))]);
      const pz = sha512SyncHex(zero.slice(0, CHUNK));
      const po = sha512SyncHex(one.slice(0, CHUNK));
      publicParts.push(`${pz.slice(0, 64)}${po.slice(0, 64)}`);
    }
    const leafPublicKey = sha512SyncHex(publicParts.join("|"));
    return { privatePairs, leafPublicKey };
  }
  async function leafMaterial(master, index) {
    return leafMaterialSync(master, index);
  }
  function merkleRootFromLeavesSync(leaves) {
    if (leaves.length === 0)
      throw new Error("empty merkle");
    let layer = [...leaves];
    const layers = [layer];
    while (layer.length > 1) {
      const next = [];
      for (let i = 0;i < layer.length; i += 2) {
        const left = layer[i];
        const right = layer[i + 1] ?? left;
        next.push(sha512SyncHex(`ots-merkle|${left}|${right}`));
      }
      layer = next;
      layers.push(layer);
    }
    return { root: layer[0], layers };
  }
  function authPathFor(layers, index) {
    const path = [];
    let i = index;
    for (let level = 0;level < layers.length - 1; level++) {
      const layer = layers[level];
      const sibling = i % 2 === 0 ? layer[i + 1] ?? layer[i] : layer[i - 1];
      path.push(sibling);
      i = Math.floor(i / 2);
    }
    return path;
  }
  function climbMerkleSync(leaf, index, authPath) {
    let hash = leaf;
    let i = index;
    for (const sibling of authPath) {
      if (i % 2 === 0) {
        hash = sha512SyncHex(`ots-merkle|${hash}|${sibling}`);
      } else {
        hash = sha512SyncHex(`ots-merkle|${sibling}|${hash}`);
      }
      i = Math.floor(i / 2);
    }
    return hash;
  }
  async function generateLightKeypair(seed) {
    const s = seed ?? randomBytes2(32);
    const leafPublicKeys = [];
    let firstPairs = [];
    for (let i = 0;i < OTS_LEAF_COUNT2; i++) {
      const leaf = leafMaterialSync(s, i);
      leafPublicKeys.push(leaf.leafPublicKey);
      if (i === 0)
        firstPairs = leaf.privatePairs;
    }
    const { root } = merkleRootFromLeavesSync(leafPublicKeys);
    const address = await addressFromPublicKey(root);
    return {
      scheme: "PIX-HASH-OTS-128",
      seed: bytesToHex(s),
      publicKey: root,
      address,
      nextLeaf: 0,
      leafCount: OTS_LEAF_COUNT2,
      leafPublicKeys,
      privatePairs: firstPairs
    };
  }
  async function restoreLightKeypair(seed, nextLeaf) {
    const bytes = typeof seed === "string" ? hexToBytes(seed) : seed;
    const kp = await generateLightKeypair(bytes);
    if (nextLeaf === OTS_CURSOR_UNKNOWN) {
      kp.nextLeaf = kp.leafCount;
      return kp;
    }
    if (!Number.isInteger(nextLeaf) || nextLeaf < 0 || nextLeaf > kp.leafCount) {
      throw new Error(`restoreLightKeypair requires an explicit leaf cursor (got ${String(nextLeaf)}); use OTS_CURSOR_UNKNOWN to fail closed`);
    }
    kp.nextLeaf = nextLeaf;
    if (nextLeaf < kp.leafCount) {
      const leaf = await leafMaterial(bytes, nextLeaf);
      kp.privatePairs = leaf.privatePairs;
    }
    return kp;
  }
  async function verifyLight(_message, _signatureJson, _publicKey) {
    return false;
  }
  async function signLightFull(message, keypair) {
    if (keypair.scheme === "PIX-ML-DSA-65") {
      throw new Error("Use signPixel for PIX-ML-DSA-65 keypairs");
    }
    if (keypair.nextLeaf >= keypair.leafCount) {
      throw new Error(`OTS_EXHAUSTED: PIX-HASH-OTS-128 window (${keypair.leafCount} leaves) used up — rotate wallet`);
    }
    const master = hexToBytes(keypair.seed);
    const leafIndex = keypair.nextLeaf;
    const { privatePairs, leafPublicKey } = leafMaterialSync(master, leafIndex);
    if (leafPublicKey !== keypair.leafPublicKeys[leafIndex]) {
      throw new Error("OTS leaf mismatch — corrupt key material");
    }
    const digest = sha512Sync(otsPayload(message));
    const bits = digest.slice(0, MSG_BITS / 8);
    const revealed = [];
    const complements = [];
    for (let i = 0;i < MSG_BITS; i++) {
      const byte = bits[Math.floor(i / 8)];
      const bit = byte >> 7 - i % 8 & 1;
      const other = 1 - bit;
      revealed.push(privatePairs[i][bit]);
      complements.push(sha512SyncHex(hexToBytes(privatePairs[i][other])).slice(0, 64));
    }
    const { layers } = merkleRootFromLeavesSync(keypair.leafPublicKeys);
    const authPath = authPathFor(layers, leafIndex);
    keypair.nextLeaf = leafIndex + 1;
    if (keypair.nextLeaf < keypair.leafCount) {
      const next = leafMaterialSync(master, keypair.nextLeaf);
      keypair.privatePairs = next.privatePairs;
    }
    return JSON.stringify({
      alg: "PIX-HASH-OTS-128",
      leafIndex,
      leafPublicKey,
      authPath,
      revealed,
      complements
    });
  }
  async function verifyLightFull(message, signatureJson, publicKey) {
    try {
      const sig = parseOtsSignatureJson(signatureJson);
      if (!sig)
        return false;
      if (sig.pubCommit && !sig.complements)
        return false;
      const digest = sha512Sync(otsPayload(message));
      const bits = digest.slice(0, MSG_BITS / 8);
      const publicParts = [];
      for (let i = 0;i < MSG_BITS; i++) {
        const byte = bits[Math.floor(i / 8)];
        const bit = byte >> 7 - i % 8 & 1;
        const revealedHash = sha512SyncHex(hexToBytes(sig.revealed[i])).slice(0, 64);
        const complement = sig.complements[i];
        if (bit === 0) {
          publicParts.push(`${revealedHash}${complement}`);
        } else {
          publicParts.push(`${complement}${revealedHash}`);
        }
      }
      const expectedDepth = Math.log2(OTS_LEAF_COUNT2);
      if (!Number.isInteger(sig.leafIndex) || sig.leafIndex < 0)
        return false;
      if (sig.leafIndex >= OTS_LEAF_COUNT2)
        return false;
      if (sig.authPath.length !== expectedDepth)
        return false;
      if (sig.revealed.length !== MSG_BITS || sig.complements.length !== MSG_BITS)
        return false;
      const rebuiltLeaf = sha512SyncHex(publicParts.join("|"));
      if (rebuiltLeaf !== sig.leafPublicKey)
        return false;
      const root = climbMerkleSync(sig.leafPublicKey, sig.leafIndex, sig.authPath);
      return root === canonicalizeHex(publicKey);
    } catch {
      return false;
    }
  }
  async function publicKeyMatchesAddress(publicKey, address) {
    return await addressFromPublicKey(publicKey) === address;
  }
  function parseOtsLeafIndex(signatureJson) {
    try {
      if (signatureJson.length > MAX_SIGNATURE_JSON_BYTES)
        return null;
      const sig = parseOtsSignatureJson(signatureJson);
      if (sig)
        return sig.leafIndex;
      if (parseMldsaSignatureJson(signatureJson))
        return null;
      return null;
    } catch {
      return null;
    }
  }
  function otsUsageKey(publicKey, leafIndex) {
    return `${publicKey}:${leafIndex}`;
  }
  var textEncoder, OTS_LEAF_COUNT2 = 32, MSG_BITS = 256, CHUNK = 32, OTS_SIG_DOMAIN = "pix-sig|PIX-HASH-OTS-128|", OTS_CURSOR_UNKNOWN = -1;
  var init_crypto = __esm(() => {
    init_sha2();
    init_validators();
    textEncoder = new TextEncoder;
  });

  // node_modules/@noble/curves/utils.js
  function abool(value, title = "") {
    if (typeof value !== "boolean") {
      const prefix = title && `"${title}" `;
      throw new TypeError(prefix + "expected boolean, got type=" + typeof value);
    }
    return value;
  }
  var init_utils2 = __esm(() => {
    /*! noble-curves - MIT License (c) 2022 Paul Miller (paulmillr.com) */
  });

  // node_modules/@noble/hashes/sha3.js
  function keccakP(s, rounds = 24) {
    anumber(rounds, "rounds");
    if (rounds < 1 || rounds > 24)
      throw new Error('"rounds" expected integer 1..24');
    const B = new Uint32Array(5 * 2);
    for (let round = 24 - rounds;round < 24; round++) {
      for (let x = 0;x < 10; x++)
        B[x] = s[x] ^ s[x + 10] ^ s[x + 20] ^ s[x + 30] ^ s[x + 40];
      for (let x = 0;x < 10; x += 2) {
        const idx1 = (x + 8) % 10;
        const idx0 = (x + 2) % 10;
        const B0 = B[idx0];
        const B1 = B[idx0 + 1];
        const Th = rotlH(B0, B1, 1) ^ B[idx1];
        const Tl = rotlL(B0, B1, 1) ^ B[idx1 + 1];
        for (let y = 0;y < 50; y += 10) {
          s[x + y] ^= Th;
          s[x + y + 1] ^= Tl;
        }
      }
      let curH = s[2];
      let curL = s[3];
      for (let t = 0;t < 24; t++) {
        const shift = SHA3_ROTL[t];
        const Th = rotlH(curH, curL, shift);
        const Tl = rotlL(curH, curL, shift);
        const PI = SHA3_PI[t];
        curH = s[PI];
        curL = s[PI + 1];
        s[PI] = Th;
        s[PI + 1] = Tl;
      }
      for (let y = 0;y < 50; y += 10) {
        const b0 = s[y], b1 = s[y + 1], b2 = s[y + 2], b3 = s[y + 3];
        s[y] ^= ~s[y + 2] & s[y + 4];
        s[y + 1] ^= ~s[y + 3] & s[y + 5];
        s[y + 2] ^= ~s[y + 4] & s[y + 6];
        s[y + 3] ^= ~s[y + 5] & s[y + 7];
        s[y + 4] ^= ~s[y + 6] & s[y + 8];
        s[y + 5] ^= ~s[y + 7] & s[y + 9];
        s[y + 6] ^= ~s[y + 8] & b0;
        s[y + 7] ^= ~s[y + 9] & b1;
        s[y + 8] ^= ~b0 & b2;
        s[y + 9] ^= ~b1 & b3;
      }
      s[0] ^= SHA3_IOTA_H[round];
      s[1] ^= SHA3_IOTA_L[round];
    }
    clean(B);
  }

  class Keccak {
    state;
    pos = 0;
    posOut = 0;
    finished = false;
    state32;
    destroyed = false;
    blockLen;
    suffix;
    outputLen;
    canXOF;
    enableXOF = false;
    rounds;
    constructor(blockLen, suffix, outputLen, enableXOF = false, rounds = 24) {
      this.blockLen = blockLen;
      this.suffix = suffix;
      this.outputLen = outputLen;
      this.enableXOF = enableXOF;
      this.canXOF = enableXOF;
      this.rounds = rounds;
      anumber(outputLen, "outputLen");
      if (!(0 < blockLen && blockLen < 200))
        throw new Error("only keccak-f1600 function is supported");
      this.state = new Uint8Array(200);
      this.state32 = u32(this.state);
    }
    clone() {
      return this._cloneInto();
    }
    keccak() {
      swap32IfBE(this.state32);
      keccakP(this.state32, this.rounds);
      swap32IfBE(this.state32);
      this.posOut = 0;
      this.pos = 0;
    }
    update(data) {
      aexists(this);
      abytes(data);
      const { blockLen, state } = this;
      const len = data.length;
      for (let pos = 0;pos < len; ) {
        const take = Math.min(blockLen - this.pos, len - pos);
        for (let i = 0;i < take; i++)
          state[this.pos++] ^= data[pos++];
        if (this.pos === blockLen)
          this.keccak();
      }
      return this;
    }
    finish() {
      if (this.finished)
        return;
      this.finished = true;
      const { state, suffix, pos, blockLen } = this;
      state[pos] ^= suffix;
      if ((suffix & 128) !== 0 && pos === blockLen - 1)
        this.keccak();
      state[blockLen - 1] ^= 128;
      this.keccak();
    }
    writeInto(out) {
      aexists(this, false);
      abytes(out);
      this.finish();
      const bufferOut = this.state;
      const { blockLen } = this;
      for (let pos = 0, len = out.length;pos < len; ) {
        if (this.posOut >= blockLen)
          this.keccak();
        const take = Math.min(blockLen - this.posOut, len - pos);
        out.set(bufferOut.subarray(this.posOut, this.posOut + take), pos);
        this.posOut += take;
        pos += take;
      }
      return out;
    }
    xofInto(out) {
      if (!this.enableXOF)
        throw new Error("XOF is not possible for this instance");
      return this.writeInto(out);
    }
    xof(bytes) {
      anumber(bytes);
      return this.xofInto(new Uint8Array(bytes));
    }
    digestInto(out) {
      aoutput(out, this);
      if (this.finished)
        throw new Error("digest() was already called");
      this.writeInto(out.subarray(0, this.outputLen));
      this.destroy();
    }
    digest() {
      const out = new Uint8Array(this.outputLen);
      this.digestInto(out);
      return out;
    }
    destroy() {
      this.destroyed = true;
      clean(this.state);
    }
    _cloneInto(to) {
      const { blockLen, suffix, outputLen, rounds, enableXOF } = this;
      to ||= new Keccak(blockLen, suffix, outputLen, enableXOF, rounds);
      to.blockLen = blockLen;
      to.state32.set(this.state32);
      to.pos = this.pos;
      to.posOut = this.posOut;
      to.finished = this.finished;
      to.rounds = rounds;
      to.suffix = suffix;
      to.outputLen = outputLen;
      to.enableXOF = enableXOF;
      to.canXOF = this.canXOF;
      to.destroyed = this.destroyed;
      return to;
    }
  }
  var _0n, _1n, _2n, _7n, _256n, _0x71n, SHA3_PI, SHA3_ROTL, _SHA3_IOTA, IOTAS, SHA3_IOTA_H, SHA3_IOTA_L, rotlH = (h, l, s) => s > 32 ? rotlBH(h, l, s) : rotlSH(h, l, s), rotlL = (h, l, s) => s > 32 ? rotlBL(h, l, s) : rotlSL(h, l, s), genKeccak = (suffix, blockLen, outputLen, info = {}) => createHasher(() => new Keccak(blockLen, suffix, outputLen), info), keccak_256, genShake = (suffix, blockLen, outputLen, info = {}) => createHasher((opts = {}) => new Keccak(blockLen, suffix, opts.dkLen === undefined ? outputLen : opts.dkLen, true), info), shake128, shake256;
  var init_sha3 = __esm(() => {
    init__u64();
    init_utils();
    _0n = BigInt(0);
    _1n = BigInt(1);
    _2n = BigInt(2);
    _7n = BigInt(7);
    _256n = BigInt(256);
    _0x71n = BigInt(113);
    SHA3_PI = [];
    SHA3_ROTL = [];
    _SHA3_IOTA = [];
    for (let round = 0, R = _1n, x = 1, y = 0;round < 24; round++) {
      [x, y] = [y, (2 * x + 3 * y) % 5];
      SHA3_PI.push(2 * (5 * y + x));
      SHA3_ROTL.push((round + 1) * (round + 2) / 2 % 64);
      let t = _0n;
      for (let j = 0;j < 7; j++) {
        R = (R << _1n ^ (R >> _7n) * _0x71n) % _256n;
        if (R & _2n)
          t ^= _1n << (_1n << BigInt(j)) - _1n;
      }
      _SHA3_IOTA.push(t);
    }
    IOTAS = split(_SHA3_IOTA, true);
    SHA3_IOTA_H = IOTAS[0];
    SHA3_IOTA_L = IOTAS[1];
    keccak_256 = /* @__PURE__ */ genKeccak(1, 136, 32);
    shake128 = /* @__PURE__ */ genShake(31, 168, 16, /* @__PURE__ */ oidNist(11));
    shake256 = /* @__PURE__ */ genShake(31, 136, 32, /* @__PURE__ */ oidNist(12));
  });

  // node_modules/@noble/curves/abstract/fft.js
  function checkU32(n) {
    if (!Number.isSafeInteger(n) || n < 0 || n > 4294967295)
      throw new Error("wrong u32 integer:" + n);
    return n;
  }
  function isPowerOfTwo(x) {
    checkU32(x);
    return (x & x - 1) === 0 && x !== 0;
  }
  function reverseBits(n, bits) {
    checkU32(n);
    if (!Number.isSafeInteger(bits) || bits < 0 || bits > 32)
      throw new Error(`expected integer 0 <= bits <= 32, got ${bits}`);
    let reversed = 0;
    for (let i = 0;i < bits; i++, n >>>= 1)
      reversed = reversed << 1 | n & 1;
    return reversed >>> 0;
  }
  function log2(n) {
    checkU32(n);
    return 31 - Math.clz32(n);
  }
  function bitReversalInplace(values) {
    const n = values.length;
    if (!isPowerOfTwo(n))
      throw new Error("expected positive power-of-two length, got " + n);
    const bits = log2(n);
    for (let i = 0;i < n; i++) {
      const j = reverseBits(i, bits);
      if (i < j) {
        const tmp = values[i];
        values[i] = values[j];
        values[j] = tmp;
      }
    }
    return values;
  }
  var FFTCore = (F, coreOpts) => {
    const { N, roots, dit, invertButterflies = false, skipStages = 0, brp = true } = coreOpts;
    const bits = log2(N);
    if (!isPowerOfTwo(N))
      throw new Error("FFT: Polynomial size should be power of two");
    if (roots.length !== N)
      throw new Error(`FFT: wrong roots length: expected ${N}, got ${roots.length}`);
    const isDit = dit !== invertButterflies;
    return (values) => {
      if (values.length !== N)
        throw new Error("FFT: wrong Polynomial length");
      if (dit && brp)
        bitReversalInplace(values);
      for (let i = 0, g = 1;i < bits - skipStages; i++) {
        const s = dit ? i + 1 + skipStages : bits - i;
        const m = 1 << s;
        const m2 = m >> 1;
        const stride = N >> s;
        for (let k = 0;k < N; k += m) {
          for (let j = 0, grp = g++;j < m2; j++) {
            const rootPos = invertButterflies ? dit ? N - grp : grp : j * stride;
            const i0 = k + j;
            const i1 = k + j + m2;
            const omega = roots[rootPos];
            const b = values[i1];
            const a = values[i0];
            if (isDit) {
              const t = F.mul(b, omega);
              values[i0] = F.add(a, t);
              values[i1] = F.sub(a, t);
            } else if (invertButterflies) {
              values[i0] = F.add(b, a);
              values[i1] = F.mul(F.sub(b, a), omega);
            } else {
              values[i0] = F.add(a, b);
              values[i1] = F.mul(F.sub(a, b), omega);
            }
          }
        }
      }
      if (!dit && brp)
        bitReversalInplace(values);
      return values;
    };
  };
  var init_fft = () => {};

  // node_modules/@noble/post-quantum/utils.js
  function equalBytes(a, b) {
    if (a.length !== b.length)
      return false;
    let diff = 0;
    for (let i = 0;i < a.length; i++)
      diff |= a[i] ^ b[i];
    return diff === 0;
  }
  function validateOpts(opts) {
    if (Object.prototype.toString.call(opts) !== "[object Object]")
      throw new TypeError("expected valid options object");
  }
  function validateVerOpts(opts) {
    validateOpts(opts);
    if (opts.context !== undefined)
      abytes(opts.context, undefined, "opts.context");
  }
  function validateSigOpts(opts) {
    validateVerOpts(opts);
    if (opts.extraEntropy !== false && opts.extraEntropy !== undefined)
      abytes(opts.extraEntropy, undefined, "opts.extraEntropy");
  }
  function splitCoder(label, ...lengths) {
    const getLength = (c) => typeof c === "number" ? c : c.bytesLen;
    const bytesLen = lengths.reduce((sum, a) => sum + getLength(a), 0);
    return {
      bytesLen,
      encode: (bufs) => {
        const res = new Uint8Array(bytesLen);
        for (let i = 0, pos = 0;i < lengths.length; i++) {
          const c = lengths[i];
          const l = getLength(c);
          const b = typeof c === "number" ? bufs[i] : c.encode(bufs[i]);
          abytes(b, l, label);
          res.set(b, pos);
          if (typeof c !== "number")
            b.fill(0);
          pos += l;
        }
        return res;
      },
      decode: (buf) => {
        abytes(buf, bytesLen, label);
        const res = [];
        for (const c of lengths) {
          const l = getLength(c);
          const b = buf.subarray(0, l);
          res.push(typeof c === "number" ? b : c.decode(b));
          buf = buf.subarray(l);
        }
        return res;
      }
    };
  }
  function vecCoder(c, vecLen) {
    const coder = c;
    const bytesLen = vecLen * coder.bytesLen;
    return {
      bytesLen,
      encode: (u) => {
        if (u.length !== vecLen)
          throw new RangeError(`vecCoder.encode: wrong length=${u.length}. Expected: ${vecLen}`);
        const res = new Uint8Array(bytesLen);
        for (let i = 0, pos = 0;i < u.length; i++) {
          const b = coder.encode(u[i]);
          res.set(b, pos);
          b.fill(0);
          pos += b.length;
        }
        return res;
      },
      decode: (a) => {
        abytes(a, bytesLen);
        const r = [];
        for (let i = 0;i < a.length; i += coder.bytesLen)
          r.push(coder.decode(a.subarray(i, i + coder.bytesLen)));
        return r;
      }
    };
  }
  function cleanBytes(...list) {
    for (const t of list) {
      if (Array.isArray(t))
        for (const b of t)
          b.fill(0);
      else
        t.fill(0);
    }
  }
  function getMask(bits) {
    if (!Number.isSafeInteger(bits) || bits < 0 || bits > 32)
      throw new RangeError(`expected bits in [0..32], got ${bits}`);
    return bits === 32 ? 4294967295 : ~(-1 << bits) >>> 0;
  }
  function getMessage(msg, ctx = EMPTY) {
    abytes(msg);
    abytes(ctx);
    if (ctx.length > 255)
      throw new RangeError("context should be 255 bytes or less");
    return concatBytes(new Uint8Array([0, ctx.length]), ctx, msg);
  }
  function checkHash(hash, requiredStrength = 0) {
    if (!hash.oid || !equalBytes(hash.oid.subarray(0, 10), oidNistP))
      throw new Error("hash.oid is invalid: expected NIST hash");
    const collisionResistance = hash.outputLen * 8 / 2;
    if (requiredStrength > collisionResistance) {
      throw new Error("Pre-hash security strength too low: " + collisionResistance + ", required: " + requiredStrength);
    }
  }
  function getMessagePrehash(hash, msg, ctx = EMPTY) {
    abytes(msg);
    abytes(ctx);
    if (ctx.length > 255)
      throw new RangeError("context should be 255 bytes or less");
    const hashed = hash(msg);
    return concatBytes(new Uint8Array([1, ctx.length]), ctx, hash.oid, hashed);
  }
  var abytesDoc, randomBytes3, EMPTY, oidNistP;
  var init_utils3 = __esm(() => {
    init_utils();
    /*! noble-post-quantum - MIT License (c) 2024 Paul Miller (paulmillr.com) */
    abytesDoc = abytes;
    randomBytes3 = randomBytes;
    EMPTY = /* @__PURE__ */ Uint8Array.of();
    oidNistP = /* @__PURE__ */ Uint8Array.from([6, 9, 96, 134, 72, 1, 101, 3, 4, 2]);
  });

  // node_modules/@noble/post-quantum/_crystals.js
  var genCrystals = (opts) => {
    const { newPoly, N, Q, F, ROOT_OF_UNITY, brvBits, isKyber } = opts;
    const mod = (a, modulo = Q) => {
      const result = a % modulo | 0;
      return (result >= 0 ? result | 0 : modulo + result | 0) | 0;
    };
    const smod = (a, modulo = Q) => {
      const r = mod(a, modulo) | 0;
      return (r > modulo >> 1 ? r - modulo | 0 : r) | 0;
    };
    function getZettas() {
      const out = newPoly(N);
      for (let i = 0;i < N; i++) {
        const b = reverseBits(i, brvBits);
        const p = BigInt(ROOT_OF_UNITY) ** BigInt(b) % BigInt(Q);
        out[i] = Number(p) | 0;
      }
      return out;
    }
    const nttZetas = getZettas();
    const field = {
      add: (a, b) => mod((a | 0) + (b | 0)) | 0,
      sub: (a, b) => mod((a | 0) - (b | 0)) | 0,
      mul: (a, b) => mod((a | 0) * (b | 0)) | 0,
      inv: (_a) => {
        throw new Error("not implemented");
      }
    };
    const nttOpts = {
      N,
      roots: nttZetas,
      invertButterflies: true,
      skipStages: isKyber ? 1 : 0,
      brp: false
    };
    const dif = FFTCore(field, { dit: false, ...nttOpts });
    const dit = FFTCore(field, { dit: true, ...nttOpts });
    const NTT = {
      encode: (r) => {
        return dif(r);
      },
      decode: (r) => {
        dit(r);
        for (let i = 0;i < r.length; i++)
          r[i] = mod(F * r[i]);
        return r;
      }
    };
    const bitsCoder = (d, c) => {
      const mask = getMask(d);
      const bytesLen = d * (N / 8);
      return {
        bytesLen,
        encode: (poly_) => {
          const poly = poly_;
          const r = new Uint8Array(bytesLen);
          for (let i = 0, buf = 0, bufLen = 0, pos = 0;i < poly.length; i++) {
            buf |= (c.encode(poly[i]) & mask) << bufLen;
            bufLen += d;
            for (;bufLen >= 8; bufLen -= 8, buf >>= 8)
              r[pos++] = buf & getMask(bufLen);
          }
          return r;
        },
        decode: (bytes) => {
          const r = newPoly(N);
          for (let i = 0, buf = 0, bufLen = 0, pos = 0;i < bytes.length; i++) {
            buf |= bytes[i] << bufLen;
            bufLen += 8;
            for (;bufLen >= d; bufLen -= d, buf >>= d)
              r[pos++] = c.decode(buf & mask);
          }
          return r;
        }
      };
    };
    return {
      mod,
      smod,
      nttZetas,
      NTT: {
        encode: (r) => NTT.encode(r),
        decode: (r) => NTT.decode(r)
      },
      bitsCoder
    };
  }, createXofShake = (shake) => (seed, blockLen) => {
    if (!blockLen)
      blockLen = shake.blockLen;
    const _seed = new Uint8Array(seed.length + 2);
    _seed.set(seed);
    const seedLen = seed.length;
    const buf = new Uint8Array(blockLen);
    let h = shake.create({});
    let calls = 0;
    let xofs = 0;
    return {
      stats: () => ({ calls, xofs }),
      get: (x, y) => {
        _seed[seedLen + 0] = x;
        _seed[seedLen + 1] = y;
        h.destroy();
        h = shake.create({}).update(_seed);
        calls++;
        return () => {
          xofs++;
          return h.xofInto(buf);
        };
      },
      clean: () => {
        h.destroy();
        cleanBytes(buf, _seed);
      }
    };
  }, XOF128, XOF256;
  var init__crystals = __esm(() => {
    init_fft();
    init_sha3();
    init_utils3();
    /*! noble-post-quantum - MIT License (c) 2024 Paul Miller (paulmillr.com) */
    XOF128 = /* @__PURE__ */ createXofShake(shake128);
    XOF256 = /* @__PURE__ */ createXofShake(shake256);
  });

  // node_modules/@noble/post-quantum/ml-dsa.js
  function validateInternalOpts(opts) {
    validateOpts(opts);
    if (opts.externalMu !== undefined)
      abool(opts.externalMu, "opts.externalMu");
  }
  function RejNTTPoly(xof_) {
    const xof = xof_;
    const r = newPoly(N);
    for (let j = 0;j < N; ) {
      const b = xof();
      if (b.length % 3)
        throw new Error("RejNTTPoly: unaligned block");
      for (let i = 0;j < N && i <= b.length - 3; i += 3) {
        const t = (b[i + 0] | b[i + 1] << 8 | b[i + 2] << 16) & 8388607;
        if (t < Q)
          r[j++] = t;
      }
    }
    return r;
  }
  function getDilithium(opts_) {
    const opts = opts_;
    const { K, L, GAMMA1, GAMMA2, TAU, ETA, OMEGA } = opts;
    const { CRH_BYTES, TR_BYTES, C_TILDE_BYTES, XOF128: XOF1282, XOF256: XOF2562, securityLevel } = opts;
    if (![2, 4].includes(ETA))
      throw new Error("Wrong ETA");
    if (![1 << 17, 1 << 19].includes(GAMMA1))
      throw new Error("Wrong GAMMA1");
    if (![GAMMA2_1, GAMMA2_2].includes(GAMMA2))
      throw new Error("Wrong GAMMA2");
    const BETA = TAU * ETA;
    const decompose = (r) => {
      const rPlus = crystals.mod(r);
      const r0 = crystals.smod(rPlus, 2 * GAMMA2) | 0;
      if (rPlus - r0 === Q - 1)
        return { r1: 0 | 0, r0: r0 - 1 | 0 };
      const r1 = Math.floor((rPlus - r0) / (2 * GAMMA2)) | 0;
      return { r1, r0 };
    };
    const HighBits = (r) => decompose(r).r1;
    const LowBits = (r) => decompose(r).r0;
    const MakeHint = (z, r) => {
      const res0 = z <= GAMMA2 || z > Q - GAMMA2 || z === Q - GAMMA2 && r === 0 ? 0 : 1;
      return res0;
    };
    const UseHint = (h, r) => {
      const m = Math.floor((Q - 1) / (2 * GAMMA2));
      const { r1, r0 } = decompose(r);
      if (h === 1)
        return r0 > 0 ? crystals.mod(r1 + 1, m) | 0 : crystals.mod(r1 - 1, m) | 0;
      return r1 | 0;
    };
    const Power2Round = (r) => {
      const rPlus = crystals.mod(r);
      const r0 = crystals.smod(rPlus, 2 ** D) | 0;
      return { r1: Math.floor((rPlus - r0) / 2 ** D) | 0, r0 };
    };
    const hintCoder = {
      bytesLen: OMEGA + K,
      encode: (h_) => {
        const h = h_;
        if (h === false)
          throw new Error("hint.encode: hint is false");
        const res = new Uint8Array(OMEGA + K);
        for (let i = 0, k = 0;i < K; i++) {
          for (let j = 0;j < N; j++)
            if (h[i][j] !== 0)
              res[k++] = j;
          res[OMEGA + i] = k;
        }
        return res;
      },
      decode: (buf) => {
        const h = [];
        let k = 0;
        for (let i = 0;i < K; i++) {
          const hi = newPoly(N);
          if (buf[OMEGA + i] < k || buf[OMEGA + i] > OMEGA)
            return false;
          for (let j = k;j < buf[OMEGA + i]; j++) {
            if (j > k && buf[j] <= buf[j - 1])
              return false;
            hi[buf[j]] = 1;
          }
          k = buf[OMEGA + i];
          h.push(hi);
        }
        for (let j = k;j < OMEGA; j++)
          if (buf[j] !== 0)
            return false;
        return h;
      }
    };
    const ETACoder = polyCoder(ETA === 2 ? 3 : 4, (i) => ETA - i, (i) => {
      if (!(-ETA <= i && i <= ETA))
        throw new Error(`malformed key s1/s3 ${i} outside of ETA range [${-ETA}, ${ETA}]`);
      return i;
    });
    const T0Coder = polyCoder(13, (i) => (1 << D - 1) - i);
    const T1Coder = polyCoder(10);
    const ZCoder = polyCoder(GAMMA1 === 1 << 17 ? 18 : 20, (i) => crystals.smod(GAMMA1 - i));
    const W1Coder = polyCoder(GAMMA2 === GAMMA2_1 ? 6 : 4);
    const W1Vec = vecCoder(W1Coder, K);
    const publicCoder = splitCoder("publicKey", 32, vecCoder(T1Coder, K));
    const secretCoder = splitCoder("secretKey", 32, 32, TR_BYTES, vecCoder(ETACoder, L), vecCoder(ETACoder, K), vecCoder(T0Coder, K));
    const sigCoder = splitCoder("signature", C_TILDE_BYTES, vecCoder(ZCoder, L), hintCoder);
    const CoefFromHalfByte = ETA === 2 ? (n) => n < 15 ? 2 - n % 5 : false : (n) => n < 9 ? 4 - n : false;
    function RejBoundedPoly(xof_) {
      const xof = xof_;
      const r = newPoly(N);
      for (let j = 0;j < N; ) {
        const b = xof();
        for (let i = 0;j < N && i < b.length; i += 1) {
          const d1 = CoefFromHalfByte(b[i] & 15);
          const d2 = CoefFromHalfByte(b[i] >> 4 & 15);
          if (d1 !== false)
            r[j++] = d1;
          if (j < N && d2 !== false)
            r[j++] = d2;
        }
      }
      return r;
    }
    const SampleInBall = (seed) => {
      const pre = newPoly(N);
      const s = shake256.create({}).update(seed);
      const buf = new Uint8Array(shake256.blockLen);
      s.xofInto(buf);
      const masks = buf.slice(0, 8);
      for (let i = N - TAU, pos = 8, maskPos = 0, maskBit = 0;i < N; i++) {
        let b = i + 1;
        for (;b > i; ) {
          b = buf[pos++];
          if (pos < shake256.blockLen)
            continue;
          s.xofInto(buf);
          pos = 0;
        }
        pre[i] = pre[b];
        pre[b] = 1 - ((masks[maskPos] >> maskBit++ & 1) << 1);
        if (maskBit >= 8) {
          maskPos++;
          maskBit = 0;
        }
      }
      return pre;
    };
    const polyPowerRound = (p_) => {
      const p = p_;
      const res0 = newPoly(N);
      const res1 = newPoly(N);
      for (let i = 0;i < p.length; i++) {
        const { r0, r1 } = Power2Round(p[i]);
        res0[i] = r0;
        res1[i] = r1;
      }
      return { r0: res0, r1: res1 };
    };
    const polyUseHint = (u_, h_) => {
      const u = u_;
      const h = h_;
      for (let i = 0;i < N; i++)
        u[i] = UseHint(h[i], u[i]);
      return u;
    };
    const polyMakeHint = (a_, b_) => {
      const a = a_;
      const b = b_;
      const v = newPoly(N);
      let cnt = 0;
      for (let i = 0;i < N; i++) {
        const h = MakeHint(a[i], b[i]);
        v[i] = h;
        cnt += h;
      }
      return { v, cnt };
    };
    const signRandBytes = 32;
    const seedCoder = splitCoder("seed", 32, 64, 32);
    const internal = Object.freeze({
      info: Object.freeze({ type: "internal-ml-dsa" }),
      lengths: Object.freeze({
        secretKey: secretCoder.bytesLen,
        publicKey: publicCoder.bytesLen,
        seed: 32,
        signature: sigCoder.bytesLen,
        signRand: signRandBytes
      }),
      keygen: (seed) => {
        const seedDst = new Uint8Array(32 + 2);
        const randSeed = seed === undefined;
        if (randSeed)
          seed = randomBytes3(32);
        abytesDoc(seed, 32, "seed");
        seedDst.set(seed);
        if (randSeed)
          cleanBytes(seed);
        seedDst[32] = K;
        seedDst[33] = L;
        const [rho, rhoPrime, K_] = seedCoder.decode(shake256(seedDst, { dkLen: seedCoder.bytesLen }));
        const xofPrime = XOF2562(rhoPrime);
        const s1 = [];
        for (let i = 0;i < L; i++)
          s1.push(RejBoundedPoly(xofPrime.get(i & 255, i >> 8 & 255)));
        const s2 = [];
        for (let i = L;i < L + K; i++)
          s2.push(RejBoundedPoly(xofPrime.get(i & 255, i >> 8 & 255)));
        const s1Hat = s1.map((i) => crystals.NTT.encode(i.slice()));
        const t0 = [];
        const t1 = [];
        const xof = XOF1282(rho);
        const t = newPoly(N);
        for (let i = 0;i < K; i++) {
          cleanBytes(t);
          for (let j = 0;j < L; j++) {
            const aij = RejNTTPoly(xof.get(j, i));
            polyAdd(t, MultiplyNTTs(aij, s1Hat[j]));
          }
          crystals.NTT.decode(t);
          const { r0, r1 } = polyPowerRound(polyAdd(t, s2[i]));
          t0.push(r0);
          t1.push(r1);
        }
        const publicKey = publicCoder.encode([rho, t1]);
        const tr = shake256(publicKey, { dkLen: TR_BYTES });
        const secretKey = secretCoder.encode([rho, K_, tr, s1, s2, t0]);
        xof.clean();
        xofPrime.clean();
        cleanBytes(rho, rhoPrime, K_, s1, s2, s1Hat, t, t0, t1, tr, seedDst);
        return {
          publicKey,
          secretKey
        };
      },
      getPublicKey: (secretKey) => {
        const [rho, _K, _tr, s1, s2, _t0] = secretCoder.decode(secretKey);
        const xof = XOF1282(rho);
        const s1Hat = s1.map((p) => crystals.NTT.encode(p.slice()));
        const t1 = [];
        const tmp = newPoly(N);
        for (let i = 0;i < K; i++) {
          tmp.fill(0);
          for (let j = 0;j < L; j++) {
            const aij = RejNTTPoly(xof.get(j, i));
            polyAdd(tmp, MultiplyNTTs(aij, s1Hat[j]));
          }
          crystals.NTT.decode(tmp);
          polyAdd(tmp, s2[i]);
          const { r1 } = polyPowerRound(tmp);
          t1.push(r1);
        }
        xof.clean();
        cleanBytes(tmp, s1Hat, _t0, s1, s2);
        return publicCoder.encode([rho, t1]);
      },
      sign: (msg, secretKey, opts2 = {}) => {
        validateSigOpts(opts2);
        validateInternalOpts(opts2);
        let { extraEntropy: random, externalMu = false } = opts2;
        const [rho, _K, tr, s1, s2, t0] = secretCoder.decode(secretKey);
        const A = [];
        const xof = XOF1282(rho);
        for (let i = 0;i < K; i++) {
          const pv = [];
          for (let j = 0;j < L; j++)
            pv.push(RejNTTPoly(xof.get(j, i)));
          A.push(pv);
        }
        xof.clean();
        for (let i = 0;i < L; i++)
          crystals.NTT.encode(s1[i]);
        for (let i = 0;i < K; i++) {
          crystals.NTT.encode(s2[i]);
          crystals.NTT.encode(t0[i]);
        }
        const mu = externalMu ? msg : shake256.create({ dkLen: CRH_BYTES }).update(tr).update(msg).digest();
        const rnd = random === false ? new Uint8Array(32) : random === undefined ? randomBytes3(signRandBytes) : random;
        abytesDoc(rnd, 32, "extraEntropy");
        const rhoprime = shake256.create({ dkLen: CRH_BYTES }).update(_K).update(rnd).update(mu).digest();
        abytesDoc(rhoprime, CRH_BYTES);
        const x256 = XOF2562(rhoprime, ZCoder.bytesLen);
        main_loop:
          for (let kappa = 0;; ) {
            const y = [];
            for (let i = 0;i < L; i++, kappa++)
              y.push(ZCoder.decode(x256.get(kappa & 255, kappa >> 8)()));
            const z = y.map((i) => crystals.NTT.encode(i.slice()));
            const w = [];
            for (let i = 0;i < K; i++) {
              const wi = newPoly(N);
              for (let j = 0;j < L; j++)
                polyAdd(wi, MultiplyNTTs(A[i][j], z[j]));
              crystals.NTT.decode(wi);
              w.push(wi);
            }
            const w1 = w.map((j) => j.map(HighBits));
            const cTilde = shake256.create({ dkLen: C_TILDE_BYTES }).update(mu).update(W1Vec.encode(w1)).digest();
            const cHat = crystals.NTT.encode(SampleInBall(cTilde));
            const cs1 = s1.map((i) => MultiplyNTTs(i, cHat));
            for (let i = 0;i < L; i++) {
              polyAdd(crystals.NTT.decode(cs1[i]), y[i]);
              if (polyChknorm(cs1[i], GAMMA1 - BETA))
                continue main_loop;
            }
            let cnt = 0;
            const h = [];
            for (let i = 0;i < K; i++) {
              const cs2 = crystals.NTT.decode(MultiplyNTTs(s2[i], cHat));
              const r0 = polySub(w[i], cs2).map(LowBits);
              if (polyChknorm(r0, GAMMA2 - BETA))
                continue main_loop;
              const ct0 = crystals.NTT.decode(MultiplyNTTs(t0[i], cHat));
              if (polyChknorm(ct0, GAMMA2))
                continue main_loop;
              polyAdd(r0, ct0);
              const hint = polyMakeHint(r0, w1[i]);
              h.push(hint.v);
              cnt += hint.cnt;
            }
            if (cnt > OMEGA)
              continue;
            x256.clean();
            const res = sigCoder.encode([cTilde, cs1, h]);
            cleanBytes(cTilde, cs1, h, cHat, w1, w, z, y, rhoprime, s1, s2, t0, ...A);
            if (!externalMu)
              cleanBytes(mu);
            return res;
          }
        throw new Error("Unreachable code path reached, report this error");
      },
      verify: (sig, msg, publicKey, opts2 = {}) => {
        validateInternalOpts(opts2);
        const { externalMu = false } = opts2;
        const [rho, t1] = publicCoder.decode(publicKey);
        const tr = shake256(publicKey, { dkLen: TR_BYTES });
        if (sig.length !== sigCoder.bytesLen)
          return false;
        const [cTilde, z, h] = sigCoder.decode(sig);
        if (h === false)
          return false;
        for (let i = 0;i < L; i++)
          if (polyChknorm(z[i], GAMMA1 - BETA))
            return false;
        const mu = externalMu ? msg : shake256.create({ dkLen: CRH_BYTES }).update(tr).update(msg).digest();
        const c = crystals.NTT.encode(SampleInBall(cTilde));
        const zNtt = z.map((i) => i.slice());
        for (let i = 0;i < L; i++)
          crystals.NTT.encode(zNtt[i]);
        const wTick1 = [];
        const xof = XOF1282(rho);
        for (let i = 0;i < K; i++) {
          const ct12d = MultiplyNTTs(crystals.NTT.encode(polyShiftl(t1[i])), c);
          const Az = newPoly(N);
          for (let j = 0;j < L; j++) {
            const aij = RejNTTPoly(xof.get(j, i));
            polyAdd(Az, MultiplyNTTs(aij, zNtt[j]));
          }
          const wApprox = crystals.NTT.decode(polySub(Az, ct12d));
          wTick1.push(polyUseHint(wApprox, h[i]));
        }
        xof.clean();
        const c2 = shake256.create({ dkLen: C_TILDE_BYTES }).update(mu).update(W1Vec.encode(wTick1)).digest();
        for (const t of h) {
          const sum = t.reduce((acc, i) => acc + i, 0);
          if (!(sum <= OMEGA))
            return false;
        }
        for (const t of z)
          if (polyChknorm(t, GAMMA1 - BETA))
            return false;
        return equalBytes(cTilde, c2);
      }
    });
    return Object.freeze({
      info: Object.freeze({ type: "ml-dsa" }),
      internal,
      securityLevel,
      keygen: internal.keygen,
      lengths: internal.lengths,
      getPublicKey: internal.getPublicKey,
      sign: (msg, secretKey, opts2 = {}) => {
        validateSigOpts(opts2);
        const M = getMessage(msg, opts2.context);
        const res = internal.sign(M, secretKey, opts2);
        cleanBytes(M);
        return res;
      },
      verify: (sig, msg, publicKey, opts2 = {}) => {
        validateVerOpts(opts2);
        return internal.verify(sig, getMessage(msg, opts2.context), publicKey);
      },
      prehash: (hash) => {
        checkHash(hash, securityLevel);
        return Object.freeze({
          info: Object.freeze({ type: "hashml-dsa" }),
          securityLevel,
          lengths: internal.lengths,
          keygen: internal.keygen,
          getPublicKey: internal.getPublicKey,
          sign: (msg, secretKey, opts2 = {}) => {
            validateSigOpts(opts2);
            const M = getMessagePrehash(hash, msg, opts2.context);
            const res = internal.sign(M, secretKey, opts2);
            cleanBytes(M);
            return res;
          },
          verify: (sig, msg, publicKey, opts2 = {}) => {
            validateVerOpts(opts2);
            return internal.verify(sig, getMessagePrehash(hash, msg, opts2.context), publicKey);
          }
        });
      }
    });
  }
  var N = 256, Q = 8380417, ROOT_OF_UNITY = 1753, F = 8347681, D = 13, GAMMA2_1, GAMMA2_2, PARAMS, newPoly = (n) => new Int32Array(n), crystals, id = (n) => n, polyCoder = (d, compress = id, verify = id) => crystals.bitsCoder(d, {
    encode: (i) => compress(verify(i)),
    decode: (i) => verify(compress(i))
  }), polyAdd = (a_, b_) => {
    const a = a_;
    const b = b_;
    for (let i = 0;i < a.length; i++)
      a[i] = crystals.mod(a[i] + b[i]);
    return a;
  }, polySub = (a_, b_) => {
    const a = a_;
    const b = b_;
    for (let i = 0;i < a.length; i++)
      a[i] = crystals.mod(a[i] - b[i]);
    return a;
  }, polyShiftl = (p_) => {
    const p = p_;
    for (let i = 0;i < N; i++)
      p[i] <<= D;
    return p;
  }, polyChknorm = (p_, B) => {
    const p = p_;
    for (let i = 0;i < N; i++)
      if (Math.abs(crystals.smod(p[i])) >= B)
        return true;
    return false;
  }, MultiplyNTTs = (a_, b_) => {
    const a = a_;
    const b = b_;
    const c = newPoly(N);
    for (let i = 0;i < a.length; i++)
      c[i] = crystals.mod(a[i] * b[i]);
    return c;
  }, ml_dsa65;
  var init_ml_dsa = __esm(() => {
    init_utils2();
    init_sha3();
    init__crystals();
    init_utils3();
    /*! noble-post-quantum - MIT License (c) 2024 Paul Miller (paulmillr.com) */
    GAMMA2_1 = Math.floor((Q - 1) / 88) | 0;
    GAMMA2_2 = Math.floor((Q - 1) / 32) | 0;
    PARAMS = /* @__PURE__ */ (() => Object.freeze({
      2: Object.freeze({
        K: 4,
        L: 4,
        D,
        GAMMA1: 2 ** 17,
        GAMMA2: GAMMA2_1,
        TAU: 39,
        ETA: 2,
        OMEGA: 80
      }),
      3: Object.freeze({
        K: 6,
        L: 5,
        D,
        GAMMA1: 2 ** 19,
        GAMMA2: GAMMA2_2,
        TAU: 49,
        ETA: 4,
        OMEGA: 55
      }),
      5: Object.freeze({
        K: 8,
        L: 7,
        D,
        GAMMA1: 2 ** 19,
        GAMMA2: GAMMA2_2,
        TAU: 60,
        ETA: 2,
        OMEGA: 75
      })
    }))();
    crystals = /* @__PURE__ */ genCrystals({
      N,
      Q,
      F,
      ROOT_OF_UNITY,
      newPoly,
      isKyber: false,
      brvBits: 8
    });
    ml_dsa65 = /* @__PURE__ */ (() => getDilithium({
      ...PARAMS[3],
      CRH_BYTES: 64,
      TR_BYTES: 64,
      C_TILDE_BYTES: 48,
      XOF128,
      XOF256,
      securityLevel: 192
    }))();
  });

  // src/lib/pixel/scheme.ts
  function resolveSchemeId(raw) {
    if (raw === "PIX-ML-DSA-65" || raw === "ml-dsa" || raw === "mldsa")
      return "PIX-ML-DSA-65";
    if (raw === "PIX-HASH-OTS-128" || raw === "ots")
      return "PIX-HASH-OTS-128";
    const env = typeof process !== "undefined" ? process.env?.PIXEL_SIG_SCHEME : undefined;
    if (env === "PIX-ML-DSA-65" || env === "ml-dsa")
      return "PIX-ML-DSA-65";
    if (env === "PIX-HASH-OTS-128" || env === "ots")
      return "PIX-HASH-OTS-128";
    return DEFAULT_SCHEME;
  }
  async function addressForScheme(publicKey, scheme) {
    if (scheme === "PIX-HASH-OTS-128") {
      return addressFromPublicKey(publicKey);
    }
    const { sha512Hex: sha512Hex2 } = await Promise.resolve().then(() => (init_crypto(), exports_crypto));
    const digest = await sha512Hex2(`pix-addr|${scheme}|${publicKey}`);
    return `pix1${digest.slice(0, 38)}`;
  }
  async function generatePixelKeypair(scheme = resolveSchemeId(), seed) {
    if (scheme === "PIX-HASH-OTS-128") {
      const kp = await generateLightKeypair(seed);
      return { ...kp, scheme };
    }
    const s = seed ?? randomBytes2(32);
    const keys = ml_dsa65.keygen(s);
    const publicKey = bytesToHex(keys.publicKey);
    const secretKey = bytesToHex(keys.secretKey);
    const address = await addressForScheme(publicKey, "PIX-ML-DSA-65");
    return {
      scheme: "PIX-ML-DSA-65",
      seed: bytesToHex(s),
      publicKey,
      address,
      secretKey,
      nextLeaf: 0,
      leafCount: 0,
      leafPublicKeys: [],
      privatePairs: []
    };
  }
  function mldsaContext(scheme) {
    return new TextEncoder().encode(`pix-sig|${scheme}`);
  }
  function messageBytes(message) {
    return new TextEncoder().encode(message);
  }
  async function verifyPixel(message, signatureJson, publicKey) {
    try {
      const parsed = parseSignatureEnvelope(signatureJson);
      if (!parsed)
        return false;
      if (parsed.alg === "PIX-ML-DSA-65") {
        return ml_dsa65.verify(hexToBytes(parsed.sig), messageBytes(message), hexToBytes(publicKey), {
          context: mldsaContext("PIX-ML-DSA-65")
        });
      }
      if (parsed.alg === "PIX-HASH-OTS-128") {
        return verifyLightFull(message, signatureJson, publicKey);
      }
      return false;
    } catch {
      return false;
    }
  }
  function schemeFromSignature(signatureJson) {
    const parsed = parseSignatureEnvelope(signatureJson);
    return parsed?.alg ?? null;
  }
  var DEFAULT_SCHEME = "PIX-ML-DSA-65";
  var init_scheme = __esm(() => {
    init_ml_dsa();
    init_crypto();
    init_validators();
  });

  // src/lib/pixel/limits.ts
  var MAX_BLOCK_TXS = 4096, MAX_BLOCK_TX_BYTES = 2097152, MAX_BLOCK_MEMBERSHIP_RECORDS = 16, MAX_METADATA_BYTES = 4096;

  // src/lib/pixel/membership-bond.ts
  var exports_membership_bond = {};
  __export(exports_membership_bond, {
    hybridBondDoorEnabled: () => hybridBondDoorEnabled,
    bondLockPaidInTxs: () => bondLockPaidInTxs,
    bondDoorThesis: () => bondDoorThesis,
    bondDoorAt: () => bondDoorAt,
    bondAuthorizationMessage: () => bondAuthorizationMessage,
    MEMBERSHIP_ACTIVATION_DELAY: () => MEMBERSHIP_ACTIVATION_DELAY,
    HYBRID_BOND_NETWORK_ID: () => HYBRID_BOND_NETWORK_ID,
    BOND_LOCK_ADDRESS: () => BOND_LOCK_ADDRESS,
    BOND_FLOOR_UNITS: () => BOND_FLOOR_UNITS,
    BOND_FLOOR_PIX: () => BOND_FLOOR_PIX,
    BOND_DOOR_T_MS: () => BOND_DOOR_T_MS,
    BOND_DOOR_K: () => BOND_DOOR_K
  });
  function hybridBondDoorEnabled(networkId) {
    if (networkId === CROWNED_NETWORK_ID)
      return false;
    return networkId === HYBRID_BOND_NETWORK_ID;
  }
  function bondDoorAt(params) {
    if (!hybridBondDoorEnabled(params.networkId)) {
      return {
        open: false,
        reason: "hybrid bond door disabled on this network",
        electableCount: membersAt({
          founder: params.founder,
          height: params.height,
          recordsAt: params.recordsAt
        }).length,
        vacancyMs: 0
      };
    }
    const electable = membersAt({
      founder: params.founder,
      height: params.height,
      recordsAt: params.recordsAt
    });
    if (electable.length >= BOND_DOOR_K) {
      return {
        open: false,
        reason: `electable count ${electable.length} ≥ K=${BOND_DOOR_K} — invitation path only`,
        electableCount: electable.length,
        vacancyMs: 0
      };
    }
    for (let i = 0;i < params.height; i++) {
      for (const r of params.recordsAt(i) ?? []) {
        if (r.kind === "sequencer-bond-join") {
          return {
            open: false,
            reason: `a bond seat was already claimed at pixel #${i} this vacancy`,
            electableCount: electable.length,
            vacancyMs: 0
          };
        }
      }
    }
    let start = 0;
    for (let h = params.height;h >= 0; h--) {
      const n = membersAt({
        founder: params.founder,
        height: h,
        recordsAt: params.recordsAt
      }).length;
      if (n >= BOND_DOOR_K) {
        start = h + 1;
        break;
      }
      start = h;
    }
    const tStart = params.timestampAt(Math.max(0, start));
    const tipTs = params.atTimestamp ?? (params.height <= 0 ? tStart : params.timestampAt(params.height - 1));
    const vacancyMs = Math.max(0, tipTs - tStart);
    if (vacancyMs < BOND_DOOR_T_MS) {
      return {
        open: false,
        reason: `vacancy ${vacancyMs}ms < T=${BOND_DOOR_T_MS}ms`,
        electableCount: electable.length,
        vacancyMs
      };
    }
    return {
      open: true,
      reason: `vacancy ${vacancyMs}ms ≥ T and electable ${electable.length} < K`,
      electableCount: electable.length,
      vacancyMs
    };
  }
  function bondDoorThesis() {
    return {
      claim: "Invitation while ≥K operators; one PIX-bond seat when the set stays below K for T. " + "Never on crowned network 20553. No PoW. No Credits.",
      network: HYBRID_BOND_NETWORK_ID,
      k: BOND_DOOR_K,
      tMs: BOND_DOOR_T_MS,
      floorPix: BOND_FLOOR_PIX,
      refusals: [
        "Crowned Earth cannot open the bond door",
        "Bond floor below 50 PIX is refused",
        "PoW and Light-Credits seats do not exist",
        "A second bond claim in the same vacancy is refused"
      ]
    };
  }
  function bondAuthorizationMessage(record) {
    return [
      "pix-membership-bond",
      record.kind,
      record.address,
      record.publicKey,
      record.scheme,
      String(record.includedAt),
      String(record.bondUnits ?? 0),
      BOND_LOCK_ADDRESS
    ].join("|");
  }
  function bondLockPaidInTxs(params) {
    let paid = 0;
    for (const tx of params.txs) {
      const fromJoiner = tx.inputs.some((inp) => params.utxoOwner(inp.txid, inp.vout) === params.joiner);
      if (!fromJoiner)
        continue;
      for (const out of tx.outputs) {
        if (out.address === BOND_LOCK_ADDRESS)
          paid += out.amount;
      }
    }
    return paid >= params.bondUnits;
  }
  var HYBRID_BOND_NETWORK_ID = 20546, BOND_DOOR_K = 2, BOND_DOOR_T_MS, BOND_FLOOR_PIX = 50, BOND_FLOOR_UNITS, BOND_LOCK_ADDRESS = "pix1b01d0000000000000000000000000000000000";
  var init_membership_bond = __esm(() => {
    init_membership();
    BOND_DOOR_T_MS = 10080 * 60 * 1000;
    BOND_FLOOR_UNITS = BOND_FLOOR_PIX;
  });

  // src/lib/pixel/membership.ts
  function canonicalMembers(addresses) {
    return [...new Set(addresses)].sort();
  }
  function membershipClaim(record) {
    const parts = [
      "pix-membership",
      record.kind,
      record.address,
      record.publicKey,
      record.scheme,
      String(record.includedAt),
      record.authorizedBy
    ];
    if (record.kind === "sequencer-bond-join") {
      parts.push(String(record.bondUnits ?? 0));
    }
    return parts.join("|");
  }
  function possessionMessage(record) {
    return `pix-membership-possession|${membershipClaim(record)}`;
  }
  function authorizationMessage(record) {
    return `pix-membership-authorize|${membershipClaim(record)}`;
  }
  async function sequencerRecordProblem(record, activeAtInclusion, opts) {
    if (record.kind !== "sequencer-join" && record.kind !== "sequencer-leave" && record.kind !== "sequencer-bond-join") {
      return `unknown membership record kind ${String(record.kind)}`;
    }
    if (!/^pix1[a-f0-9]{38}$/.test(record.address)) {
      return `membership record carries a malformed address ${record.address}`;
    }
    if (!Number.isInteger(record.includedAt) || record.includedAt < 0) {
      return `membership record has a non-integer includedAt ${record.includedAt}`;
    }
    const possessionScheme = schemeFromSignature(record.possession);
    if (!possessionScheme)
      return "membership possession signature is unreadable";
    if (possessionScheme !== record.scheme) {
      return `membership record declares ${record.scheme} but its possession signature is ${possessionScheme}`;
    }
    const derived = await addressForScheme(record.publicKey, record.scheme);
    if (derived !== record.address) {
      return `membership record public key commits to ${derived}, not ${record.address}`;
    }
    if (!await verifyPixel(possessionMessage(record), record.possession, record.publicKey)) {
      return `membership record for ${record.address} has an invalid possession signature`;
    }
    if (record.kind === "sequencer-bond-join") {
      const { hybridBondDoorEnabled: hybridBondDoorEnabled2, BOND_FLOOR_UNITS: BOND_FLOOR_UNITS2, bondAuthorizationMessage: bondAuthorizationMessage2 } = await Promise.resolve().then(() => (init_membership_bond(), exports_membership_bond));
      if (opts?.networkId == null || !hybridBondDoorEnabled2(opts.networkId)) {
        return "sequencer-bond-join is refused on this network (invitation-only)";
      }
      if (!opts.bondDoorOpen) {
        return "sequencer-bond-join refused — bond door is not open at this height";
      }
      if (record.bondUnits == null || !Number.isInteger(record.bondUnits) || record.bondUnits < BOND_FLOOR_UNITS2) {
        return `sequencer-bond-join bondUnits must be ≥ ${BOND_FLOOR_UNITS2} PIX`;
      }
      if (record.authorizedBy !== record.address) {
        return "sequencer-bond-join must be self-authorised (authorizedBy === address)";
      }
      const bondMsg = bondAuthorizationMessage2(record);
      if (!await verifyPixel(bondMsg, record.authorization, record.publicKey)) {
        return `membership record for ${record.address} has an invalid bond authorization signature`;
      }
      if (record.authorization === record.possession) {
        return "membership bond authorization must not be a copy of the possession signature";
      }
      if (!opts.bondBurnSatisfied) {
        return `sequencer-bond-join requires a lock of ≥ ${record.bondUnits} base units to the bond lock address in this pixel`;
      }
      return null;
    }
    const authorizer = activeAtInclusion.get(record.authorizedBy);
    if (!authorizer) {
      return `membership record authorised by ${record.authorizedBy}, which is not an active sequencer at #${record.includedAt}`;
    }
    const authorizationScheme = schemeFromSignature(record.authorization);
    if (!authorizationScheme)
      return "membership authorization signature is unreadable";
    if (authorizationScheme !== authorizer.scheme) {
      return `membership authorization is ${authorizationScheme} but ${record.authorizedBy} signs with ${authorizer.scheme}`;
    }
    if (!await verifyPixel(authorizationMessage(record), record.authorization, authorizer.publicKey)) {
      return `membership record for ${record.address} has an invalid authorization signature`;
    }
    if (record.authorization === record.possession) {
      return "membership authorization must not be a copy of the possession signature";
    }
    return null;
  }
  function membersAt(params) {
    const active = new Set([params.founder]);
    const cutoff = params.height - MEMBERSHIP_ACTIVATION_DELAY;
    for (let i = 0;i <= cutoff; i++) {
      for (const record of params.recordsAt(i) ?? []) {
        if (record.kind === "sequencer-join" || record.kind === "sequencer-bond-join") {
          active.add(record.address);
        } else if (record.address !== params.founder)
          active.delete(record.address);
      }
    }
    return canonicalMembers([...active]);
  }
  function memberKeysAt(params) {
    const active = new Map([[params.founder, params.founderKey]]);
    const cutoff = params.height - MEMBERSHIP_ACTIVATION_DELAY;
    for (let i = 0;i <= cutoff; i++) {
      for (const record of params.recordsAt(i) ?? []) {
        if (record.kind === "sequencer-join" || record.kind === "sequencer-bond-join") {
          active.set(record.address, { publicKey: record.publicKey, scheme: record.scheme });
        } else if (record.address !== params.founder) {
          active.delete(record.address);
        }
      }
    }
    return active;
  }
  function membershipListProblem(records) {
    if (!records || records.length === 0)
      return null;
    if (records.length > MAX_BLOCK_MEMBERSHIP_RECORDS) {
      return `block carries ${records.length} membership records, over the ${MAX_BLOCK_MEMBERSHIP_RECORDS} limit`;
    }
    const seen = new Set;
    for (const record of records) {
      const key = `${record.kind}|${record.address}`;
      if (seen.has(key)) {
        return `block carries the same membership record twice (${key})`;
      }
      seen.add(key);
    }
    return null;
  }
  var MEMBERSHIP_ACTIVATION_DELAY = 8;
  var init_membership = __esm(() => {
    init_scheme();
  });
  // src/lib/pixel/chain.ts
  init_crypto();

  // src/lib/pixel/light-color.ts
  init_crypto();

  // src/lib/pixel/lattice.ts
  function indexToLattice(index) {
    if (index < 0 || !Number.isInteger(index)) {
      throw new Error("lattice index must be a non-negative integer");
    }
    const side = Math.max(1, Math.ceil(Math.sqrt(index + 1)));
    return {
      x: index % side,
      y: Math.floor(index / side),
      z: 0
    };
  }
  function chebyshev3(a, b) {
    return Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y), Math.abs(a.z - b.z));
  }
  function formatCoord(c) {
    return `${c.x},${c.y},${c.z}`;
  }
  function latticeOpacityForDistance(distance) {
    if (distance <= 0)
      return "lit";
    if (distance === 1)
      return "translucent";
    return "opaque";
  }
  function latticeOpacityWeight(opacity) {
    switch (opacity) {
      case "lit":
        return 1;
      case "translucent":
        return 0.5;
      case "opaque":
        return 0;
    }
  }
  function latticePeersInSphere(tipIndex, priorColors, maxDistance) {
    if (tipIndex < 0)
      throw new Error("tipIndex must be ≥ 0");
    if (priorColors.length !== tipIndex) {
      throw new Error(`priorColors length ${priorColors.length} must equal tipIndex ${tipIndex}`);
    }
    const tip = indexToLattice(tipIndex);
    const out = [];
    for (let peerIndex = 0;peerIndex < tipIndex; peerIndex++) {
      const coord = indexToLattice(peerIndex);
      const distance = chebyshev3(tip, coord);
      if (distance > maxDistance)
        continue;
      const opacity = latticeOpacityForDistance(distance);
      const weight = latticeOpacityWeight(opacity);
      const color = opacity === "opaque" ? "" : priorColors[peerIndex];
      out.push({ peerIndex, coord, distance, opacity, color, weight });
    }
    out.sort((a, b) => a.peerIndex - b.peerIndex);
    return out;
  }
  function parseRgb(hex) {
    if (!hex || hex[0] !== "#" || hex.length < 7)
      return null;
    const r = Number.parseInt(hex.slice(1, 3), 16);
    const g = Number.parseInt(hex.slice(3, 5), 16);
    const b = Number.parseInt(hex.slice(5, 7), 16);
    if (![r, g, b].every((n) => Number.isFinite(n)))
      return null;
    return { r, g, b };
  }
  function neighborBlendHex(peers) {
    let wr = 0;
    let wg = 0;
    let wb = 0;
    let wsum = 0;
    for (const p of peers) {
      if (p.weight <= 0 || !p.color)
        continue;
      const rgb = parseRgb(p.color);
      if (!rgb)
        continue;
      wr += rgb.r * p.weight;
      wg += rgb.g * p.weight;
      wb += rgb.b * p.weight;
      wsum += p.weight;
    }
    if (wsum <= 0)
      return "";
    const r = Math.max(0, Math.min(255, Math.round(wr / wsum)));
    const g = Math.max(0, Math.min(255, Math.round(wg / wsum)));
    const b = Math.max(0, Math.min(255, Math.round(wb / wsum)));
    return "#" + [r, g, b].map((n) => n.toString(16).padStart(2, "0")).join("");
  }

  // src/lib/pixel/light-color.ts
  var ABSENT_COLOR = { r: 0, g: 0, b: 0 };
  var BANDS = 24;
  function clamp01(n) {
    return Math.min(1, Math.max(0, n));
  }
  function hexByte(hex, i) {
    const clean2 = hex.replace(/^0x/, "");
    if (clean2.length < 2)
      return 0;
    const idx = i * 2 % (clean2.length - (clean2.length % 2 || 2));
    return parseInt(clean2.slice(idx, idx + 2) || "00", 16) / 255;
  }
  function bandFromHex(hex, band, salt) {
    const a = hexByte(hex, band);
    const b = hexByte(hex, band + 3 + salt);
    const c = hexByte(hex, band + 7 + salt * 2);
    return clamp01((a * 0.5 + b * 0.35 + c * 0.15) % 1);
  }
  function addBands(target, source, weight) {
    for (let i = 0;i < target.length; i++) {
      target[i] = clamp01(target[i] + source[i] * weight);
    }
  }
  function makeBands(hex, salt, phase = 0) {
    return Array.from({ length: BANDS }, (_, i) => {
      const base = bandFromHex(hex, i, salt);
      const wave = 0.5 + 0.5 * Math.sin(phase + i * 0.41 + salt);
      return clamp01(base * 0.85 + wave * 0.15);
    });
  }
  function privacyPolarization(level) {
    switch (level) {
      case "private":
        return { r: 0.75, g: 0.55, b: 1.15 };
      case "selective":
        return { r: 1.05, g: 0.9, b: 0.8 };
      default:
        return { r: 1, g: 1, b: 1 };
    }
  }
  async function composeSpectrum(scene) {
    if (!scene.illuminated) {
      return {
        bands: new Array(BANDS).fill(0),
        contributions: [
          {
            form: "incident",
            weight: 0,
            note: "No light — color absent; proximity hidden"
          }
        ],
        illumination: 0
      };
    }
    const bands = new Array(BANDS).fill(0);
    const contributions = [];
    const phase = scene.timestamp % 1e6 / 1e6 * Math.PI * 2 + scene.sequence * 0.17;
    const incident = makeBands(scene.beacon, 1, phase);
    addBands(bands, incident, 0.34);
    contributions.push({
      form: "incident",
      weight: 0.34,
      note: "Sequencer beacon — light arrives; color may exist"
    });
    const reflected = makeBands(scene.prevHash || scene.hash, 2, phase * 0.7);
    addBands(bands, reflected, 0.18);
    contributions.push({
      form: "reflected",
      weight: 0.18,
      note: "Prior pixel reflects into this one (proximity in time)"
    });
    const transmitted = makeBands(scene.merkleRoot, 3, phase * 1.3);
    addBands(bands, transmitted, 0.2);
    contributions.push({
      form: "transmitted",
      weight: 0.2,
      note: "Light through the transaction body"
    });
    let emitWeight = 0;
    for (const tx of scene.transactions) {
      const energy = Math.log10(1 + tx.outputs.reduce((s, o) => s + o.amount, 0)) / 8;
      const memoHash = await sha512Hex(tx.metadata.description + "|" + (tx.metadata.reference ?? ""));
      const emitted = makeBands(memoHash, 4, phase + energy * 4);
      const w = 0.08 + energy * 0.12;
      addBands(bands, emitted, w);
      emitWeight += w;
    }
    if (scene.transactions.length) {
      contributions.push({
        form: "emitted",
        weight: emitWeight,
        note: `${scene.transactions.length} tx radiate value/memo light`
      });
    }
    const polar = scene.transactions.reduce((acc, tx) => {
      const p = privacyPolarization(tx.privacy ?? "public");
      return { r: acc.r * p.r, g: acc.g * p.g, b: acc.b * p.b };
    }, { r: 1, g: 1, b: 1 });
    for (let i = 0;i < BANDS; i++) {
      const t = i / (BANDS - 1);
      const skew = polar.r * (1 - t) + polar.b * t + polar.g * Math.sin(t * Math.PI) * 0.3;
      bands[i] = clamp01(bands[i] * (0.85 + 0.15 * skew));
    }
    contributions.push({
      form: "polarized",
      weight: 0.1,
      note: "Privacy veil rotates channels"
    });
    const interference = scene.interference ?? 0;
    if (interference > 0) {
      addBands(bands, makeBands(scene.hash, 5, phase * 2.2), 0.15 * interference);
      contributions.push({
        form: "interfered",
        weight: 0.15 * interference,
        note: "Nearby ghosts shimmer until their own light comes"
      });
    }
    addBands(bands, makeBands(scene.hash, 6, phase), 0.07);
    contributions.push({ form: "temporal", weight: 0.07, note: "Time phases the waveform" });
    for (let i = 0;i < BANDS; i++) {
      const ripple = 0.5 + 0.5 * Math.sin(i * i * 0.13 + scene.index * 0.9 + phase);
      bands[i] = clamp01(bands[i] * (0.92 + 0.08 * ripple));
    }
    contributions.push({
      form: "diffracted",
      weight: 0.05,
      note: "Maze diffraction — fine structure"
    });
    addBands(bands, makeBands(await sha512Hex(`ambient|${scene.sequence}`), 7, 0), 0.06);
    contributions.push({ form: "ambient", weight: 0.06, note: "Epoch ambient" });
    const neighbors = scene.litNeighbors ?? [];
    if (neighbors.length > 0) {
      const proxW = clamp01(0.04 * neighbors.length);
      const prox = makeBands(await sha512Hex(`proximity|${scene.index}|${neighbors.join(",")}`), 8, phase);
      addBands(bands, prox, proxW);
      contributions.push({
        form: "proximity",
        weight: proxW,
        note: `Light reveals ${neighbors.length} nearby pixel(s)`
      });
    }
    return { bands, contributions, illumination: 1 };
  }
  function spectrumToRgb(spectrum, observer = "canonical") {
    if (spectrum.illumination <= 0)
      return { ...ABSENT_COLOR };
    let r = 0;
    let g = 0;
    let b = 0;
    for (let i = 0;i < spectrum.bands.length; i++) {
      const t = i / (spectrum.bands.length - 1);
      const a = spectrum.bands[i];
      r += a * Math.pow(t, 1.2);
      g += a * Math.sin(Math.PI * t);
      b += a * Math.pow(1 - t, 1.2);
    }
    const norm = spectrum.bands.length / 2.2;
    r /= norm;
    g /= norm;
    b /= norm;
    switch (observer) {
      case "screen":
        r *= 1.05;
        g *= 1.02;
        b *= 0.92;
        break;
      case "sunlight":
        r *= 1.12;
        g *= 1.08;
        b *= 0.85;
        break;
      case "flashlight":
        r *= 1.2;
        g *= 1.15;
        b *= 0.7;
        break;
      case "oblique":
        r *= 0.75;
        g *= 0.9;
        b *= 1.25;
        break;
      case "two_screens":
        r = clamp01(r * 0.9 + 0.08);
        g = clamp01(g * 1.05);
        b = clamp01(b * 1.1 + 0.05);
        break;
      default:
        break;
    }
    const to8 = (n) => Math.max(1, Math.round(clamp01(n) * 255));
    return { r: to8(r), g: to8(g), b: to8(b) };
  }
  async function composePixelColor(scene, observer = "canonical") {
    const spectrum = await composeSpectrum(scene);
    return { color: spectrumToRgb(spectrum, observer), spectrum };
  }
  function revealProximity(focusIndex, radius = 2) {
    if (focusIndex <= 0)
      return [];
    const focus = indexToLattice(focusIndex);
    const near = [];
    for (let i = 0;i < focusIndex; i++) {
      if (chebyshev3(focus, indexToLattice(i)) <= radius)
        near.push(i);
    }
    return near;
  }

  // src/lib/pixel/pol.ts
  init_crypto();
  init_scheme();

  // src/lib/pixel/optical.ts
  init_crypto();
  async function opticalBeacon(sequence, prevHash) {
    return sha512Hex(`light-beacon|${sequence}|${prevHash}`);
  }

  // src/lib/pixel/pol.ts
  var POLS_STALL_MS = 15000;
  var POLS_MAX_SKIP = 8;
  function lotteryScore(prevHash, sequence, address) {
    return sha512SyncHex(`pols-lottery|${prevHash}|${sequence}|${address}`);
  }
  function electableCommitment(electable) {
    return sha512SyncHex(`pols-electable|${electable.join("|")}`);
  }
  function selectSequencer(prevHash, sequence, sequencerAddresses) {
    if (sequencerAddresses.length === 0) {
      throw new Error("No sequencers registered");
    }
    let best = sequencerAddresses[0];
    let bestScore = lotteryScore(prevHash, sequence, best);
    for (let i = 1;i < sequencerAddresses.length; i++) {
      const addr = sequencerAddresses[i];
      const score = lotteryScore(prevHash, sequence, addr);
      if (score < bestScore || score === bestScore && addr < best) {
        best = addr;
        bestScore = score;
      }
    }
    return best;
  }
  function selectSequencerWithSkip(prevHash, sequence, sequencerAddresses, skipCount = 0) {
    if (skipCount < 0 || skipCount > POLS_MAX_SKIP) {
      throw new Error(`skipCount out of range 0..${POLS_MAX_SKIP}`);
    }
    if (sequencerAddresses.length === 0) {
      throw new Error("No sequencers registered");
    }
    const base = selectSequencer(prevHash, sequence, sequencerAddresses);
    if (skipCount === 0)
      return base;
    const idx = sequencerAddresses.indexOf(base);
    const start = idx >= 0 ? idx : 0;
    return sequencerAddresses[(start + skipCount) % sequencerAddresses.length];
  }
  function polsMessage(sequence, prevHash, beacon, address, skipCount = 0, electable, fieldDigest, waveDigest, spatialRoot, membershipDigest, litCellsRoot) {
    const el = electable && electable.length > 0 ? `|el=${electableCommitment(electable)}` : "";
    const field = `|field=${fieldDigest ?? ""}`;
    const wave = `|wave=${waveDigest ?? ""}`;
    const spatial = `|spatial=${spatialRoot ?? ""}`;
    const membership = membershipDigest ? `|members=${membershipDigest}` : "";
    const lit = litCellsRoot ? `|lit=${litCellsRoot}` : "";
    return `pols|${sequence}|${prevHash}|${beacon}|${address}|skip=${skipCount}${el}${field}${wave}${spatial}${membership}${lit}`;
  }
  async function verifyLightProof(proof, expectedSequencer, verify = verifyPixel) {
    if (proof.sequencerAddress !== expectedSequencer)
      return false;
    const skipCount = proof.skipCount ?? 0;
    if (!proof.scheme)
      return false;
    const scheme = proof.scheme;
    const signatureScheme = schemeFromSignature(proof.signature);
    if (signatureScheme !== null && signatureScheme !== scheme)
      return false;
    if (await addressForScheme(proof.sequencerPublicKey, scheme) !== proof.sequencerAddress) {
      return false;
    }
    const expectedBeacon = await opticalBeacon(proof.sequence, proof.prevHash);
    if (expectedBeacon !== proof.beacon)
      return false;
    if (proof.electable && proof.electable.length > 0) {
      if (!proof.electable.includes(proof.sequencerAddress))
        return false;
    }
    if (!proof.fieldDigest)
      return false;
    if (!proof.waveDigest)
      return false;
    if (!proof.spatialRoot)
      return false;
    const message = polsMessage(proof.sequence, proof.prevHash, proof.beacon, proof.sequencerAddress, skipCount, proof.electable, proof.fieldDigest, proof.waveDigest, proof.spatialRoot, proof.membershipDigest, proof.litCellsRoot);
    return verify(message, proof.signature, proof.sequencerPublicKey);
  }
  function proofBindingProblem(pixel) {
    if (pixel.lightProof.prevHash !== pixel.prevHash) {
      return "light proof binds a different parent than the block links to";
    }
    if (pixel.sequence != null && pixel.lightProof.sequence !== pixel.sequence) {
      return `light proof is for sequence ${pixel.lightProof.sequence}, block claims ${pixel.sequence}`;
    }
    return null;
  }
  async function merkleRoot(txids) {
    if (txids.length === 0)
      return sha512Hex("empty-merkle");
    let layer = [...txids];
    while (layer.length > 1) {
      const next = [];
      for (let i = 0;i < layer.length; i += 2) {
        const left = layer[i];
        const right = layer[i + 1] ?? left;
        next.push(await sha512Hex(`${left}|${right}`));
      }
      layer = next;
    }
    return layer[0];
  }

  // src/lib/pixel/field-witness.ts
  init_crypto();
  var FIELD_MAX_DISTANCE = 2;
  function colorToFieldHex(color) {
    return "#" + [color.r, color.g, color.b].map((n) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, "0")).join("");
  }
  function buildFieldWitnesses(tipIndex, priorColors) {
    const peers = latticePeersInSphere(tipIndex, priorColors, FIELD_MAX_DISTANCE);
    return peers.map((p) => ({
      peerIndex: p.peerIndex,
      distance: p.distance,
      opacity: p.opacity,
      color: p.color,
      x: p.coord.x,
      y: p.coord.y,
      z: p.coord.z,
      weight: p.weight
    }));
  }
  function computeFieldDigest(witnesses) {
    const sorted = witnesses.slice().sort((a, b) => a.peerIndex - b.peerIndex);
    const blend = neighborBlendHex(sorted.map((w) => ({
      weight: w.weight,
      color: w.color
    })));
    const canonical = sorted.map((w) => `${w.peerIndex}@${formatCoord({ x: w.x, y: w.y, z: w.z })}:${w.distance}:${w.opacity}:${w.weight}:${w.color.toLowerCase()}`).join("|");
    return sha512SyncHex(`field|v2|blend=${blend.toLowerCase()}|${canonical}`);
  }
  function assertFieldWitnessesBodyMatch(claimed, tipIndex, priorColors) {
    const expected = buildFieldWitnesses(tipIndex, priorColors);
    const claimedList = claimed ?? [];
    if (claimedList.length !== expected.length) {
      throw new Error(`field witness count mismatch at tip ${tipIndex}: carried ${claimedList.length}, ` + `state implies ${expected.length}`);
    }
    if (computeFieldDigest(claimedList) !== computeFieldDigest(expected)) {
      throw new Error(`field witnesses carried by tip ${tipIndex} do not match the ones its state implies`);
    }
  }
  function assertFieldWitnessesMatch(claimed, tipIndex, priorColors) {
    const expected = computeFieldDigest(buildFieldWitnesses(tipIndex, priorColors));
    if (claimed !== expected) {
      throw new Error(`fieldDigest mismatch: tip ${tipIndex} claimed ${claimed.slice(0, 12)}… expected ${expected.slice(0, 12)}… (sphere lock)`);
    }
  }
  function priorFieldColors(pixels) {
    return pixels.map((p) => colorToFieldHex(p.color));
  }

  // src/lib/pixel/wave.ts
  init_crypto();

  // src/lib/pixel/spatial-index.ts
  var SPATIAL_GRID_CELL_SIZE = 1;
  function bucketKey(c, cellSize) {
    const bx = Math.floor(c.x / cellSize);
    const by = Math.floor(c.y / cellSize);
    const bz = Math.floor(c.z / cellSize);
    return `${bx},${by},${bz}`;
  }
  function buildOccupancyIndex(tipIndex, cellSize = SPATIAL_GRID_CELL_SIZE) {
    if (tipIndex < 0 || !Number.isInteger(tipIndex)) {
      throw new Error("tipIndex must be a non-negative integer");
    }
    if (cellSize < 1 || !Number.isInteger(cellSize)) {
      throw new Error("cellSize must be a positive integer");
    }
    const byCoord = new Map;
    const buckets = new Map;
    for (let i = 0;i <= tipIndex; i++) {
      const coord = indexToLattice(i);
      const ck = formatCoord(coord);
      byCoord.set(ck, i);
      const bk = bucketKey(coord, cellSize);
      const list = buckets.get(bk) ?? [];
      list.push(i);
      buckets.set(bk, list);
    }
    return { tipIndex, cellSize, byCoord, buckets };
  }
  function indexGet(index, coord) {
    return index.byCoord.get(formatCoord(coord));
  }

  // src/lib/pixel/wave-rules.ts
  var WAVE_DAMPING = 0.55;

  // src/lib/pixel/wave.ts
  var WAVE_MAX_HOPS = 2;
  var WAVE_LOOKBACK = 8;
  function neighbors6(c) {
    return [
      { x: c.x + 1, y: c.y, z: c.z },
      { x: c.x - 1, y: c.y, z: c.z },
      { x: c.x, y: c.y + 1, z: c.z },
      { x: c.x, y: c.y - 1, z: c.z },
      { x: c.x, y: c.y, z: c.z + 1 },
      { x: c.x, y: c.y, z: c.z - 1 }
    ];
  }
  function outgoingWaveHits(leadIndex, tipIndex, seed, maxHops = WAVE_MAX_HOPS) {
    if (leadIndex < 0 || leadIndex > tipIndex) {
      throw new Error("leadIndex out of range");
    }
    const occ = buildOccupancyIndex(tipIndex);
    const leadCoord = indexToLattice(leadIndex);
    const base = sha512Sync(`wave-seed|${seed}|lead=${leadIndex}`);
    const strengthMilli = 2000 + (base[0] << 8) + base[1];
    const startAmp = Math.min(1e4, strengthMilli);
    const hits = [];
    const seen = new Set;
    const queue = [
      { index: leadIndex, hop: 0, amp: startAmp }
    ];
    while (queue.length > 0) {
      const cur = queue.shift();
      if (seen.has(cur.index))
        continue;
      seen.add(cur.index);
      hits.push({
        cellIndex: cur.index,
        hop: cur.hop,
        amplitudeMilli: Math.max(0, Math.min(1e4, Math.round(cur.amp))),
        leadIndex
      });
      if (cur.hop >= maxHops)
        continue;
      const c = indexToLattice(cur.index);
      for (const n of neighbors6(c)) {
        if (chebyshev3(leadCoord, n) > maxHops)
          continue;
        const idx = indexGet(occ, n);
        if (idx === undefined || seen.has(idx))
          continue;
        queue.push({
          index: idx,
          hop: cur.hop + 1,
          amp: cur.amp * WAVE_DAMPING
        });
      }
    }
    hits.sort((a, b) => a.cellIndex !== b.cellIndex ? a.cellIndex - b.cellIndex : a.leadIndex !== b.leadIndex ? a.leadIndex - b.leadIndex : a.hop - b.hop);
    return hits;
  }
  function resolveWaveCollisions(hits, leadHashes) {
    const byCell = new Map;
    for (const h of hits) {
      const list = byCell.get(h.cellIndex) ?? [];
      list.push(h);
      byCell.set(h.cellIndex, list);
    }
    const out = [];
    for (const [cellIndex, list] of [...byCell.entries()].sort((a, b) => a[0] - b[0])) {
      list.sort((a, b) => {
        if (a.leadIndex !== b.leadIndex)
          return a.leadIndex - b.leadIndex;
        const ha = leadHashes.get(a.leadIndex) ?? "";
        const hb = leadHashes.get(b.leadIndex) ?? "";
        return ha < hb ? -1 : ha > hb ? 1 : a.hop - b.hop;
      });
      let milli = 0;
      let hop = list[0].hop;
      let leadIndex = list[0].leadIndex;
      for (const h of list) {
        milli = (milli * 31 + h.amplitudeMilli) % 10007;
        hop = Math.min(hop, h.hop);
        leadIndex = h.leadIndex;
      }
      leadIndex = list[0].leadIndex;
      out.push({
        cellIndex,
        hop,
        amplitudeMilli: milli,
        leadIndex
      });
    }
    return out;
  }
  function computeWaveDigest(hits) {
    const canonical = hits.slice().sort((a, b) => a.cellIndex !== b.cellIndex ? a.cellIndex - b.cellIndex : a.leadIndex !== b.leadIndex ? a.leadIndex - b.leadIndex : a.hop - b.hop).map((h) => `${h.cellIndex}:${h.hop}:${h.amplitudeMilli}:${h.leadIndex}`).join("|");
    return sha512SyncHex(`wave|v1|${canonical}`);
  }
  function computeTipWaveField(params) {
    const { tipIndex, sequence, prevHash, merkleRoot: merkleRoot2, priorTipHashes } = params;
    if (priorTipHashes.length !== tipIndex) {
      throw new Error(`priorTipHashes length ${priorTipHashes.length} must equal tipIndex ${tipIndex}`);
    }
    const seed = `${prevHash}|${sequence}|${merkleRoot2}`;
    const leadHashes = new Map;
    for (let i = 0;i < tipIndex; i++) {
      leadHashes.set(i, priorTipHashes[i]);
    }
    leadHashes.set(tipIndex, sha512SyncHex(`tip-lead|${seed}`));
    const raw = [];
    raw.push(...outgoingWaveHits(tipIndex, tipIndex, seed));
    const lo = Math.max(0, tipIndex - WAVE_LOOKBACK);
    for (let lead = lo;lead < tipIndex; lead++) {
      const leadSeed = `${priorTipHashes[lead]}|${lead}|residue`;
      raw.push(...outgoingWaveHits(lead, tipIndex, leadSeed));
    }
    const hits = resolveWaveCollisions(raw, leadHashes);
    return { hits, waveDigest: computeWaveDigest(hits) };
  }
  function assertWaveHitsBodyMatch(claimed, params) {
    const { hits } = computeTipWaveField(params);
    const claimedList = claimed ?? [];
    if (claimedList.length !== hits.length) {
      throw new Error(`wave hit count mismatch at tip ${params.tipIndex}: carried ${claimedList.length}, ` + `position implies ${hits.length}`);
    }
    if (computeWaveDigest(claimedList) !== computeWaveDigest(hits)) {
      throw new Error(`wave hits carried by tip ${params.tipIndex} do not match the ones its position implies`);
    }
  }
  function assertWaveDigestMatch(claimed, params) {
    const { waveDigest } = computeTipWaveField(params);
    if (claimed !== waveDigest) {
      throw new Error(`waveDigest mismatch: tip ${params.tipIndex} claimed ${claimed.slice(0, 12)}… expected ${waveDigest.slice(0, 12)}… (lead wave)`);
    }
  }

  // src/lib/pixel/spatial-picture.ts
  init_crypto();
  function sortOccupied(cells) {
    return cells.slice().sort((a, b) => {
      if (a.coord.x !== b.coord.x)
        return a.coord.x - b.coord.x;
      if (a.coord.y !== b.coord.y)
        return a.coord.y - b.coord.y;
      if (a.coord.z !== b.coord.z)
        return a.coord.z - b.coord.z;
      return a.index - b.index;
    });
  }
  function occupancyLeaf(cell) {
    const lit = cell.illuminated ? "1" : "0";
    return sha512Hex(`spatial-cell|${formatCoord(cell.coord)}|${cell.index}|${cell.colorHex.toLowerCase()}|${lit}`);
  }
  async function merkleParent(left, right) {
    return sha512Hex(`${left}|${right}`);
  }
  async function emptySpatialRoot() {
    return sha512Hex("empty-spatial-root");
  }
  function buildOccupiedCells(pixels) {
    const cells = [];
    for (const p of pixels) {
      if (!p.illuminated)
        continue;
      cells.push({
        index: p.index,
        coord: indexToLattice(p.index),
        colorHex: colorToFieldHex(p.color),
        illuminated: true
      });
    }
    return sortOccupied(cells);
  }
  async function computeSpatialRoot(cells) {
    const sorted = sortOccupied(cells);
    if (sorted.length === 0)
      return emptySpatialRoot();
    let layer = [];
    for (const c of sorted) {
      layer.push(await occupancyLeaf(c));
    }
    while (layer.length > 1) {
      const next = [];
      for (let i = 0;i < layer.length; i += 2) {
        const left = layer[i];
        const right = layer[i + 1] ?? left;
        next.push(await merkleParent(left, right));
      }
      layer = next;
    }
    return layer[0];
  }
  async function buildSpatialPicture(pixels) {
    const cells = buildOccupiedCells(pixels);
    const spatialRoot = await computeSpatialRoot(cells);
    return { cells, spatialRoot };
  }
  function assertSpatialRootMatch(claimed, expected, tipIndex) {
    if (claimed !== expected) {
      throw new Error(`spatialRoot mismatch: tip ${tipIndex} claimed ${claimed.slice(0, 12)}… expected ${expected.slice(0, 12)}… (picture)`);
    }
  }

  // src/lib/pixel/lit-cell.ts
  init_crypto();
  init_scheme();
  var CROWNED_LIT_CELLS_ERA_HEIGHT = 50;
  function litCellsRequiredAt(params) {
    if (!Number.isInteger(params.height) || params.height < 0)
      return true;
    if (params.networkId !== CROWNED_NETWORK_ID)
      return true;
    return params.height >= CROWNED_LIT_CELLS_ERA_HEIGHT;
  }
  async function authorOf(tx) {
    const input = tx.inputs[0];
    if (!input?.publicKey || !input.signature)
      return null;
    const scheme = schemeFromSignature(input.signature);
    if (!scheme)
      return null;
    return addressForScheme(input.publicKey, scheme);
  }
  function totalOut(tx) {
    return tx.outputs.reduce((sum, out) => sum + out.amount, 0);
  }
  async function litCellsOf(pixel) {
    const cells = [];
    for (let cellIndex = 0;cellIndex < pixel.transactions.length; cellIndex++) {
      const tx = pixel.transactions[cellIndex];
      const author = await authorOf(tx);
      const isReward = tx.inputs.length === 0;
      cells.push({
        pixelIndex: pixel.index,
        cellIndex,
        owner: isReward ? pixel.lightProof.sequencerAddress : author ?? "",
        kind: isReward ? "light_reward" : "moment",
        meaning: tx.metadata,
        txid: tx.txid,
        amount: totalOut(tx)
      });
    }
    return cells;
  }
  async function litCellDigest(cell) {
    const coord = indexToLattice(cell.pixelIndex);
    const parts = [
      String(cell.pixelIndex),
      String(cell.cellIndex),
      String(coord.x),
      String(coord.y),
      String(coord.z),
      cell.kind,
      cell.owner,
      cell.txid,
      String(cell.amount),
      cell.meaning.description ?? "",
      cell.meaning.reference ?? "",
      cell.meaning.recipientLabel ?? ""
    ];
    return sha512Hex(`lit-cell|v2|${parts.map((p) => `${p.length}:${p}`).join("|")}`);
  }
  async function litCellsRoot(cells) {
    const digests = [];
    for (const cell of cells)
      digests.push(await litCellDigest(cell));
    return sha512Hex(`lit-cells|v2|${digests.length}|${digests.join("|")}`);
  }
  async function pixelAuthorshipRoot(pixel) {
    return litCellsRoot(await litCellsOf(pixel));
  }
  async function assertLitCellsRootMatch(params) {
    const claimed = params.claimed;
    if (!claimed) {
      if (params.required) {
        throw new Error(`litCellsRoot required at #${params.pixel.index} (whose cell lit)`);
      }
      return;
    }
    const expected = await pixelAuthorshipRoot(params.pixel);
    if (claimed !== expected) {
      throw new Error(`litCellsRoot mismatch: tip ${params.pixel.index} claimed ${claimed.slice(0, 12)}… ` + `expected ${expected.slice(0, 12)}… (whose cell lit)`);
    }
  }

  // src/lib/pixel/economics.ts
  var PIX_HARD_CAP = 10300000000;
  var GENESIS_LIGHT_REWARD = 50;
  var LIGHT_HORIZON = PIX_HARD_CAP / GENESIS_LIGHT_REWARD;
  function lightReward(pixelIndex) {
    if (pixelIndex < 0 || pixelIndex >= LIGHT_HORIZON)
      return 0;
    return GENESIS_LIGHT_REWARD;
  }
  function mintedThrough(pixelCount) {
    if (!Number.isFinite(pixelCount) || pixelCount <= 0)
      return 0;
    return Math.min(Math.floor(pixelCount), LIGHT_HORIZON) * GENESIS_LIGHT_REWARD;
  }
  var PIX_SCHEDULE_TOTAL = mintedThrough(LIGHT_HORIZON);
  function assertUnderCap(mintedToDate, newMint) {
    if (mintedToDate + newMint > PIX_HARD_CAP) {
      throw new Error(`PIX hard cap exceeded (${mintedToDate + newMint} > ${PIX_HARD_CAP})`);
    }
  }

  // src/lib/pixel/chain.ts
  init_membership();
  init_membership_bond();

  // src/lib/pixel/gift-and-record.ts
  init_crypto();
  var RECORD_PIX = 3;
  var RECORD_QUORUM = 3;

  class GiftAndRecordError extends Error {
    rule;
    constructor(message, rule) {
      super(message);
      this.rule = rule;
      this.name = "GiftAndRecordError";
    }
  }
  var PICTURE_PHRASE = "the picture holds what was spent into it";
  var picturePromise = null;
  async function pictureAddress() {
    picturePromise ??= sha512Hex(`pix-picture|${PICTURE_PHRASE}`).then((d) => `pix1${d.slice(0, 38)}`);
    return picturePromise;
  }
  function giftAndRecordEnabled() {
    return typeof process !== "undefined" && process.env?.PIXEL_GIFT_AND_RECORD === "1";
  }
  function momentKind(tx) {
    if (tx.inputs.length === 0)
      return "mint";
    const declared = tx.metadata.kind;
    if (declared === "gift" || declared === "record")
      return declared;
    return "transfer";
  }
  function paidOutputs(tx, author) {
    return tx.outputs.filter((o) => o.address !== author);
  }
  async function giversBehindInputs(state, inputs) {
    const byTxid = new Map;
    for (const pixel of state.pixels) {
      for (const tx of pixel.transactions)
        byTxid.set(tx.txid, tx);
    }
    const givers = new Set;
    for (const input of inputs) {
      const source = byTxid.get(input.txid);
      if (!source || source.inputs.length === 0)
        continue;
      const giver = await authorOf(source);
      if (giver)
        givers.add(giver);
    }
    return givers;
  }
  async function assertMomentAllowed(state, tx) {
    const kind = momentKind(tx);
    if (kind === "mint" || kind === "transfer")
      return;
    const author = await authorOf(tx);
    if (!author) {
      throw new GiftAndRecordError("A gift or a record must say who made it; this transaction has no derivable author.", "authorship");
    }
    const paid = paidOutputs(tx, author);
    if (kind === "gift")
      return;
    const spent = paid.reduce((s, o) => s + o.amount, 0);
    if (spent !== RECORD_PIX) {
      throw new GiftAndRecordError(`A record costs exactly ${RECORD_PIX} PIX, not ${spent}: one into the picture, ` + `one to the person you are recording with, one to the witness who sealed it.`, "record/cost");
    }
    const picture = await pictureAddress();
    const toPicture = paid.filter((o) => o.address === picture).reduce((s, o) => s + o.amount, 0);
    if (toPicture !== 1) {
      throw new GiftAndRecordError(`A record spends 1 PIX into the picture, not ${toPicture}. Without it the record ` + `is free in aggregate — the cost would circulate back among participants and ` + `nothing would bound how much can be written.`, "record/picture-share");
    }
    const givers = await giversBehindInputs(state, tx.inputs);
    givers.delete(author);
    if (givers.size < RECORD_QUORUM) {
      throw new GiftAndRecordError(`A record needs light from ${RECORD_QUORUM} distinct givers; this spends light ` + `from ${givers.size}. It is a quorum, not a fee: three wallets you funded ` + `yourself cannot stand in for three people who chose to give.`, "record/quorum");
    }
  }

  // src/lib/pixel/light-digest.ts
  init_crypto();
  function partToString(p) {
    if (typeof p === "string")
      return p;
    if (typeof p === "number" || typeof p === "boolean")
      return String(p);
    return [...p].map((b) => b.toString(16).padStart(2, "0")).join("");
  }
  async function lightDigest(kind, ...parts) {
    const joined = parts.map(partToString).join("|");
    switch (kind) {
      case "superposition":
        return sha512Hex(`superposition|${parts.map(partToString).join("")}`);
      case "txid":
        return sha512Hex(`txid|${joined}`);
      case "address":
        return sha512Hex(`pix-addr|${joined}`);
      case "beacon":
        return sha512Hex(`light-beacon|${joined}`);
      case "ots-merkle":
        return sha512Hex(`ots-merkle|${joined}`);
      case "optical":
        if (parts.length === 1 && parts[0] instanceof Uint8Array) {
          return sha512Hex(parts[0]);
        }
        return sha512Hex(`optical|${joined}`);
      case "existence":
        return sha512Hex(`existence|${joined}`);
      case "creation":
        return sha512Hex(`creation|${joined}`);
      case "artifact":
        return sha512Hex(`artifact|${joined}`);
      case "leaf":
        return sha512Hex(`leaf|${joined}`);
      default:
        return sha512Hex(`${kind}|${joined}`);
    }
  }

  // src/lib/pixel/transaction.ts
  init_scheme();
  function canonicalTxBody(tx) {
    return JSON.stringify({
      inputs: tx.inputs.map(({ txid, vout }) => ({ txid, vout })),
      outputs: tx.outputs,
      metadata: tx.metadata,
      timestamp: tx.timestamp
    });
  }
  async function txIdentityProblem(tx) {
    const body = canonicalTxBody(tx);
    const commitment = await lightDigest("superposition", body);
    if (commitment !== tx.commitment) {
      return `commitment does not derive from the transaction body (claimed ${String(tx.commitment).slice(0, 16)}…, computed ${commitment.slice(0, 16)}…)`;
    }
    const txid = await lightDigest("txid", commitment, body);
    if (txid !== tx.txid) {
      return `txid does not derive from the transaction body (claimed ${String(tx.txid).slice(0, 16)}…, computed ${txid.slice(0, 16)}…)`;
    }
    return null;
  }
  var CURRENT_SIGNATURE_POLICY = {
    verify: verifyPixel,
    schemeOf: schemeFromSignature
  };
  async function verifySignatureShapeOnly(tx, verify = verifyPixel) {
    if (tx.inputs.length === 0)
      return true;
    const message = `${tx.commitment}|${canonicalTxBody(tx)}`;
    for (const input of tx.inputs) {
      if (!input.signature || !input.publicKey)
        return false;
      const ok = await verify(message, input.signature, input.publicKey);
      if (!ok)
        return false;
    }
    return true;
  }
  async function verifyTransactionSignaturesForOwners(tx, ownerByUtxo, policy = CURRENT_SIGNATURE_POLICY) {
    if (!await verifySignatureShapeOnly(tx, policy.verify))
      return false;
    if (tx.inputs.length === 0)
      return true;
    for (const input of tx.inputs) {
      if (!input.publicKey || !input.signature)
        return false;
      const alg = policy.schemeOf(input.signature);
      if (!alg)
        return false;
      const scheme = alg;
      const owner = ownerByUtxo(input.txid, input.vout);
      if (!owner)
        return false;
      if (await addressForScheme(input.publicKey, scheme) !== owner)
        return false;
    }
    return true;
  }
  // src/lib/pixel/legacy-sig.ts
  init_ml_dsa();
  init_crypto();
  var LEGACY_OTS_LEAF_COUNT = 32;
  var LEGACY_MSG_BITS = 128;
  var LEGACY_HALF_HEX = 16;
  var LEGACY_CHUNK_HEX = 64;
  function legacyMldsaMessage(message, scheme) {
    return new TextEncoder().encode(`pix-sig|${scheme}|${message}`);
  }
  var HEX = /^[0-9a-fA-F]+$/;
  function parseLegacyOts(signatureJson) {
    let raw;
    try {
      raw = JSON.parse(signatureJson);
    } catch {
      return null;
    }
    if (typeof raw !== "object" || raw === null)
      return null;
    const s = raw;
    if (s.alg !== "PIX-HASH-OTS-128")
      return null;
    if (typeof s.leafIndex !== "number" || !Number.isInteger(s.leafIndex))
      return null;
    if (s.leafIndex < 0 || s.leafIndex >= LEGACY_OTS_LEAF_COUNT)
      return null;
    if (typeof s.leafPublicKey !== "string" || !HEX.test(s.leafPublicKey))
      return null;
    const authPath = s.authPath;
    if (!Array.isArray(authPath) || authPath.length !== Math.log2(LEGACY_OTS_LEAF_COUNT))
      return null;
    if (!authPath.every((h) => typeof h === "string" && HEX.test(h)))
      return null;
    const revealed = s.revealed;
    const complements = s.complements;
    if (!Array.isArray(revealed) || revealed.length !== LEGACY_MSG_BITS)
      return null;
    if (!Array.isArray(complements) || complements.length !== LEGACY_MSG_BITS)
      return null;
    if (!revealed.every((h) => typeof h === "string" && h.length === LEGACY_CHUNK_HEX && HEX.test(h))) {
      return null;
    }
    if (!complements.every((h) => typeof h === "string" && h.length === LEGACY_HALF_HEX && HEX.test(h))) {
      return null;
    }
    return {
      alg: "PIX-HASH-OTS-128",
      leafIndex: s.leafIndex,
      leafPublicKey: s.leafPublicKey,
      authPath,
      revealed,
      complements,
      pubCommit: typeof s.pubCommit === "string" ? s.pubCommit : undefined
    };
  }
  function legacyClimbMerkle(leaf, index, authPath) {
    let hash = leaf;
    let i = index;
    for (const sibling of authPath) {
      hash = i % 2 === 0 ? sha512SyncHex(`ots-merkle|${hash}|${sibling}`) : sha512SyncHex(`ots-merkle|${sibling}|${hash}`);
      i = Math.floor(i / 2);
    }
    return hash;
  }
  function verifyLegacyOts(message, signatureJson, publicKey) {
    try {
      const sig = parseLegacyOts(signatureJson);
      if (!sig)
        return false;
      if (sig.pubCommit && sig.complements.length === 0)
        return false;
      const digest = sha512Sync(message);
      const bits = digest.slice(0, LEGACY_MSG_BITS / 8);
      const publicParts = [];
      for (let i = 0;i < LEGACY_MSG_BITS; i++) {
        const byte = bits[Math.floor(i / 8)];
        const bit = byte >> 7 - i % 8 & 1;
        const revealedHash = sha512SyncHex(hexToBytes(sig.revealed[i])).slice(0, LEGACY_HALF_HEX);
        const complement = sig.complements[i];
        publicParts.push(bit === 0 ? `${revealedHash}${complement}` : `${complement}${revealedHash}`);
      }
      if (sha512SyncHex(publicParts.join("|")) !== sig.leafPublicKey)
        return false;
      return legacyClimbMerkle(sig.leafPublicKey, sig.leafIndex, sig.authPath) === canonicalizeHex(publicKey);
    } catch {
      return false;
    }
  }
  function verifyLegacyMldsa(message, signatureJson, publicKey) {
    try {
      const parsed = JSON.parse(signatureJson);
      if (parsed.alg !== "PIX-ML-DSA-65")
        return false;
      if (typeof parsed.sig !== "string" || !HEX.test(parsed.sig))
        return false;
      return ml_dsa65.verify(hexToBytes(parsed.sig), legacyMldsaMessage(message, "PIX-ML-DSA-65"), hexToBytes(publicKey));
    } catch {
      return false;
    }
  }
  async function verifyPixelLegacyPreCtx(message, signatureJson, publicKey) {
    let alg;
    try {
      alg = JSON.parse(signatureJson).alg;
    } catch {
      return false;
    }
    if (alg === "PIX-ML-DSA-65")
      return verifyLegacyMldsa(message, signatureJson, publicKey);
    if (alg === "PIX-HASH-OTS-128")
      return verifyLegacyOts(message, signatureJson, publicKey);
    return false;
  }
  function legacySchemeOf(signatureJson) {
    let alg;
    try {
      alg = JSON.parse(signatureJson).alg;
    } catch {
      return null;
    }
    if (alg === "PIX-ML-DSA-65") {
      const parsed = JSON.parse(signatureJson);
      return typeof parsed.sig === "string" && HEX.test(parsed.sig) ? "PIX-ML-DSA-65" : null;
    }
    if (alg === "PIX-HASH-OTS-128") {
      return parseLegacyOts(signatureJson) ? "PIX-HASH-OTS-128" : null;
    }
    return null;
  }

  // src/lib/pixel/sig-era.ts
  var LEGACY_SIG_ERA_END_HEIGHT = 13;
  function sigEraFor(params) {
    if (params.networkId !== CROWNED_NETWORK_ID)
      return "current";
    if (!Number.isInteger(params.height) || params.height < 0)
      return "current";
    return params.height < LEGACY_SIG_ERA_END_HEIGHT ? "legacy-pre-ctx" : "current";
  }
  var LEGACY_SIGNATURE_POLICY = {
    verify: verifyPixelLegacyPreCtx,
    schemeOf: legacySchemeOf
  };
  function signaturePolicyAtHeight(params) {
    return sigEraFor(params) === "legacy-pre-ctx" ? LEGACY_SIGNATURE_POLICY : CURRENT_SIGNATURE_POLICY;
  }

  // src/lib/pixel/chain.ts
  class OtsLeafReuseError extends Error {
    constructor(message) {
      super(message);
      this.name = "OtsLeafReuseError";
    }
  }
  function collectOtsUsages(txs, lightProof) {
    const out = [];
    for (const tx of txs) {
      const seenInTx = new Set;
      for (const input of tx.inputs) {
        if (!input.signature || !input.publicKey)
          continue;
        const leaf = parseOtsLeafIndex(input.signature);
        if (leaf === null)
          continue;
        const key = otsUsageKey(input.publicKey, leaf);
        if (seenInTx.has(key))
          continue;
        seenInTx.add(key);
        out.push({
          publicKey: input.publicKey,
          leafIndex: leaf,
          source: `tx:${tx.txid.slice(0, 12)}`
        });
      }
    }
    if (lightProof?.signature) {
      const leaf = parseOtsLeafIndex(lightProof.signature);
      if (leaf !== null) {
        out.push({
          publicKey: lightProof.sequencerPublicKey,
          leafIndex: leaf,
          source: `pols:${lightProof.sequence}`
        });
      }
    }
    return out;
  }
  function assertAndMergeOtsLeaves(prior, usages) {
    const next = new Set(prior ?? []);
    const batch = new Set;
    for (const u of usages) {
      const key = otsUsageKey(u.publicKey, u.leafIndex);
      if (next.has(key) || batch.has(key)) {
        throw new OtsLeafReuseError(`OTS_LEAF_REUSED: leaf ${u.leafIndex} for ${u.publicKey.slice(0, 16)}… (${u.source})`);
      }
      batch.add(key);
    }
    for (const k of batch)
      next.add(k);
    return next;
  }
  function rebuildUsedOtsLeaves(pixels) {
    let used = new Set;
    for (const pixel of pixels) {
      const usages = collectOtsUsages(pixel.transactions, pixel.lightProof);
      used = assertAndMergeOtsLeaves(used, usages);
    }
    return used;
  }
  function utxoKey(txid, vout) {
    return `${txid}:${vout}`;
  }
  async function colorFromLight(scene) {
    const proximity = scene.proximity ?? revealProximity(scene.index, 2);
    const { color } = await composePixelColor({
      index: scene.index,
      hash: scene.hash,
      prevHash: scene.prevHash,
      merkleRoot: scene.merkleRoot,
      beacon: scene.beacon,
      sequence: scene.sequence,
      timestamp: scene.timestamp,
      transactions: scene.transactions,
      illuminated: true,
      litNeighbors: proximity
    });
    return { color, proximity };
  }
  async function hashBlock(header) {
    return sha512Hex(`block|${header.index}|${header.prevHash}|${header.merkleRoot}|${header.sequence}|${header.timestamp}|${header.beacon}`);
  }
  var PIXEL_NETWORK_ID = 20553;
  async function assertMembershipRecords(params) {
    const listProblem = membershipListProblem(params.records);
    if (listProblem)
      throw new Error(listProblem);
    const door = bondDoorAt({
      networkId: params.state.networkId,
      founder: founderOf(params.state),
      height: params.height,
      recordsAt: (index) => params.state.pixels[index]?.membership,
      timestampAt: (index) => params.state.pixels[index]?.timestamp ?? 0,
      atTimestamp: params.atTimestamp
    });
    for (const record of params.records ?? []) {
      if (record.includedAt !== params.height) {
        throw new Error(`Membership record claims includedAt #${record.includedAt} inside pixel #${params.height}`);
      }
      const burnOk = record.kind === "sequencer-bond-join" ? bondLockPaidInTxs({
        txs: params.txs,
        utxoOwner: (txid, vout) => params.state.utxos.get(utxoKey(txid, vout))?.address,
        joiner: record.address,
        bondUnits: record.bondUnits ?? 0
      }) : false;
      const problem = await sequencerRecordProblem(record, electableKeysAt(params.state, params.height), {
        networkId: params.state.networkId,
        bondDoorOpen: door.open,
        bondBurnSatisfied: burnOk
      });
      if (problem)
        throw new Error(problem);
    }
  }
  function founderOf(state) {
    const genesis = state.pixels[0];
    if (!genesis)
      throw new Error("Cannot derive membership without a genesis pixel");
    return genesis.lightProof.sequencerAddress;
  }
  function founderKeyOf(pixels) {
    const genesis = pixels[0];
    if (!genesis)
      throw new Error("Cannot derive membership without a genesis pixel");
    return {
      publicKey: genesis.lightProof.sequencerPublicKey,
      scheme: genesis.lightProof.scheme ?? "PIX-HASH-OTS-128"
    };
  }
  function electableKeysFromPixels(pixels, height) {
    const genesis = pixels[0];
    if (!genesis)
      return new Map;
    return memberKeysAt({
      founder: genesis.lightProof.sequencerAddress,
      founderKey: founderKeyOf(pixels),
      height,
      recordsAt: (index) => pixels[index]?.membership
    });
  }
  function electableKeysAt(state, height) {
    return electableKeysFromPixels(state.pixels, height);
  }
  class BlockValidationError extends Error {
    constructor(message) {
      super(message);
      this.name = "BlockValidationError";
    }
  }
  function creditOutputs(working, tx) {
    tx.outputs.forEach((out, vout) => {
      working.set(utxoKey(tx.txid, vout), {
        txid: tx.txid,
        vout,
        amount: out.amount,
        address: out.address
      });
    });
  }
  function outputTotalOf(tx) {
    let total = 0;
    for (const out of tx.outputs) {
      if (!Number.isSafeInteger(out.amount) || out.amount <= 0) {
        throw new BlockValidationError(`Output amount must be a positive integer (tx ${tx.txid.slice(0, 12)}…, got ${out.amount})`);
      }
      total += out.amount;
    }
    if (!Number.isSafeInteger(total)) {
      throw new BlockValidationError(`Output total overflows safe integers (${total})`);
    }
    return total;
  }
  async function applySpendTx(working, tx, policy) {
    const outputTotal = outputTotalOf(tx);
    const seen = new Set;
    let inputTotal = 0;
    for (const input of tx.inputs) {
      const key = utxoKey(input.txid, input.vout);
      if (seen.has(key)) {
        throw new BlockValidationError(`Input ${key} referenced twice in ${tx.txid.slice(0, 12)}…`);
      }
      seen.add(key);
      const utxo = working.get(key);
      if (!utxo) {
        throw new BlockValidationError(`Input ${key} does not exist or is already spent`);
      }
      inputTotal += utxo.amount;
    }
    const authorized = await verifyTransactionSignaturesForOwners(tx, (txid, vout) => working.get(utxoKey(txid, vout))?.address, policy);
    if (!authorized) {
      throw new BlockValidationError(`Unauthorized spend in ${tx.txid.slice(0, 12)}… — signing key is not the UTXO owner`);
    }
    if (outputTotal > inputTotal) {
      throw new BlockValidationError(`Value not conserved in ${tx.txid.slice(0, 12)}… (outputs ${outputTotal} > inputs ${inputTotal})`);
    }
    for (const key of seen)
      working.delete(key);
    creditOutputs(working, tx);
    return inputTotal - outputTotal;
  }
  async function validateAndApplyBlockTxs(params) {
    const { txs, index } = params;
    if (txs.length === 0)
      throw new BlockValidationError("Block carries no transactions");
    if (txs.length > MAX_BLOCK_TXS) {
      throw new BlockValidationError(`Block carries ${txs.length} transactions, over the ${MAX_BLOCK_TXS} limit`);
    }
    const txBytes = JSON.stringify(txs).length;
    if (txBytes > MAX_BLOCK_TX_BYTES) {
      throw new BlockValidationError(`Block transaction set is ${txBytes} bytes, over the ${MAX_BLOCK_TX_BYTES} limit`);
    }
    for (const tx of txs) {
      const metadataBytes = JSON.stringify(tx.metadata ?? {}).length;
      if (metadataBytes > MAX_METADATA_BYTES) {
        throw new BlockValidationError(`Transaction ${tx.txid.slice(0, 12)}… carries ${metadataBytes} bytes of metadata, ` + `over the ${MAX_METADATA_BYTES} limit`);
      }
    }
    const coinbaseCount = txs.filter((t) => t.inputs.length === 0).length;
    if (coinbaseCount !== 1) {
      throw new BlockValidationError(`Block must carry exactly one coinbase (got ${coinbaseCount})`);
    }
    if (txs[0].inputs.length !== 0) {
      throw new BlockValidationError("Coinbase must be the first transaction in the block");
    }
    const working = new Map(params.utxos);
    let fees = 0;
    let coinbaseTotal = 0;
    const enforceMoments = params.history != null && giftAndRecordEnabled();
    for (const tx of txs) {
      const identity = await txIdentityProblem(tx);
      if (identity) {
        throw new BlockValidationError(`Transaction identity does not match content: ${identity}`);
      }
      if (tx.state !== "final" && tx.state !== "revealed") {
        throw new BlockValidationError(`Transaction ${tx.txid.slice(0, 12)}… is ${tx.state}; a pixel only carries revealed light`);
      }
      if (params.sequence != null && tx.lightSequence != null && tx.lightSequence !== params.sequence) {
        throw new BlockValidationError(`Transaction ${tx.txid.slice(0, 12)}… claims lightSequence ${tx.lightSequence}, ` + `but this pixel is sequence ${params.sequence}`);
      }
    }
    for (const tx of txs) {
      if (tx.inputs.length === 0) {
        coinbaseTotal = outputTotalOf(tx);
        creditOutputs(working, tx);
      } else {
        if (enforceMoments)
          await assertMomentAllowed(params.history, tx);
        fees += await applySpendTx(working, tx, params.policy);
      }
    }
    const reward = lightReward(index);
    if (coinbaseTotal !== reward + fees) {
      throw new BlockValidationError(`Coinbase must equal light reward + fees at #${index} (got ${coinbaseTotal}, expected ${reward + fees})`);
    }
    const issuance = coinbaseTotal - fees;
    assertUnderCap(mintedThrough(index), issuance);
    return { utxos: working, fees, coinbaseTotal, issuance };
  }
  function applyTxUtxos(utxos, txs) {
    const next = new Map(utxos);
    for (const tx of txs) {
      for (const input of tx.inputs) {
        const key = utxoKey(input.txid, input.vout);
        if (!next.delete(key)) {
          throw new BlockValidationError(`Replay hit a missing input ${key}`);
        }
      }
      creditOutputs(next, tx);
    }
    return next;
  }
  function deserializeChain(data) {
    const utxos = new Map;
    for (const u of data.utxos ?? []) {
      utxos.set(utxoKey(u.txid, u.vout), u);
    }
    const pixels = data.pixels ?? data.blocks ?? [];
    const usedOtsLeaves = rebuildUsedOtsLeaves(pixels);
    for (const key of data.usedOtsLeaves ?? [])
      usedOtsLeaves.add(key);
    if (utxos.size === 0 && pixels.length > 0) {
      let map = new Map;
      for (const pixel of pixels) {
        map = applyTxUtxos(map, pixel.transactions);
      }
      return {
        networkId: data.networkId ?? PIXEL_NETWORK_ID,
        pixels,
        utxos: map,
        pending: data.pending ?? [],
        sequencers: data.sequencers,
        providers: data.providers,
        pendingSince: data.pendingSince,
        usedOtsLeaves
      };
    }
    return {
      networkId: data.networkId ?? PIXEL_NETWORK_ID,
      pixels,
      utxos,
      pending: data.pending ?? [],
      sequencers: data.sequencers,
      providers: data.providers,
      pendingSince: data.pendingSince,
      usedOtsLeaves
    };
  }
  function resolveElectable(_block, pixels, height) {
    const genesis = pixels[0];
    if (!genesis)
      return [];
    return membersAt({
      founder: genesis.lightProof.sequencerAddress,
      height,
      recordsAt: (index) => pixels[index]?.membership
    });
  }
  async function verifyChain(state) {
    if (state.pixels.length === 0)
      return false;
    const policyAt = (height) => signaturePolicyAtHeight({ networkId: state.networkId, height });
    let usedOts = new Set;
    let replayUtxos = new Map;
    let replayMinted = 0;
    for (let i = 0;i < state.pixels.length; i++) {
      const block = state.pixels[i];
      if (i > 0 && block.prevHash !== state.pixels[i - 1].hash)
        return false;
      if (block.index !== i)
        return false;
      if (i > 0 && block.sequence !== state.pixels[i - 1].sequence + 1)
        return false;
      if (proofBindingProblem(block))
        return false;
      const skipCount = block.lightProof.skipCount ?? 0;
      const prevHash = i === 0 ? "0".repeat(128) : state.pixels[i - 1].hash;
      const electable = resolveElectable(block, state.pixels, i);
      if (!electable.includes(block.lightProof.sequencerAddress))
        return false;
      const bound = block.lightProof.electable ?? [];
      if (bound.length === 0)
        return false;
      if (bound.join("|") !== electable.join("|"))
        return false;
      try {
        await assertMembershipRecords({
          state: {
            ...state,
            pixels: state.pixels.slice(0, Math.max(i, 1)),
            utxos: replayUtxos
          },
          height: block.index,
          records: block.membership,
          txs: block.transactions,
          atTimestamp: block.timestamp
        });
      } catch {
        return false;
      }
      if (i > 0 && !(block.timestamp > state.pixels[i - 1].timestamp))
        return false;
      const expectedSequencer = selectSequencerWithSkip(prevHash, block.sequence, electable, skipCount);
      if (block.lightProof.sequencerAddress !== expectedSequencer)
        return false;
      if (!await verifyLightProof(block.lightProof, expectedSequencer, policyAt(i).verify))
        return false;
      try {
        assertFieldWitnessesMatch(block.lightProof.fieldDigest, block.index, priorFieldColors(state.pixels.slice(0, i)));
        assertFieldWitnessesBodyMatch(block.field, block.index, priorFieldColors(state.pixels.slice(0, i)));
        const replayWaveParams = {
          tipIndex: block.index,
          sequence: block.sequence,
          prevHash: block.prevHash,
          merkleRoot: block.merkleRoot,
          priorTipHashes: state.pixels.slice(0, i).map((p) => p.hash)
        };
        assertWaveDigestMatch(block.lightProof.waveDigest, replayWaveParams);
        assertWaveHitsBodyMatch(block.wave, replayWaveParams);
        const picture = await buildSpatialPicture(state.pixels.slice(0, i + 1));
        assertSpatialRootMatch(block.lightProof.spatialRoot, picture.spatialRoot, block.index);
        await assertLitCellsRootMatch({
          claimed: block.lightProof.litCellsRoot,
          pixel: block,
          required: litCellsRequiredAt({ networkId: state.networkId, height: block.index })
        });
      } catch {
        return false;
      }
      if (skipCount > 0 && i > 0) {
        const parent = state.pixels[i - 1];
        if (block.timestamp < parent.timestamp + POLS_STALL_MS)
          return false;
      }
      const root = await merkleRoot(block.transactions.map((t) => t.txid));
      if (root !== block.merkleRoot)
        return false;
      const hash = await hashBlock({
        index: block.index,
        prevHash: block.prevHash,
        merkleRoot: block.merkleRoot,
        sequence: block.sequence,
        timestamp: block.timestamp,
        beacon: block.lightProof.beacon
      });
      if (hash !== block.hash)
        return false;
      if (!block.illuminated)
        return false;
      const { color, proximity } = await colorFromLight({
        index: block.index,
        hash: block.hash,
        prevHash: block.prevHash,
        merkleRoot: block.merkleRoot,
        beacon: block.lightProof.beacon,
        sequence: block.sequence,
        timestamp: block.timestamp,
        transactions: block.transactions,
        proximity: block.proximity
      });
      if (color.r !== block.color.r || color.g !== block.color.g || color.b !== block.color.b) {
        return false;
      }
      if (proximity.join(",") !== block.proximity.join(","))
        return false;
      try {
        const applied = await validateAndApplyBlockTxs({
          utxos: replayUtxos,
          txs: block.transactions,
          index: block.index,
          sequence: block.sequence,
          history: { ...state, pixels: state.pixels.slice(0, i) },
          policy: policyAt(i)
        });
        replayUtxos = applied.utxos;
        replayMinted += applied.issuance;
      } catch {
        return false;
      }
      try {
        usedOts = assertAndMergeOtsLeaves(usedOts, collectOtsUsages(block.transactions, block.lightProof));
      } catch {
        return false;
      }
    }
    if (replayMinted !== mintedThrough(state.pixels.length))
      return false;
    for (const [key, utxo] of state.utxos) {
      const replayed = replayUtxos.get(key);
      if (!replayed)
        return false;
      if (replayed.amount !== utxo.amount || replayed.address !== utxo.address)
        return false;
    }
    return true;
  }

  // src/lib/pixel/native-phone-hold.ts
  init_crypto();
  init_scheme();

  // src/lib/pixel/people-wallet-seal.ts
  init_crypto();
  var PIN_WRAP_ALG = "AES-GCM-256";
  var PIN_PBKDF2_ITERATIONS = 210000;
  var PIN_MIN_LENGTH = 6;
  function assertPin(pin) {
    const p = pin.normalize("NFKC").trim();
    if (p.length < PIN_MIN_LENGTH) {
      throw new Error(`PIN must be at least ${PIN_MIN_LENGTH} characters`);
    }
    return p;
  }
  async function deriveAesKey(pin, salt, iterations) {
    const base = await crypto.subtle.importKey("raw", new TextEncoder().encode(pin), "PBKDF2", false, ["deriveKey"]);
    return crypto.subtle.deriveKey({ name: "PBKDF2", salt, iterations, hash: "SHA-256" }, base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
  }
  async function wrapSeedWithPin(seed, pin) {
    if (seed.length !== 32)
      throw new Error("seed must be 32 bytes");
    const p = assertPin(pin);
    const salt = randomBytes2(16);
    const iv = randomBytes2(12);
    const key = await deriveAesKey(p, salt, PIN_PBKDF2_ITERATIONS);
    const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, asBufferSource(seed)));
    return {
      v: 1,
      alg: PIN_WRAP_ALG,
      salt: bytesToHex(salt),
      iv: bytesToHex(iv),
      ciphertext: bytesToHex(ct),
      iterations: PIN_PBKDF2_ITERATIONS
    };
  }
  async function unwrapSeedWithPin(wrapped, pin) {
    if (wrapped.v !== 1 || wrapped.alg !== PIN_WRAP_ALG) {
      throw new Error("Unsupported wallet seal");
    }
    const p = assertPin(pin);
    const salt = hexToBytes(wrapped.salt);
    const iv = hexToBytes(wrapped.iv);
    const ct = hexToBytes(wrapped.ciphertext);
    const iterations = wrapped.iterations || PIN_PBKDF2_ITERATIONS;
    const key = await deriveAesKey(p, salt, iterations);
    try {
      const pt = new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv }, key, ct));
      if (pt.length !== 32)
        throw new Error("bad seed length");
      return pt;
    } catch {
      throw new Error("Wrong PIN — vault stays sealed");
    }
  }

  // src/lib/pixel/phone-hold.ts
  init_sha3();
  // src/lib/pixel/tip-mirrors-config.ts
  function builtinTipMirrors() {
    return {
      networkId: CROWNED_NETWORK_ID,
      genesisHash: CROWNED_GENESIS_HASH,
      genesisPrefix: "f1d193f62d54e982",
      mirrors: [
        {
          id: "railway-primary",
          rpc: PUBLIC_TIP_RPC_DEFAULT,
          role: "primary"
        }
      ],
      gossipSeeds: []
    };
  }

  // src/lib/pixel-rpc.ts
  function defaultPixelRpc() {
    const fromEnv = "({})"?.VITE_PIXEL_RPC;
    const trimmed = fromEnv?.trim();
    if (trimmed)
      return trimmed;
    return PUBLIC_TIP_RPC_DEFAULT;
  }
  function tipRpcCandidates(override) {
    const out = [];
    const seen = new Set;
    const push = (u) => {
      const t = u?.trim().replace(/\/$/, "");
      if (!t || seen.has(t))
        return;
      seen.add(t);
      out.push(t);
    };
    push(override);
    push(defaultPixelRpc());
    try {
      const mirrors = builtinTipMirrors();
      if (mirrors.networkId === CROWNED_NETWORK_ID && mirrors.genesisHash === CROWNED_GENESIS_HASH) {
        for (const m of mirrors.mirrors)
          push(m.rpc);
      }
    } catch {}
    return out;
  }

  // src/lib/pixel/phone-hold.ts
  var PHONE_HOLD_ANCHORS = {
    networkId: CROWNED_NETWORK_ID,
    venues: {
      "ethereum-sepolia": {
        contract: "0xA4Dc733fcb075b5c880eB1067225f5064bbff963",
        rpc: "https://ethereum-sepolia-rpc.publicnode.com"
      },
      "robinhood-testnet": {
        contract: "0xA4Dc733fcb075b5c880eB1067225f5064bbff963",
        rpc: "https://testnet.rpc.robinhood.com"
      }
    }
  };
  function phoneHoldThesis() {
    return {
      checks: [
        "the genesis is the one public Earth, in full, not a look-alike prefix",
        "the network is 20553",
        "every pixel passes the same replay a node applies",
        "every merkle root, transaction id, spend, and the PIX supply add up on their own",
        "when a public chain answers, the anchored tip hash matches what this copy holds"
      ],
      laptopStill: [
        "a full node: listen for peers, serve the tip, stay awake as a witness",
        "seal a node key in a folder on disk",
        "keep the copy after the phone browser clears storage",
        "run verify:crowned as a command that does not depend on this website"
      ],
      pays: "Joining does not pay PIX, a wage, or a stake reward."
    };
  }
  function keccakSelector(sig) {
    const h = keccak_256(new TextEncoder().encode(sig));
    return "0x" + Array.from(h.slice(0, 4)).map((b) => b.toString(16).padStart(2, "0")).join("");
  }
  var word = (n) => BigInt(n).toString(16).padStart(64, "0");
  var dynBytes = (hex) => {
    const clean2 = hex.replace(/^0x/, "");
    const bytes = clean2.length / 2;
    const padded = clean2.padEnd(Math.ceil(bytes / 32) * 64, "0");
    return word(bytes) + padded;
  };
  async function ethCall(url, to, data, fetchImpl) {
    try {
      const res = await fetchImpl(url, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: 1,
          method: "eth_call",
          params: [{ to, data }, "latest"]
        }),
        signal: AbortSignal.timeout(12000)
      });
      if (!res.ok)
        return null;
      const body = await res.json();
      if (body.error)
        return null;
      return body.result ?? null;
    } catch {
      return null;
    }
  }
  function item(ok, label, detail) {
    return detail ? { ok, label, detail } : { ok, label };
  }
  async function recountHistory(pixels) {
    const utxos = new Map;
    let coinbaseTotal = 0;
    let feeTotal = 0;
    let txCount = 0;
    let identityOk = 0;
    let rootsOk = 0;
    let spendErrors = 0;
    for (const p of pixels) {
      if (await merkleRoot(p.transactions.map((t) => t.txid)) === p.merkleRoot)
        rootsOk++;
      for (const tx of p.transactions) {
        txCount++;
        const body = canonicalTxBody(tx);
        const commitment = await lightDigest("superposition", body);
        if (commitment === tx.commitment && await lightDigest("txid", commitment, body) === tx.txid) {
          identityOk++;
        }
        let inputTotal = 0;
        for (const input of tx.inputs) {
          const key = `${input.txid}:${input.vout}`;
          const amount = utxos.get(key);
          if (amount === undefined)
            spendErrors++;
          else {
            inputTotal += amount;
            utxos.delete(key);
          }
        }
        let outputTotal = 0;
        tx.outputs.forEach((o, vout) => {
          utxos.set(`${tx.txid}:${vout}`, o.amount);
          outputTotal += o.amount;
        });
        if (tx.inputs.length === 0)
          coinbaseTotal += outputTotal;
        else
          feeTotal += inputTotal - outputTotal;
      }
    }
    const issuance = coinbaseTotal - feeTotal;
    const scheduled = mintedThrough(pixels.length);
    const liveSupply = [...utxos.values()].reduce((s, a) => s + a, 0);
    return { rootsOk, identityOk, txCount, spendErrors, issuance, scheduled, liveSupply };
  }
  async function checkHeldCopy(copy, opts) {
    const thesis = phoneHoldThesis();
    const pixels = copy.pixels;
    const genesis = pixels[0]?.hash ?? "";
    const items = [];
    items.push(item(copy.networkId === CROWNED_NETWORK_ID, "network is the one public Earth", String(copy.networkId)));
    items.push(item(isCrownedGenesisHash(genesis) && genesis === CROWNED_GENESIS_HASH, "genesis is the ceremony hash in full", genesis ? `${genesis.slice(0, 16)}…` : "missing"));
    let replayOk = false;
    try {
      const state = deserializeChain({
        networkId: copy.networkId,
        pixels,
        utxos: [],
        pending: [],
        sequencers: copy.sequencers
      });
      replayOk = pixels.length > 0 && await verifyChain(state);
    } catch {
      replayOk = false;
    }
    items.push(item(replayOk, "every pixel passes the same replay a node applies"));
    const counted = pixels.length > 0 ? await recountHistory(pixels) : null;
    if (counted) {
      items.push(item(counted.rootsOk === pixels.length, "every merkle root recomputes", `${counted.rootsOk}/${pixels.length}`));
      items.push(item(counted.identityOk === counted.txCount, "every transaction id comes from its own content", `${counted.identityOk}/${counted.txCount}`));
      items.push(item(counted.spendErrors === 0, "no payment spends coins that did not exist", `${counted.spendErrors} bad`));
      items.push(item(counted.issuance === counted.scheduled && counted.liveSupply === counted.scheduled, "PIX supply matches the schedule", `${counted.liveSupply} PIX`));
    } else {
      items.push(item(false, "history is empty"));
    }
    const anchors = { reachable: 0, agreed: 0, notes: [] };
    const wantAnchors = opts?.checkAnchors !== false;
    if (wantAnchors && pixels.length > 0 && replayOk) {
      const fetchImpl = opts?.fetchImpl ?? fetch;
      const tip = pixels[pixels.length - 1];
      for (const [venue, info] of Object.entries(PHONE_HOLD_ANCHORS.venues)) {
        const highest = await ethCall(info.rpc, info.contract, keccakSelector("highestAnchored(uint64)") + word(PHONE_HOLD_ANCHORS.networkId), fetchImpl);
        if (highest === null) {
          anchors.notes.push(`${venue}: public chain did not answer`);
          continue;
        }
        anchors.reachable++;
        const highestNum = Number(BigInt(highest));
        const height = Math.min(highestNum, tip.index);
        const pixel = pixels[height];
        if (!pixel) {
          anchors.notes.push(`${venue}: anchored height ${height} is not in this copy`);
          continue;
        }
        const head = word(PHONE_HOLD_ANCHORS.networkId) + word(height) + word(128) + word(128 + 32 + 64);
        const matches = await ethCall(info.rpc, info.contract, keccakSelector("matches(uint64,uint64,bytes,bytes)") + head + dynBytes(pixel.hash) + dynBytes(pixel.lightProof.spatialRoot), fetchImpl);
        const agreed = matches !== null && BigInt(matches) === 1n;
        if (agreed) {
          anchors.agreed++;
          anchors.notes.push(`${venue}: pixel #${height} matches the public chain`);
        } else {
          anchors.notes.push(`${venue}: public chain did not match pixel #${height}`);
        }
      }
      if (anchors.reachable === 0) {
        items.push(item(true, "public-chain anchors were not reachable from this phone", "internal replay still stands; laptop verify:crowned can try again"));
      } else {
        items.push(item(anchors.agreed === anchors.reachable, "reachable public chains confirm the anchored tip", `${anchors.agreed}/${anchors.reachable}`));
      }
    } else if (!wantAnchors) {
      anchors.notes.push("anchor read skipped");
    }
    const ok = items.every((row) => row.ok);
    return {
      ok,
      genesisPrefix: genesis.slice(0, 16) || CROWNED_GENESIS_PREFIX,
      pixelCount: pixels.length,
      txCount: counted?.txCount ?? 0,
      supply: counted?.liveSupply ?? 0,
      items,
      anchors,
      checked: thesis.checks,
      laptopStill: thesis.laptopStill,
      error: ok ? undefined : "This copy did not pass the check."
    };
  }
  async function fetchPublicTipCopy(opts) {
    const fetchImpl = opts?.fetchImpl ?? fetch;
    const override = opts?.rpc?.trim().replace(/\/$/, "");
    const candidates = override ? [override, ...tipRpcCandidates(override)] : tipRpcCandidates();
    let last = "no tip answered";
    for (const base of candidates) {
      try {
        const res = await fetchImpl(`${base}/sync`, { signal: AbortSignal.timeout(60000) });
        if (!res.ok) {
          last = `HTTP ${res.status} from ${base}`;
          continue;
        }
        const sync = await res.json();
        if (!Array.isArray(sync.pixels) || sync.pixels.length === 0) {
          last = "tip returned an empty picture";
          continue;
        }
        const genesis = sync.pixels[0]?.hash ?? "";
        if (sync.networkId !== CROWNED_NETWORK_ID || genesis !== CROWNED_GENESIS_HASH) {
          throw new Error(`refuse wrong Earth — want genesis ${CROWNED_GENESIS_PREFIX}… on network ${CROWNED_NETWORK_ID}`);
        }
        return {
          networkId: sync.networkId,
          genesisHash: genesis,
          pixels: sync.pixels,
          sequencers: Array.isArray(sync.sequencers) ? sync.sequencers : [],
          savedAt: Date.now(),
          checkedAt: null,
          check: null
        };
      } catch (e) {
        if (e instanceof Error && e.message.startsWith("refuse wrong Earth"))
          throw e;
        last = e instanceof Error ? e.message : String(e);
      }
    }
    throw new Error(`Could not join the public tip. ${last}`);
  }

  // src/lib/pixel/native-phone-hold.ts
  var NATIVE_HOLD_CHAIN_FILE = "chain.json";
  var NATIVE_HOLD_KEY_FILE = "nodekey.json";
  var NATIVE_HOLD_PASSPHRASE_MIN = 6;
  var NATIVE_HOLD_WORDS = ["Open", "Join", "Hold", "Check"];
  function nativePhoneHoldThesis() {
    return {
      words: NATIVE_HOLD_WORDS,
      pays: "Joining pays no PIX.",
      genesis: `Genesis stays the ceremony hash ${CROWNED_GENESIS_PREFIX}.`,
      lab: "Lab hold. Not a production L1. Not an AWS-proof mesh. Not a full node.",
      notThis: ["a browser tab", "a PWA or Add to Home Screen", "pixel init", "a new Earth"],
      iphoneClosed: "iPhone Check is required. Hold while the app is open. Closed-app hold on iPhone is not claimed until it is proved."
    };
  }
  function isSealedKey(value) {
    if (typeof value !== "object" || value === null)
      return false;
    const v = value;
    return v.v === 2 && typeof v.sealedSeed === "object" && v.sealedSeed !== null;
  }
  function isPlainKey(value) {
    if (typeof value !== "object" || value === null)
      return false;
    const v = value;
    return typeof v.seed === "string" && typeof v.address === "string" && v.v !== 2;
  }
  function assertPassphrase(passphrase) {
    const p = passphrase.normalize("NFKC").trim();
    if (p.length < NATIVE_HOLD_PASSPHRASE_MIN) {
      throw new Error(`Passphrase must be at least ${NATIVE_HOLD_PASSPHRASE_MIN} characters.`);
    }
    return p;
  }
  function continuesHeld(held, next) {
    if (next.length < held.length)
      return false;
    for (let i = 0;i < held.length; i++) {
      if (held[i].hash !== next[i].hash)
        return false;
    }
    return true;
  }
  async function readJson(store, name) {
    const raw = await store.read(name);
    if (!raw)
      return null;
    try {
      return JSON.parse(raw);
    } catch {
      return null;
    }
  }
  async function writeJson(store, name, value) {
    await store.write(name, JSON.stringify(value));
  }

  class NativePhoneHold {
    store;
    opts;
    opened = false;
    note = "";
    error = "";
    constructor(store, opts) {
      this.store = store;
      this.opts = opts;
    }
    async status() {
      const copy = await this.loadCopy();
      const key = await this.loadKeyPublic();
      const joined = Boolean(copy && copy.networkId === CROWNED_NETWORK_ID && isCrownedGenesisHash(copy.genesisHash) && copy.genesisHash === CROWNED_GENESIS_HASH);
      const held = Boolean(key?.sealed);
      const checked = Boolean(copy?.check?.ok);
      let step = "open";
      if (this.opened || joined || held)
        step = "join";
      if (joined)
        step = held ? checked ? "done" : "check" : "hold";
      if (!this.opened && !joined)
        step = "open";
      return {
        step,
        opened: this.opened || joined,
        joined,
        held,
        checked,
        genesisPrefix: copy?.genesisHash.slice(0, 16) || CROWNED_GENESIS_PREFIX,
        networkId: copy?.networkId ?? CROWNED_NETWORK_ID,
        pixelCount: copy?.pixels.length ?? 0,
        key,
        check: copy?.check ?? null,
        note: this.note,
        error: this.error
      };
    }
    async open() {
      this.error = "";
      this.opened = true;
      const copy = await this.loadCopy();
      this.note = copy ? `This phone already holds a copy. Genesis ${copy.genesisHash.slice(0, 16)}. Read that back.` : `Read this genesis back: ${CROWNED_GENESIS_PREFIX}`;
      return this.status();
    }
    async join() {
      this.error = "";
      if (!this.opened)
        this.opened = true;
      const held = await this.loadCopy();
      const fetched = await fetchPublicTipCopy({
        rpc: this.opts?.rpc,
        fetchImpl: this.opts?.fetchImpl
      });
      if (held && held.pixels.length > 0 && !continuesHeld(held.pixels, fetched.pixels)) {
        throw new Error("The public tip does not continue the copy this phone already holds.");
      }
      await writeJson(this.store, NATIVE_HOLD_CHAIN_FILE, fetched);
      await this.ensureKey();
      this.note = `Joined. Genesis ${fetched.genesisHash.slice(0, 16)}. ${fetched.pixels.length} pixels on this phone.`;
      return this.status();
    }
    async hold(passphrase) {
      this.error = "";
      const copy = await this.loadCopy();
      if (!copy)
        throw new Error("Join first.");
      const pin = assertPassphrase(passphrase);
      const raw = await readJson(this.store, NATIVE_HOLD_KEY_FILE);
      if (isSealedKey(raw)) {
        this.note = "Key already sealed.";
        return this.status();
      }
      if (!isPlainKey(raw))
        throw new Error("No key on this phone yet. Join first.");
      const sealed = {
        v: 2,
        sealedSeed: await wrapSeedWithPin(hexToBytes(raw.seed), pin),
        address: raw.address,
        publicKey: raw.publicKey,
        label: raw.label,
        scheme: raw.scheme,
        nextLeaf: raw.nextLeaf
      };
      await writeJson(this.store, NATIVE_HOLD_KEY_FILE, sealed);
      const now = await readJson(this.store, NATIVE_HOLD_KEY_FILE);
      if (!isSealedKey(now) || now.seed) {
        throw new Error("Seal did not take effect.");
      }
      this.note = "Key sealed. Keep the passphrase somewhere you will still have it.";
      return this.status();
    }
    async check() {
      this.error = "";
      const copy = await this.loadCopy();
      if (!copy)
        throw new Error("Join first.");
      const result = await checkHeldCopy(copy, {
        fetchImpl: this.opts?.fetchImpl,
        checkAnchors: this.opts?.checkAnchors
      });
      const next = { ...copy, checkedAt: Date.now(), check: result };
      await writeJson(this.store, NATIVE_HOLD_CHAIN_FILE, next);
      if (!result.ok) {
        this.error = result.error ?? "This copy did not pass the check.";
        this.note = "";
        const status = await this.status();
        return { ...status, error: this.error };
      }
      this.note = `Checked. Genesis ${result.genesisPrefix}. ${result.pixelCount} pixels.`;
      return this.status();
    }
    async openSealedSeed(passphrase) {
      const raw = await readJson(this.store, NATIVE_HOLD_KEY_FILE);
      if (!isSealedKey(raw))
        throw new Error("Key is not sealed.");
      const seed = await unwrapSeedWithPin(raw.sealedSeed, assertPassphrase(passphrase));
      return Array.from(seed).map((b) => b.toString(16).padStart(2, "0")).join("");
    }
    async loadCopy() {
      const copy = await readJson(this.store, NATIVE_HOLD_CHAIN_FILE);
      if (!copy || !Array.isArray(copy.pixels) || copy.pixels.length === 0)
        return null;
      try {
        deserializeChain({
          networkId: copy.networkId,
          pixels: copy.pixels,
          utxos: [],
          pending: [],
          sequencers: copy.sequencers ?? []
        });
      } catch {
        return null;
      }
      return copy;
    }
    async loadKeyPublic() {
      const raw = await readJson(this.store, NATIVE_HOLD_KEY_FILE);
      if (isSealedKey(raw)) {
        return {
          address: raw.address,
          publicKey: raw.publicKey,
          label: raw.label,
          scheme: raw.scheme,
          sealed: true
        };
      }
      if (isPlainKey(raw)) {
        return {
          address: raw.address,
          publicKey: raw.publicKey,
          label: raw.label,
          scheme: raw.scheme,
          sealed: false
        };
      }
      return null;
    }
    async ensureKey() {
      const existing = await readJson(this.store, NATIVE_HOLD_KEY_FILE);
      if (isSealedKey(existing) || isPlainKey(existing))
        return;
      const kp = await generatePixelKeypair("PIX-ML-DSA-65");
      const plain = {
        seed: kp.seed,
        address: kp.address,
        publicKey: kp.publicKey,
        label: "phone-hold",
        scheme: kp.scheme ?? "PIX-ML-DSA-65",
        nextLeaf: 0
      };
      await writeJson(this.store, NATIVE_HOLD_KEY_FILE, plain);
    }
  }

  // phone-hold/src/app.ts
  var thesis = nativePhoneHoldThesis();
  function nativeStore() {
    const android = window.PixelHoldNative;
    const ios = window.webkit?.messageHandlers?.pixelHold;
    if (!android && !ios) {
      throw new Error("This hold is the phone app. A browser tab is not this hold.");
    }
    if (android) {
      return {
        async read(name) {
          const v = await android.read(name);
          return v ? v : null;
        },
        async write(name, contents) {
          await android.write(name, contents);
        }
      };
    }
    async function iosCall(op, body) {
      const handler = ios;
      const v = await handler.postMessage({ op, ...body });
      return typeof v === "string" ? v : "";
    }
    return {
      async read(name) {
        const v = await iosCall("read", { name });
        return v ? v : null;
      },
      async write(name, contents) {
        await iosCall("write", { name, contents });
      }
    };
  }
  function $(id2) {
    const el = document.getElementById(id2);
    if (!el)
      throw new Error(`missing #${id2}`);
    return el;
  }
  function setText(id2, text) {
    $(id2).textContent = text;
  }
  function render(status, busy) {
    const step = status.step;
    setText("genesis", `${status.genesisPrefix}…`);
    setText("network", String(status.networkId || CROWNED_NETWORK_ID));
    setText("pixels", status.joined ? `${status.pixelCount} pixels on this phone` : "No copy on this phone yet");
    for (const word2 of NATIVE_HOLD_WORDS) {
      const mark = document.getElementById(`step-${word2.toLowerCase()}`);
      if (!mark)
        continue;
      const order = ["open", "join", "hold", "check", "done"];
      const here = order.indexOf(step);
      const mine = order.indexOf(word2.toLowerCase());
      mark.classList.toggle("on", mine === here || step === "done" && word2 === "Check");
      mark.classList.toggle("done", mine < here || step === "done");
    }
    const openBtn = $("btn-open");
    const joinBtn = $("btn-join");
    const holdBtn = $("btn-hold");
    const checkBtn = $("btn-check");
    const pass = $("pass-wrap");
    openBtn.hidden = step !== "open";
    joinBtn.hidden = !(step === "join" || step === "done" || status.joined);
    holdBtn.hidden = !(step === "hold" || status.joined && !status.held);
    checkBtn.hidden = !(step === "check" || step === "done" || status.joined && status.held);
    pass.hidden = holdBtn.hidden;
    for (const b of [openBtn, joinBtn, holdBtn, checkBtn])
      b.disabled = busy;
    const note = $("note");
    const error = $("error");
    note.textContent = status.note || "";
    error.textContent = status.error || "";
    note.hidden = !status.note;
    error.hidden = !status.error;
    const result = $("result");
    if (status.check?.ok) {
      result.hidden = false;
      result.innerHTML = status.check.items.map((row) => `<li>${row.label}${row.detail ? ` — ${row.detail}` : ""}</li>`).join("");
    } else {
      result.hidden = true;
      result.innerHTML = "";
    }
    setText("keep", status.held ? "This phone holds the chain and a sealed key." : status.joined ? "Joined. Press Hold to seal the key and keep the chain." : "Open, join the same Earth, hold the chain, then check it.");
  }
  async function boot() {
    setText("lead", "Open. Join. Hold. Check. Same words on every phone.");
    setText("honest", `${thesis.pays} ${thesis.genesis} ${thesis.lab}`);
    setText("genesis", `${CROWNED_GENESIS_PREFIX}…`);
    let store;
    try {
      store = nativeStore();
    } catch (e) {
      setText("error", e instanceof Error ? e.message : String(e));
      $("error").hidden = false;
      for (const id2 of ["btn-open", "btn-join", "btn-hold", "btn-check"]) {
        $(id2).disabled = true;
      }
      return;
    }
    const hold = new NativePhoneHold(store);
    let busy = false;
    async function run(fn) {
      if (busy)
        return;
      busy = true;
      render(await hold.status(), true);
      try {
        const next = await fn();
        render(next, false);
      } catch (e) {
        hold.error = e instanceof Error ? e.message : String(e);
        hold.note = "";
        render(await hold.status(), false);
      } finally {
        busy = false;
      }
    }
    $("btn-open").onclick = () => void run(() => hold.open());
    $("btn-join").onclick = () => void run(() => hold.join());
    $("btn-hold").onclick = () => void run(() => hold.hold(document.getElementById("pass").value));
    $("btn-check").onclick = () => void run(() => hold.check());
    const start = await hold.status();
    if (start.joined) {
      hold.opened = true;
      hold.note = `This phone kept the chain. Genesis ${start.genesisPrefix}. Press Check.`;
    }
    render(await hold.status(), false);
  }
  boot();
})();
