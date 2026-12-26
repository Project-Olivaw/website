import { chain, flat, identity, lens, lookAt, mul, unit, type Mat4, type Vec3 } from './mat4';
import { STRIDE, type Model, type Part } from './model';
import { FLOOR_FRAGMENT, FLOOR_VERTEX, GLASS_FRAGMENT, GLASS_VERTEX, SHADOW_FRAGMENT, SHADOW_VERTEX, SOLID_FRAGMENT, SOLID_VERTEX } from './shaders';

export interface Look {
  /** paper of the drawing, its ink, and the glowing line where something is being printed */
  sheet: Vec3;
  ink: Vec3;
  glow: Vec3;
  night: boolean;
}

export interface View {
  /** degrees: round the robot (0 looks at its face, 90 at its left), and up */
  az: number;
  el: number;
  /** narrow is calm, wide is dramatic */
  fov: number;
  /** what to look at, and how many millimetres around it must be in the picture */
  at: Vec3;
  radius: number;
  /** moves the robot on the canvas, in half canvases */
  shift: readonly [number, number];
}

export interface Ruler {
  /** how far the floor has passed, where the ruler lies, the length of a step, how visible */
  x: number;
  y: number;
  step: number;
  strength: number;
}

/** A small display somewhere on the robot, 128 by 64 dots. */
export interface Glass {
  body: string;
  /** its upper left corner as the visitor sees it, then along the top edge, then down */
  corner: Vec3;
  across: Vec3;
  down: Vec3;
}

interface Program {
  readonly done: () => boolean;
  use(): (name: string) => WebGLUniformLocation | null;
}

const DOTS = [128, 64] as const;

const MAX_BODIES = 32;
const SHADOW_SIZE = 1024;
const RAD = Math.PI / 180;
const FAR_UP = 1e4;

/** One robot on one canvas. The page's own ground is the table: the canvas is transparent. */
export class Stage {
  readonly parts: readonly Part[];
  view: View;
  look: Look;
  ruler: Ruler = { x: 0, y: 1, step: 1, strength: 0 };
  /** Height up to which everything is shown as made. FAR_UP: everything; a negative number: only what is real. */
  plane = -FAR_UP;
  /** 0: together, 1: all the way apart. */
  apart = 0;
  /** How dark the shadow on the table is, 0 to 1. */
  shadows = 1;
  /** Height of the table. */
  ground: number;
  sun: Vec3 = unit([0.52, 0.5, 0.95]);

  private readonly gl: WebGL2RenderingContext;
  private readonly solid: Program;
  private readonly shadow: Program;
  private readonly floor: Program;
  private glass?: Program;
  private readonly glasses: { place: Glass; picture: WebGLTexture; dots: Uint8Array }[] = [];
  private readonly corners: WebGLVertexArrayObject;
  private readonly none: WebGLVertexArrayObject;
  private readonly shade: { frame: WebGLFramebuffer; picture: WebGLTexture };
  private readonly table: { picture: WebGLTexture; data: Float32Array };
  private readonly bodies = new Float32Array(MAX_BODIES * 16);
  private stale = true;

  constructor(
    readonly canvas: HTMLCanvasElement,
    private readonly model: Model,
    look: Look,
  ) {
    const gl = canvas.getContext('webgl2', { antialias: true, alpha: true, premultipliedAlpha: true, powerPreference: 'low-power' });
    if (!gl) throw new Error('no WebGL 2');
    this.gl = gl;
    this.look = look;
    const { header } = model;
    this.parts = header.parts;
    if (header.bodies.length > MAX_BODIES) throw new Error('too many bodies');
    this.ground = header.low[2];
    const middle = header.low.map((v, i) => (v + header.high[i]!) / 2) as unknown as Vec3;
    this.view = { az: 38, el: 16, fov: 20, at: middle, radius: Math.hypot(...header.low.map((v, i) => header.high[i]! - v)) / 2, shift: [0, 0] };

    this.solid = this.program(SOLID_VERTEX, SOLID_FRAGMENT);
    this.shadow = this.program(SHADOW_VERTEX, SHADOW_FRAGMENT);
    this.floor = this.program(FLOOR_VERTEX, FLOOR_FRAGMENT);
    this.none = gl.createVertexArray();
    this.corners = this.upload(model.corners);
    this.shade = this.shadowMap();
    this.table = this.partTable();
    for (let i = 0; i < MAX_BODIES; i++) this.bodies.set(identity(), i * 16);
    gl.enable(gl.DEPTH_TEST);
  }

  /** Resolves when the graphics card has understood the programs. Drawing sooner would hold the page up. */
  async ready(): Promise<void> {
    while (![this.solid, this.shadow, this.floor, this.glass].every((p) => p?.done() ?? true)) await new Promise((go) => setTimeout(go, 16));
  }

  /** Adds displays; `dots` later says what they show. */
  displays(...places: Glass[]): void {
    const { gl } = this;
    this.glass ??= this.program(GLASS_VERTEX, GLASS_FRAGMENT);
    for (const place of places) {
      const picture = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, picture);
      gl.texStorage2D(gl.TEXTURE_2D, 4, gl.R8, ...DOTS);
      this.clamp(gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      this.glasses.push({ place, picture, dots: new Uint8Array(DOTS[0] * DOTS[1]) });
    }
  }

