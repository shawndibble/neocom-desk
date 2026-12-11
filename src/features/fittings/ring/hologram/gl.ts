const MEAN_SIZE = 128;
export const LIGHT_SAMPLES = 4;
export interface Program {
  program: WebGLProgram;
  uniform: (name: string) => WebGLUniformLocation | null;
}
export function createProgram(
  gl: WebGL2RenderingContext,
  [vertex, fragment]: readonly [string, string]
): Program {
  const program = gl.createProgram();
  const attach = (type: GLenum, source: string) => {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      throw new Error(`Cannot compile a WebGL shader: ${gl.getShaderInfoLog(shader)}`);
    }
    gl.attachShader(program, shader);
  };
  attach(gl.VERTEX_SHADER, vertex);
  attach(gl.FRAGMENT_SHADER, fragment);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    throw new Error(`Cannot link a WebGL program: ${gl.getProgramInfoLog(program)}`);
  }
  return { program, uniform: (name) => gl.getUniformLocation(program, name) };
}
export function createTexture(gl: WebGL2RenderingContext, images: ImageBitmap[]): WebGLTexture {
  const cube = images.length === 6;
  const target = cube ? gl.TEXTURE_CUBE_MAP : gl.TEXTURE_2D;
  const texture = gl.createTexture();
  gl.bindTexture(target, texture);
  images.forEach((image, i) => {
    const face = cube ? gl.TEXTURE_CUBE_MAP_POSITIVE_X + i : target;
    gl.texImage2D(face, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
  });
  gl.generateMipmap(target);
  gl.texParameteri(target, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  const anisotropic = gl.getExtension('EXT_texture_filter_anisotropic');
  if (anisotropic) gl.texParameteri(target, anisotropic.TEXTURE_MAX_ANISOTROPY_EXT, 8);
  return texture;
}
export function createTextureMemo(gl: WebGL2RenderingContext) {
  let made = new Map<ImageBitmap, WebGLTexture>();
  return {
    clear() {
      for (const texture of made.values()) gl.deleteTexture(texture);
      made = new Map();
    },
    of(image: ImageBitmap): WebGLTexture {
      const texture = made.get(image) ?? createTexture(gl, [image]);
      made.set(image, texture);
      return texture;
    },
  };
}
export function addingLight(gl: WebGL2RenderingContext, on: boolean) {
  if (on) {
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    gl.blendEquationSeparate(gl.FUNC_ADD, gl.MAX);
    gl.depthMask(false);
    return;
  }
  gl.bindVertexArray(null);
  gl.activeTexture(gl.TEXTURE0);
  gl.depthMask(true);
  gl.blendEquation(gl.FUNC_ADD);
  gl.disable(gl.BLEND);
}
export function createPlainTexture(gl: WebGL2RenderingContext, rgba: number[]): WebGLTexture {
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texImage2D(
    gl.TEXTURE_2D,
    0,
    gl.RGBA,
    1,
    1,
    0,
    gl.RGBA,
    gl.UNSIGNED_BYTE,
    new Uint8Array(rgba)
  );
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  return texture;
}
export function createFlatTexture(gl: WebGL2RenderingContext, image: ImageBitmap): WebGLTexture {
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return texture;
}
export function createLightBuffer(gl: WebGL2RenderingContext) {
  if (!gl.getExtension('EXT_color_buffer_float'))
    throw new Error('This browser cannot draw light brighter than white');
  const samples = Math.min(LIGHT_SAMPLES, gl.getParameter(gl.MAX_SAMPLES) as number);
  const framebuffer = gl.createFramebuffer();
  const resolveFramebuffer = gl.createFramebuffer();
  const texture = gl.createTexture();
  const color = gl.createRenderbuffer();
  const depth = gl.createRenderbuffer();
  let size = '';
  const meanFramebuffer = gl.createFramebuffer();
  const mean = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, mean);
  gl.texStorage2D(gl.TEXTURE_2D, Math.log2(MEAN_SIZE) + 1, gl.RGBA16F, MEAN_SIZE, MEAN_SIZE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST_MIPMAP_NEAREST);
  gl.bindFramebuffer(gl.FRAMEBUFFER, meanFramebuffer);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, mean, 0);
  const resolve = () => {
    const { drawingBufferWidth: width, drawingBufferHeight: height } = gl;
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, framebuffer);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, resolveFramebuffer);
    gl.blitFramebuffer(0, 0, width, height, 0, 0, width, height, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
  };
  return {
    texture,
    mean,
    resolve,
    bind() {
      const { drawingBufferWidth: width, drawingBufferHeight: height } = gl;
      gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
      if (size !== `${width}x${height}`) {
        size = `${width}x${height}`;
        gl.bindTexture(gl.TEXTURE_2D, texture);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, width, height, 0, gl.RGBA, gl.HALF_FLOAT, null);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
        gl.bindFramebuffer(gl.FRAMEBUFFER, resolveFramebuffer);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
        gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
        gl.bindRenderbuffer(gl.RENDERBUFFER, color);
        gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, gl.RGBA16F, width, height);
        gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, color);
        gl.bindRenderbuffer(gl.RENDERBUFFER, depth);
        gl.renderbufferStorageMultisample(
          gl.RENDERBUFFER,
          samples,
          gl.DEPTH_COMPONENT24,
          width,
          height
        );
        gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depth);
      }
      gl.viewport(0, 0, width, height);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    },
    measure() {
      const { drawingBufferWidth: width, drawingBufferHeight: height } = gl;
      resolve();
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, resolveFramebuffer);
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, meanFramebuffer);
      gl.blitFramebuffer(
        0,
        0,
        width,
        height,
        0,
        0,
        MEAN_SIZE,
        MEAN_SIZE,
        gl.COLOR_BUFFER_BIT,
        gl.LINEAR
      );
      gl.bindTexture(gl.TEXTURE_2D, mean);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    },
  };
}
