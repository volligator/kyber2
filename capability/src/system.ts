/** Facts about the browser and computer. Every check returns a value instead of throwing. */

export interface SystemInfo {
  os: string;
  browser: string;
  threads: string;
  memory: string;
  screen: string;
  refreshHz: number;
  language: string;
}

export interface GpuInfo {
  /** Graphics chip as WebGL reports it. The most detailed name a browser gives. */
  webglName: string;
  webgl2: boolean;
  maxTexture: number;
  compressedTextures: string;
  webgpuName: string;
  /** "yes", or the reason it doesn't work. */
  webgpu: string;
  compatibilityMode: string;
  compute: string;
}

export interface FeatureInfo {
  secure: boolean;
  mouseCapture: string;
  fullscreen: string;
  sound: string;
  saving: string;
}

interface UserAgentData {
  getHighEntropyValues(hints: string[]): Promise<{
    platform?: string;
    platformVersion?: string;
    architecture?: string;
    fullVersionList?: { brand: string; version: string }[];
  }>;
}

const errorName = (error: unknown) => (error instanceof Error ? error.name : String(error));

const timeout = <T>(promise: Promise<T>, ms: number): Promise<T> =>
  Promise.race([
    promise,
    new Promise<never>((_, reject) => setTimeout(() => reject(new Error('timed out')), ms)),
  ]);

export async function readSystem(refreshHz: number): Promise<SystemInfo> {
  const nav = navigator as Navigator & { deviceMemory?: number; userAgentData?: UserAgentData };
  const { os, browser } = await readBrowser(nav.userAgentData);
  const width = Math.round(screen.width * devicePixelRatio);
  const height = Math.round(screen.height * devicePixelRatio);
  return {
    os,
    browser,
    threads: String(nav.hardwareConcurrency ?? 'unknown'),
    // Browsers round this and hide large amounts.
    memory: nav.deviceMemory ? `${nav.deviceMemory} GB or more` : 'hidden by browser',
    screen: `${width}×${height}, zoom ${Math.round(devicePixelRatio * 100)}%`,
    refreshHz,
    language: nav.language,
  };
}

async function readBrowser(data?: UserAgentData): Promise<{ os: string; browser: string }> {
  const agent = navigator.userAgent;
  const match = /(Edg|OPR|Firefox|Chrome|Version)\/([\d.]+)/g;
  const found = new Map([...agent.matchAll(match)].map((m) => [m[1], m[2]]));
  const names = { Edg: 'Edge', OPR: 'Opera', Firefox: 'Firefox', Chrome: 'Chrome', Version: 'Safari' };
  const key = (Object.keys(names) as (keyof typeof names)[]).find((name) => found.has(name));
  let browser = key ? `${names[key]} ${found.get(key)}` : agent.slice(0, 60);
  let os = /Windows|Mac OS X|CrOS|Android|Linux/.exec(agent)?.[0] ?? 'unknown';

  try {
    const values = await data?.getHighEntropyValues(['platformVersion', 'architecture', 'fullVersionList']);
    if (values) {
      const real = values.fullVersionList?.filter((b) => !/not.?a.?brand|chromium/i.test(b.brand))[0];
      if (real) browser = `${real.brand} ${real.version}`;
      const version = values.platformVersion ?? '';
      const major = Number.parseInt(version, 10);
      // Chrome reports Windows 11 as 13 or higher, and Windows 10 as 1 to 10.
      if (values.platform === 'Windows') os = `Windows ${major >= 13 ? '11' : major > 0 ? '10' : '8 or older'}`;
      else os = `${values.platform ?? os} ${version}`;
      if (values.architecture) os += ` (${values.architecture})`;
    }
  } catch {
    // Keep what the user agent string says.
  }
  return { os, browser };
}

/** Median time between frames of an idle page. */
export async function measureRefreshRate(): Promise<number> {
  const times: number[] = [];
  await new Promise<void>((resolve) => {
    const tick = (time: number) => {
      times.push(time);
      if (times.length < 70) requestAnimationFrame(tick);
      else resolve();
    };
    requestAnimationFrame(tick);
  });
  const gaps = times.slice(10).map((time, i) => time - times[i + 9]).sort((a, b) => a - b);
  return Math.round(1000 / gaps[Math.floor(gaps.length / 2)]);
}

export async function readGpu(): Promise<GpuInfo> {
  return { ...readWebGL(), ...(await readWebGPU()) };
}

