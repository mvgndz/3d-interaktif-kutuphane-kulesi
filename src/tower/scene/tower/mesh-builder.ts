import { BufferGeometry, Color, Float32BufferAttribute, Matrix4, Vector3 } from "three";

export type RingFn = (theta: number, out: Vector3) => Vector3;
type Facing = "out" | "in" | "up" | "down";

export type Style = {
  /** 1'den başlayan kat numarası; 0: kat dışı. */
  floor?: number;
  /** Gölgelendiricideki malzeme türü. */
  kind?: number;
  color?: Color;
  /** Doku yönünü çevirir: dikey ahşapta damar yukarı akar. */
  turn?: boolean;
};

type BandOptions = Style & {
  segments: number;
  facing: Facing;
  from?: number;
  to?: number;
  /** Her dilim kendi düz yüzeyini alır (cam paneller için). */
  faceted?: boolean;
  /** Doku kavis boyunca değil zemin planında akar (parke, taş döşeme). */
  planar?: boolean;
};

const WHITE = new Color(1, 1, 1);
const TAU = Math.PI * 2;

/** Aynı malzemeyi paylaşan bütün parçaları tek geometride toplar; çizim çağrısı sayısı parça sayısından bağımsız kalır. */
export class MeshBuilder {
  private readonly positions: number[] = [];
  private readonly normals: number[] = [];
  private readonly uvs: number[] = [];
  private readonly colors: number[] = [];
  private readonly meta: number[] = [];
  private readonly indices: number[] = [];

  private vertex(p: Vector3, n: Vector3, u: number, v: number, style: Style): number {
    const color = style.color ?? WHITE;
    this.positions.push(p.x, p.y, p.z);
    this.normals.push(n.x, n.y, n.z);
    if (style.turn) this.uvs.push(v, u);
    else this.uvs.push(u, v);
    this.colors.push(color.r, color.g, color.b);
    this.meta.push(style.floor ?? 0, style.kind ?? 0);
    return this.positions.length / 3 - 1;
  }

  private triangle(a: number, b: number, c: number, facing: Vector3) {
    const p = this.positions;
    const [ax, ay, az] = [p[a * 3]!, p[a * 3 + 1]!, p[a * 3 + 2]!];
    const [ux, uy, uz] = [p[b * 3]! - ax, p[b * 3 + 1]! - ay, p[b * 3 + 2]! - az];
    const [vx, vy, vz] = [p[c * 3]! - ax, p[c * 3 + 1]! - ay, p[c * 3 + 2]! - az];
    const dot = (uy * vz - uz * vy) * facing.x + (uz * vx - ux * vz) * facing.y + (ux * vy - uy * vx) * facing.z;
    if (dot >= 0) this.indices.push(a, b, c);
    else this.indices.push(a, c, b);
  }

  get isEmpty() {
    return this.indices.length === 0;
  }

  /** Konumu ve normali verilen düzgün ağ; kavisli mobilya gövdeleri için. */
  grid(columns: number, rows: number, sample: (column: number, row: number, position: Vector3, normal: Vector3) => readonly [number, number], style: Style = {}): this {
    const start = this.positions.length / 3;
    const [p, n] = [new Vector3(), new Vector3()];
    for (let row = 0; row <= rows; row += 1) {
      for (let column = 0; column <= columns; column += 1) {
        const [u, v] = sample(column, row, p, n);
        this.vertex(p, n, u, v, style);
      }
    }
    for (let row = 0; row < rows; row += 1) {
      for (let column = 0; column < columns; column += 1) {
        const a = start + row * (columns + 1) + column;
        const c = a + columns + 2;
        n.set(this.normals[a * 3]! + this.normals[c * 3]!, this.normals[a * 3 + 1]! + this.normals[c * 3 + 1]!, this.normals[a * 3 + 2]! + this.normals[c * 3 + 2]!);
        this.triangle(a, a + 1, c, n);
        this.triangle(a, c, a + columns + 1, n);
      }
    }
    return this;
  }

