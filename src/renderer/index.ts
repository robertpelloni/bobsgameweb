import { Application } from 'pixi.js';
import { Game } from './Game';

const isElectron = typeof window !== 'undefined' && window.electronAPI !== undefined;

/**
 * Height of the fixed bottom chrome (the hazard-stripe banner in index.html).
 * The game viewport must stop above it: before this, the canvas ran the full
 * window height underneath the banner, so the dashboard's footer help text
 * rendered BEHIND the banner and the miniplayer (Stage 1 audit defect,
 * Dec 18, 2026). Returns 0 when the banner is absent (e.g. embedded builds).
 */
function bottomChromeHeight(): number {
  return document.getElementById('construction-banner')?.offsetHeight ?? 0;
}

function viewportSize(): { width: number; height: number } {
  return {
    width: window.innerWidth,
    height: Math.max(200, window.innerHeight - bottomChromeHeight()),
  };
}

/**
 * Detect software GL rasterizers (SwiftShader / llvmpipe / "Software Adapter").
 * In a software renderer, MSAA antialiasing + hiDPI resolution multiply the
 * per-frame fill cost and were a measurable part of the 6–12 FPS seen in the
 * Dec 18, 2026 audit browser. GPU-backed browsers keep full quality; only
 * software rasterizers drop to resolution 1 with antialias off (the game is
 * nearest-neighbor pixel art, so the visual loss is minimal).
 */
function isSoftwareRenderer(): boolean {
  try {
    const c = document.createElement('canvas');
    const gl = (c.getContext('webgl2') || c.getContext('webgl')) as WebGLRenderingContext | null;
    if (!gl) return false;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const renderer = ext
      ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL))
      : '';
    return /swiftshader|llvmpipe|software/i.test(renderer);
  } catch {
    return false;
  }
}

async function main(): Promise<void> {
  console.log(`bob's game starting... (${isElectron ? 'Electron' : 'Browser'} mode)`);

  const app = new Application();
  const size = viewportSize();
  const software = isSoftwareRenderer();

  await app.init({
    width: size.width,
    height: size.height,
    backgroundColor: 0x000000,
    resolution: software ? 1 : Math.min(window.devicePixelRatio || 1, 2),
    autoDensity: true,
    antialias: !software,
  });

  const container = document.getElementById('game-container');
  if (container) {
    container.appendChild(app.canvas);
  } else {
    document.body.appendChild(app.canvas);
  }

  const game = new Game(app);

  window.addEventListener('resize', () => {
    const s = viewportSize();
    game.resize(s.width, s.height);
  });

  await game.init();
  game.start();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', main);
} else {
  main();
}