function readWebGL(): Pick<GpuInfo, 'webglName' | 'webgl2' | 'maxTexture' | 'compressedTextures'> {
  const gl = document.createElement('canvas').getContext('webgl2');
  if (!gl) return { webglName: 'none', webgl2: false, maxTexture: 0, compressedTextures: 'none' };
  const debug = gl.getExtension('WEBGL_debug_renderer_info');
  const name = String(gl.getParameter(debug ? debug.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
  const formats = { s3tc: 'BC1-3', bptc: 'BC7', etc: 'ETC2', astc: 'ASTC' };
  const extensions = gl.getSupportedExtensions() ?? [];
  const compressed = Object.entries(formats)
    .filter(([id]) => extensions.some((e) => e === `WEBGL_compressed_texture_${id}` || e === `EXT_texture_compression_${id}`))
    .map(([, label]) => label);
  const info = {
    webglName: name,
    webgl2: true,
    maxTexture: gl.getParameter(gl.MAX_TEXTURE_SIZE) as number,
    compressedTextures: compressed.join(' ') || 'none',
  };
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return info;
}

async function readWebGPU(): Promise<Pick<GpuInfo, 'webgpuName' | 'webgpu' | 'compatibilityMode' | 'compute'>> {
  const none = { webgpuName: 'none', compatibilityMode: 'no', compute: 'no' };
  if (!isSecureContext) return { ...none, webgpu: 'no (needs https)' };
  if (!navigator.gpu) return { ...none, webgpu: 'no (browser)' };

  const request = async (options?: GPURequestAdapterOptions) => {
    try {
      return await timeout(navigator.gpu.requestAdapter(options), 8000);
    } catch {
      return null;
    }
  };
  // TypeScript's browser types don't list this option yet.
  const compat = await request({ featureLevel: 'compatibility' } as GPURequestAdapterOptions);
  const compatibilityMode = compat ? 'yes' : 'no';
  const adapter = await request();
  if (!adapter) return { ...none, compatibilityMode, webgpu: 'no (no adapter)' };

  const { vendor, architecture, device: chip, description, isFallbackAdapter } = adapter.info;
  const webgpuName = [vendor, architecture, chip, description].filter(Boolean).join(' ') || 'unnamed';
  try {
    const device = await timeout(adapter.requestDevice(), 8000);
    const compute = await testCompute(device).catch((error) => `no (${errorName(error)})`);
    device.destroy();
    return { webgpuName, compatibilityMode, compute, webgpu: isFallbackAdapter ? 'slow (software only)' : 'yes' };
  } catch (error) {
    return { ...none, webgpuName, compatibilityMode, webgpu: `no (${errorName(error)})` };
  }
}

/** Doubles 64 numbers on the graphics chip and checks the answer. */
async function testCompute(device: GPUDevice): Promise<string> {
  const size = 256;
  const storage = device.createBuffer({ size, usage: 0x80 | 0x04 | 0x08 }); // STORAGE | COPY_SRC | COPY_DST
  const readback = device.createBuffer({ size, usage: 0x01 | 0x08 }); // MAP_READ | COPY_DST
  device.queue.writeBuffer(storage, 0, Uint32Array.from({ length: 64 }, (_, i) => i));
  const module = device.createShaderModule({
    code: `@group(0) @binding(0) var<storage, read_write> data: array<u32>;
      @compute @workgroup_size(64) fn main(@builtin(global_invocation_id) id: vec3u) { data[id.x] *= 2u; }`,
  });
  const pipeline = await device.createComputePipelineAsync({ layout: 'auto', compute: { module } });
  const group = device.createBindGroup({
    layout: pipeline.getBindGroupLayout(0),
    entries: [{ binding: 0, resource: { buffer: storage } }],
  });
  const encoder = device.createCommandEncoder();
  const pass = encoder.beginComputePass();
  pass.setPipeline(pipeline);
  pass.setBindGroup(0, group);
  pass.dispatchWorkgroups(1);
  pass.end();
  encoder.copyBufferToBuffer(storage, 0, readback, 0, size);
  device.queue.submit([encoder.finish()]);
  await timeout(readback.mapAsync(0x01), 5000);
  return new Uint32Array(readback.getMappedRange()).every((value, i) => value === i * 2) ? 'yes' : 'wrong result';
}

/** Must be called directly from a click: browsers only allow these after one. */
export async function readFeatures(): Promise<FeatureInfo> {
  const mouseCapture = await testMouseCapture();
  let fullscreen = 'yes';
  try {
    await timeout(document.documentElement.requestFullscreen({ navigationUI: 'hide' }), 3000);
  } catch (error) {
    fullscreen = `no (${errorName(error)})`;
  }
  return { secure: isSecureContext, mouseCapture, fullscreen, sound: await testSound(), saving: testSaving() };
}

async function testMouseCapture(): Promise<string> {
  const element = document.body;
  try {
    const changed = new Promise<void>((resolve, reject) => {
      document.addEventListener('pointerlockchange', () => resolve(), { once: true });
      document.addEventListener('pointerlockerror', () => reject(new Error('blocked')), { once: true });
    });
    changed.catch(() => {});
    await timeout(Promise.all([element.requestPointerLock(), changed]), 2000);
    const locked = document.pointerLockElement === element;
    document.exitPointerLock();
    return locked ? 'yes' : 'no';
  } catch (error) {
    return `no (${errorName(error)})`;
  }
}

async function testSound(): Promise<string> {
  try {
    const context = new AudioContext();
    await timeout(context.resume(), 1500);
    const { state } = context;
    void context.close();
    return state === 'running' ? 'yes' : `no (${state})`;
  } catch (error) {
    return `no (${errorName(error)})`;
  }
}

function testSaving(): string {
  try {
    localStorage.setItem('kyber2-test', '1');
    localStorage.removeItem('kyber2-test');
    return 'yes';
  } catch (error) {
    return `no (${errorName(error)})`;
  }
}
