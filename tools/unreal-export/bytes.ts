/** Collects numbers for a binary file, lowest byte first. Every file begins with four letters and a version (unreal/Data/README.md). */
export class Bytes {
  private readonly parts: Uint8Array[] = [];

  constructor(letters: string, version: number) { this.text(letters, 4); this.whole(version); }

  /** ASCII letters, filled up with zeros. */
  text(s: string, length: number): this {
    if (s.length > length) throw new Error(`Too long: ${s}`);
    const b = new Uint8Array(length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i);
    this.parts.push(b); return this;
  }
  /** 32 bits each, not negative. */
  whole(...v: number[]): this { return this.view(4 * v.length, (d) => { v.forEach((n, i) => { d.setUint32(i * 4, n, true); }); }); }
  /** 64 bits each. */
  exact(...v: number[]): this { return this.view(8 * v.length, (d) => { v.forEach((n, i) => { d.setFloat64(i * 8, n, true); }); }); }
  /** 32 bits each. */
  numbers(v: ArrayLike<number>): this { return this.view(4 * v.length, (d) => { for (let i = 0; i < v.length; i++) d.setFloat32(i * 4, v[i], true); }); }
  indices(v: ArrayLike<number>): this { return this.view(4 * v.length, (d) => { for (let i = 0; i < v.length; i++) d.setUint32(i * 4, v[i], true); }); }
  /** 0 to 1 in one byte each, filled up to a multiple of four bytes. */
  shares(v: ArrayLike<number>): this { return this.view(Math.ceil(v.length / 4) * 4, (d) => { for (let i = 0; i < v.length; i++) d.setUint8(i, Math.round(Math.min(1, Math.max(0, v[i])) * 255)); }); }

  private view(length: number, fill: (d: DataView) => void): this { const b = new Uint8Array(length); fill(new DataView(b.buffer)); this.parts.push(b); return this; }

  get all(): Uint8Array {
    const out = new Uint8Array(this.parts.reduce((n, p) => n + p.length, 0)); let at = 0;
    for (const p of this.parts) { out.set(p, at); at += p.length; }
    return out;
  }
}
