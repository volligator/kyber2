import {
  DataTexture,
  HalfFloatType,
  NearestFilter,
  NodeMaterial,
  QuadMesh,
  RedFormat,
  RenderPipeline,
  RenderTarget,
  Vector2,
  Vector4,
  type Camera,
  type Node,
  type Scene,
  type WebGPURenderer,
} from 'three/webgpu';
import {
  dot,
  float,
  Fn,
  hash,
  If,
  int,
  ivec2,
  Loop,
  max,
  mix,
  screenCoordinate,
  textureLoad,
  uniform,
  uniformArray,
  vec3,
  vec4,
} from 'three/tsl';
import type { Vec3 } from '../world/looks/look';
import { ACROSS, CHARACTERS, DOWN, drawGlyphs, measureShapes, PLACES } from './glyphs';

/** Lines of text on the screen. */
const ROWS = 90;
/** Above 1, characters follow edges in the picture more closely. */
const EDGE_CONTRAST = 2;
/** Brightness of the space behind a character, compared with the character. */
const BACKGROUND = 0.035;
/** How much brighter characters in dark places get. */
const DARK_BOOST = 0.35;
/** Above 0, places that look the same get different characters. */
const VARIETY = 0.15;
/** How much better a new character has to be than the one from the last frame. Calms moving grass. */
const STEADINESS = 0.35;
/** Part of the color that comes from the last frame, against sparkling. */
const COLOR_FADE = 0.45;
/** Every so many frames each place ignores the last frame, at its own moment. Clears what turning around leaves behind. */
const REFRESH = 32;

const characterOf = (text: Node<'vec4'>) => int(text.a.mul(255).add(0.5));
const luminance = (color: Vec3) => dot(color, vec3(0.2126, 0.7152, 0.0722));

/**
 * Draws the scene as colored text. The scene itself only gets a few pixels per character,
 * which makes up for the extra steps on slow graphics chips.
 */
export class Ascii {
  /** The scene, with one pixel for each place where characters are compared. */
  private readonly picture = new RenderTarget(1, 1, { type: HalfFloatType, samples: 4 });
  /** One pixel per character: its color, and its number in the alpha channel. */
  private text = new RenderTarget(1, 1, { depthBuffer: false });
  /** The text of the last frame. */
  private oldText = new RenderTarget(1, 1, { depthBuffer: false });
  private readonly textNode = textureLoad(this.text.texture);
  private readonly oldTextNode = textureLoad(this.oldText.texture);
  private readonly cell = uniform(new Vector2(1, 1));
  private readonly frame = uniform(0);
  private readonly atlas = textureLoad(new DataTexture(new Uint8Array(1), 1, 1, RedFormat));
  private readonly choose: QuadMesh;
  private readonly print: RenderPipeline;
  private readonly size = new Vector2();

  constructor(private readonly renderer: WebGPURenderer) {
    for (const { texture } of [this.picture, this.text, this.oldText]) {
      texture.minFilter = texture.magFilter = NearestFilter;
      texture.generateMipmaps = false;
    }
    const material = new NodeMaterial();
    material.fragmentNode = this.chooseCharacter();
    this.choose = new QuadMesh(material);
    this.print = new RenderPipeline(renderer, this.printCharacter());
  }

  render(scene: Scene, camera: Camera): void {
    const { renderer, picture } = this;
    this.fit();
    [this.text, this.oldText] = [this.oldText, this.text];
    this.textNode.value = this.text.texture;
    this.oldTextNode.value = this.oldText.texture;
    this.frame.value = (this.frame.value + 1) % REFRESH;

    renderer.setRenderTarget(picture);
    renderer.render(scene, camera);
    renderer.setRenderTarget(this.text);
    this.choose.render(renderer);
    renderer.setRenderTarget(null);
    this.print.render();
  }