  /** İki halka arasındaki yüzey. u: yay uzunluğu (m), v: halkalar arası uzaklık (m). */
  band(lower: RingFn, upper: RingFn, options: BandOptions): this {
    const { segments, facing, from = 0, to = TAU, faceted = false, planar = false } = options;
    const [a, b, c, d] = [new Vector3(), new Vector3(), new Vector3(), new Vector3()];
    const desired = (theta: number) =>
      facing === "up" ? new Vector3(0, 1, 0) : facing === "down" ? new Vector3(0, -1, 0) : new Vector3(Math.cos(theta), 0, Math.sin(theta)).multiplyScalar(facing === "out" ? 1 : -1);
    const normalAt = (theta: number, step: number) => {
      const along = lower(theta + step, c).clone().sub(lower(theta - step, d));
      const across = upper(theta, c).clone().sub(lower(theta, d));
      const normal = along.cross(across).normalize();
      return normal.dot(desired(theta)) < 0 ? normal.negate() : normal;
    };
    const step = (to - from) / segments;
    let u = 0;
    let previous: [number, number] | null = null;
    for (let i = 0; i <= segments; i += 1) {
      const theta = from + step * i;
      lower(theta, a);
      upper(theta, b);
      if (i > 0) u += lower(theta - step, c).distanceTo(a);
      // Dönen cephede yükseklik ölçü alınır; raf sıraları kaymaz.
      const v = facing === "out" || facing === "in" ? Math.abs(b.y - a.y) : a.distanceTo(b);
      if (faceted) {
        if (i === segments) break;
        const middle = theta + step / 2;
        const normal = normalAt(middle, step / 2);
        const width = lower(theta + step, c).distanceTo(a);
        const quad = [this.vertex(a, normal, 0, 0, options), this.vertex(lower(theta + step, c), normal, width, 0, options), this.vertex(b, normal, 0, v, options), this.vertex(upper(theta + step, d), normal, width, v, options)] as const;
        this.triangle(quad[0], quad[1], quad[3], desired(middle));
        this.triangle(quad[0], quad[3], quad[2], desired(middle));
        continue;
      }
      const normal = normalAt(theta, step * 0.5);
      const current: [number, number] = planar
        ? [this.vertex(a, normal, a.x, a.z, options), this.vertex(b, normal, b.x, b.z, options)]
        : [this.vertex(a, normal, u, 0, options), this.vertex(b, normal, u, v, options)];
      if (previous) {
        const outward = desired(theta - step / 2);
        this.triangle(previous[0], current[0], current[1], outward);
        this.triangle(previous[0], current[1], previous[1], outward);
      }
      previous = current;
    }
    return this;
  }

  /** Köşeleri verilen düz dörtgen (saat yönünün tersine a-b-c-d). */
  quad(a: Vector3, b: Vector3, c: Vector3, d: Vector3, facing: Vector3, style: Style = {}): this {
    const normal = b.clone().sub(a).cross(d.clone().sub(a)).normalize();
    if (normal.dot(facing) < 0) normal.negate();
    const [w, h] = [a.distanceTo(b), a.distanceTo(d)];
    const [ia, ib, ic, id] = [this.vertex(a, normal, 0, 0, style), this.vertex(b, normal, w, 0, style), this.vertex(c, normal, w, h, style), this.vertex(d, normal, 0, h, style)];
    this.triangle(ia, ib, ic, normal);
    this.triangle(ia, ic, id, normal);
    return this;
  }

  /** Hazır bir three.js geometrisini dönüştürüp ekler. */
add(source: BufferGeometry, matrix: Matrix4, style: Style = {}): this {
    const position = source.getAttribute("position").array;
    const normal = source.getAttribute("normal").array;
    const uv = source.getAttribute("uv")?.array;
    const m = matrix.elements;
    const offset = this.positions.length / 3;
    const color = style.color ?? WHITE;
    const [floor, kind] = [style.floor ?? 0, style.kind ?? 0];
    const count = position.length / 3;
    for (let i = 0; i < count; i += 1) {
      const [x, y, z] = [position[i * 3]!, position[i * 3 + 1]!, position[i * 3 + 2]!];
      const [nx, ny, nz] = [normal[i * 3]!, normal[i * 3 + 1]!, normal[i * 3 + 2]!];
      this.positions.push(m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]);
      // Yerleştirme matrisleri yalnızca döndürür ve taşır; normal ayrıca ters çevrilmez.
      this.normals.push(m[0] * nx + m[4] * ny + m[8] * nz, m[1] * nx + m[5] * ny + m[9] * nz, m[2] * nx + m[6] * ny + m[10] * nz);
      const [u, v] = [uv?.[i * 2] ?? 0, uv?.[i * 2 + 1] ?? 0];
      if (style.turn) this.uvs.push(v, u);
      else this.uvs.push(u, v);
      this.colors.push(color.r, color.g, color.b);
      this.meta.push(floor, kind);
    }
    const index = source.getIndex()?.array;
    if (index) for (const at of index) this.indices.push(offset + at);
    else for (let i = 0; i < count; i += 1) this.indices.push(offset + i);
    return this;
  }

  /** Şimdiye dek eklenen dizin sayısı; geometrinin bir bölümünü ayrıca çizmek için işaret koyar. */
  get mark() {
    return this.indices.length;
  }

  build(): BufferGeometry {
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new Float32BufferAttribute(this.positions, 3));
    geometry.setAttribute("normal", new Float32BufferAttribute(this.normals, 3));
    geometry.setAttribute("uv", new Float32BufferAttribute(this.uvs, 2));
    geometry.setAttribute("color", new Float32BufferAttribute(this.colors, 3));
    geometry.setAttribute("aMeta", new Float32BufferAttribute(this.meta, 2));
    geometry.setIndex(this.indices);
    geometry.computeBoundingSphere();
    return geometry;
  }
}