  /** What a display shows, in the layout of an SSD1306: eight pages of 128 bytes, the lowest bit on top. */
  dots(which: number, pages: Uint8Array): void {
    const { gl } = this;
    const { picture, dots } = this.glasses[which]!;
    for (let i = 0; i < dots.length; i++) dots[i] = (pages[(i >> 10) * 128 + (i & 127)]! >> ((i >> 7) & 7)) & 1 ? 255 : 0;
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, picture);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, ...DOTS, gl.RED, gl.UNSIGNED_BYTE, dots);
    gl.generateMipmap(gl.TEXTURE_2D);
  }

  /** Puts a body somewhere else than the CAD has it. */
  pose(name: string, m: Mat4): void {
    const i = this.model.header.bodies.indexOf(name);
    if (i >= 0) this.bodies.set(m, i * 16);
  }

  /** Moves everything at once: a robot that rises, leans or walks. */
  poseAll(m: Mat4): void {
    for (let i = 0; i < this.model.header.bodies.length; i++) this.bodies.set(m, i * 16);
  }

  /** The name of the body a part moves with. */
  bodyOf(part: Part): string {
    return this.model.header.bodies[part.b]!;
  }

  /** Where that body is now. */
  poseOf(part: Part): Float32Array {
    return this.bodies.subarray(part.b * 16, part.b * 16 + 16);
  }

  /** Says which parts exist outside the computer. They are always shown as made. */
  exists(test: (part: Part) => boolean): void {
    this.parts.forEach((part, i) => (this.table.data[i * 4 + 3] = test(part) ? 1 : 0));
    this.stale = true;
  }

  /** How far each part is from home when the robot is apart, 0 to 1 for each; by default all move together. */
  spread: (part: Part, index: number) => number = () => this.apart;

  draw(): void {
    const { gl, canvas, view, look } = this;
    const [w, h] = [canvas.width, canvas.height];
    if (!w || !h) return;
    this.fillTable();

    // The camera stands so far away that `radius` fits, whatever the shape of the canvas.
    const half = Math.tan((view.fov / 2) * RAD) * Math.min(1, w / h);
    const far = view.radius / half;
    const [ce, se, ca, sa] = [Math.cos(view.el * RAD), Math.sin(view.el * RAD), Math.cos(view.az * RAD), Math.sin(view.az * RAD)];
    const eye: Vec3 = [view.at[0] + far * ce * ca, view.at[1] + far * ce * sa, view.at[2] + far * se];
    const camera = mul(lens(view.fov, w / h, far * 0.2, far * 3, view.shift), lookAt(eye, view.at));
    const reach = view.radius * 1.5;
    const light = chain(flat(reach, 1, reach * 6), lookAt([view.at[0] + this.sun[0] * reach * 3, view.at[1] + this.sun[1] * reach * 3, view.at[2] + this.sun[2] * reach * 3], view.at));

    gl.bindFramebuffer(gl.FRAMEBUFFER, this.shade.frame);
    gl.viewport(0, 0, SHADOW_SIZE, SHADOW_SIZE);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    this.solids(this.shadow.use(), light);

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, w, h);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    let at = this.solid.use();
    gl.uniformMatrix4fv(at('camera'), false, camera);
    gl.uniform3f(at('eye'), ...eye);
    gl.uniform3f(at('sheet'), ...look.sheet);
    gl.uniform3f(at('ink'), ...look.ink);
    gl.uniform3f(at('glow'), ...look.glow);
    gl.uniform3f(at('sun'), ...this.sun);
    gl.uniform1f(at('plane'), this.plane);
    gl.uniform1f(at('night'), look.night ? 1 : 0);
    gl.uniform1f(at('thick'), Math.max(0.55, (w / (canvas.clientWidth || w)) * 0.55));
    this.solids(at, light);
    if (this.glass) this.lights(this.glass, camera);

    at = this.floor.use();
    gl.bindVertexArray(this.none);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.uniformMatrix4fv(at('camera'), false, camera);
    gl.uniformMatrix4fv(at('light'), false, light);
    gl.uniform4f(at('floor_'), view.at[0], view.at[1], view.radius * 2.4, this.ground);
    gl.uniform4f(at('ruler'), this.ruler.x, this.ruler.y, this.ruler.step, this.ruler.strength);
    gl.uniform3f(at('ink'), ...look.ink);
    gl.uniform3f(at('glow'), ...look.glow);
    gl.uniform1f(at('night'), look.night ? 1 : 0);
    gl.uniform1f(at('shadows'), this.shadows);
    gl.uniform1i(at('shade'), 1);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.disable(gl.BLEND);
  }

  dispose(): void {
    this.gl.getExtension('WEBGL_lose_context')?.loseContext();
  }

  private solids(at: (name: string) => WebGLUniformLocation | null, light: Mat4): void {
    const { gl, model: { header } } = this;
    gl.uniform3f(at('low'), ...header.low);
    gl.uniform1f(at('unit'), header.step);
    gl.uniformMatrix4fv(at('bodies'), false, this.bodies);
    gl.uniformMatrix4fv(at('light'), false, light);
    gl.uniform1i(at('parts'), 0);
    gl.uniform1i(at('shade'), 1);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.table.picture);
    gl.activeTexture(gl.TEXTURE1);
    // The shadow cannot be read while it is written.
    gl.bindTexture(gl.TEXTURE_2D, at('camera') ? this.shade.picture : null);
    gl.bindVertexArray(this.corners);
    gl.drawArrays(gl.TRIANGLES, 0, header.triangles * 3);
  }

  private lights(glass: Program, camera: Mat4): void {
    const { gl } = this;
    const at = glass.use();
    gl.bindVertexArray(this.none);
    gl.activeTexture(gl.TEXTURE2);
    gl.uniform1i(at('dots'), 2);
    gl.uniformMatrix4fv(at('camera'), false, camera);
    for (const { place, picture } of this.glasses) {
      const i = this.model.header.bodies.indexOf(place.body);
      gl.uniformMatrix4fv(at('body'), false, this.bodies.subarray(i * 16, i * 16 + 16));
      gl.uniform3f(at('corner'), ...place.corner);
      gl.uniform3f(at('across'), ...place.across);
      gl.uniform3f(at('down'), ...place.down);
      gl.bindTexture(gl.TEXTURE_2D, picture);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
  }

  private fillTable(): void {
    const { gl, table: { data, picture }, parts } = this;
    parts.forEach((part, i) => {
      const amount = this.spread(part, i);
      for (let axis = 0; axis < 3; axis++) {
        const [at, value] = [(parts.length + i) * 4 + axis, part.e[axis]! * amount];
        if (data[at] !== value) {
          data[at] = value;
          this.stale = true;
        }
      }
    });
    if (!this.stale) return;
    this.stale = false;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, picture);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, parts.length, 2, gl.RGBA, gl.FLOAT, data);
  }

  private partTable(): { picture: WebGLTexture; data: Float32Array } {
    const { gl, parts } = this;
    const data = new Float32Array(parts.length * 8);
    parts.forEach((part, i) => {
      const hex = parseInt(this.model.header.colours[part.c]!.slice(1), 16);
      [hex >> 16, (hex >> 8) & 255, hex & 255].forEach((v, k) => (data[i * 4 + k] = (v / 255) ** 2.2));
      data[(parts.length + i) * 4 + 3] = part.b;
    });
    const picture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, picture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, parts.length, 2, 0, gl.RGBA, gl.FLOAT, data);
    this.clamp(gl.NEAREST);
    return { picture, data };
  }

  private shadowMap(): { frame: WebGLFramebuffer; picture: WebGLTexture } {
    const { gl } = this;
    const [frame, picture] = [gl.createFramebuffer(), gl.createTexture()];
    gl.bindTexture(gl.TEXTURE_2D, picture);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, SHADOW_SIZE, SHADOW_SIZE);
    this.clamp(gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, picture, 0);
    gl.drawBuffers([gl.NONE]);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return { frame, picture };
  }

  private clamp(filter: number): void {
    const { gl } = this;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  }

  private upload(corners: ArrayBuffer): WebGLVertexArrayObject {
    const { gl } = this;
    const list = gl.createVertexArray();
    gl.bindVertexArray(list);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, corners, gl.STATIC_DRAW);
    for (const i of [0, 1, 2, 3]) gl.enableVertexAttribArray(i);
    gl.vertexAttribPointer(0, 3, gl.UNSIGNED_SHORT, false, STRIDE, 0);
    gl.vertexAttribIPointer(1, 1, gl.UNSIGNED_SHORT, STRIDE, 6);
    gl.vertexAttribPointer(2, 3, gl.BYTE, true, STRIDE, 8);
    gl.vertexAttribPointer(3, 3, gl.UNSIGNED_BYTE, true, STRIDE, 12);
    return list;
  }

  private program(vertex: string, fragment: string): Program {
    const { gl } = this;
    const program = gl.createProgram();
    for (const [type, text] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
      const shader = gl.createShader(type)!;
      gl.shaderSource(shader, text);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    const places = new Map<string, WebGLUniformLocation | null>();
    const at = (name: string): WebGLUniformLocation | null => {
      if (!places.has(name)) places.set(name, gl.getUniformLocation(program, name));
      return places.get(name)!;
    };
    const later = gl.getExtension('KHR_parallel_shader_compile');
    return {
      done: () => !later || (gl.getProgramParameter(program, later.COMPLETION_STATUS_KHR) as boolean),
      use: () => {
        if (!places.size && !gl.getProgramParameter(program, gl.LINK_STATUS)) {
          throw new Error([gl.getProgramInfoLog(program), ...gl.getAttachedShaders(program)!.map((s) => gl.getShaderInfoLog(s))].join('\n'));
        }
        gl.useProgram(program);
        return at;
      },
    };
  }
}