  /** Picks the character whose shape is closest to this part of the picture. */
  private chooseCharacter() {
    // Measured on large characters, so every screen gets the same ones.
    const shapes = uniformArray<'vec4'>(
      measureShapes(drawGlyphs(64)).flatMap((shape) => [
        new Vector4().fromArray(shape),
        new Vector4().fromArray(shape, 4),
      ]),
      'vec4',
    );
    return Fn(() => {
      const cell = ivec2(screenCoordinate.xy).toVar();
      const corner = cell.mul(ivec2(ACROSS, DOWN));
      const colors = Array.from({ length: PLACES }, (_, i) =>
        textureLoad(this.picture.texture, corner.add(ivec2(i % ACROSS, Math.floor(i / ACROSS))))
          .rgb.clamp(0, 1)
          .toVar(),
      );
      // Roughly as bright as the eye sees it.
      const light = colors.map((color) => luminance(color).sqrt());
      const upper = vec4(light[0], light[1], light[2], light[3]).toVar();
      const lower = vec4(light[4], light[5], light[6], light[7]).toVar();
      const brightest = light.reduce((a, b) => max(a, b)).max(0.001).toVar();
      const sharpen = (part: typeof upper) => part.div(brightest).pow(EDGE_CONTRAST).mul(brightest).toVar();
      const top = sharpen(upper);
      const bottom = sharpen(lower);

      const refresh = hash(cell.x.add(cell.y.mul(1031))).mul(REFRESH).floor().equal(this.frame);
      const oldText = this.oldTextNode.load(cell).toVar();
      const old = refresh.select(int(-1), characterOf(oldText)).toVar();
      const best = float(1e3).toVar();
      const character = int(0).toVar();
      Loop(CHARACTERS.length, ({ i }) => {
        const above = top.sub(shapes.element(i.mul(2)));
        const below = bottom.sub(shapes.element(i.mul(2).add(1)));
        const chance = hash(cell.x.add(cell.y.mul(1031)).add(i.mul(7919))).mul(VARIETY);
        const change = i.equal(old).select(0, STEADINESS);
        const difference = dot(above, above).add(dot(below, below)).add(chance).add(change);
        If(difference.lessThan(best), () => {
          best.assign(difference);
          character.assign(i);
        });
      });

      // The bright parts are what the character shows, so they decide its color.
      const weights = light.map((value) => value.mul(value).add(0.001));
      const total = weights.reduce((a, b) => a.add(b));
      const color = colors.map((value, i) => value.mul(weights[i])).reduce((a, b) => a.add(b)).div(total);
      // Dark places have thin characters, so those are drawn brighter.
      const boosted = color.mul(brightest.max(0.05).pow(-DARK_BOOST)).min(1);
      return vec4(mix(boosted.sqrt(), oldText.rgb, COLOR_FADE), float(character).div(255));
    })();
  }

  private printCharacter() {
    return Fn(() => {
      const pixel = ivec2(screenCoordinate.xy).toVar();
      const cell = ivec2(this.cell).toVar();
      const place = pixel.div(cell).toVar();
      const inside = pixel.sub(place.mul(cell));
      const found = this.textNode.load(place).toVar();
      const character = characterOf(found);
      const ink = this.atlas.load(ivec2(character.mul(cell.x).add(inside.x), inside.y)).r;
      const color = found.rgb.mul(found.rgb);
      return vec4(mix(color.mul(BACKGROUND), color, ink), 1);
    })();
  }

  /** Draws new characters when the size of the screen has changed. */
  private fit(): void {
    const { size, renderer } = this;
    const { x, y } = size;
    renderer.getDrawingBufferSize(size);
    if (size.x === x && size.y === y) return;

    const glyphs = drawGlyphs(Math.max(8, Math.round(size.y / ROWS)));
    this.atlas.value.dispose();
    this.atlas.value = new DataTexture(glyphs.coverage, glyphs.width * CHARACTERS.length, glyphs.height, RedFormat);
    this.atlas.value.unpackAlignment = 1;
    this.atlas.value.needsUpdate = true;
    this.cell.value.set(glyphs.width, glyphs.height);

    const columns = Math.ceil(size.x / glyphs.width);
    const rows = Math.ceil(size.y / glyphs.height);
    this.text.setSize(columns, rows);
    this.oldText.setSize(columns, rows);
    this.picture.setSize(columns * ACROSS, rows * DOWN);
  }
}
