import * as esbuild from 'esbuild';
import { createRequire } from 'module';
const req = createRequire(import.meta.url);
const here = new URL('.', import.meta.url).pathname;
const S = here + 'stubs/';
const map = { 'react-native': S + 'rn.jsx', '@expo/vector-icons': S + 'misc.jsx', 'expo-router': S + 'misc.jsx', 'expo-audio': S + 'misc.jsx',
  'expo-speech': S + 'misc.jsx', 'react-native-safe-area-context': S + 'misc.jsx', 'expo-secure-store': S + 'misc.jsx' };
const appStub = /(^|\/)(server|AppState|snapshot|push)$/;
await esbuild.build({
  entryPoints: ['voice-alerts.test.jsx'], bundle: true, platform: 'node', format: 'esm', outfile: 'node_modules/.out.mjs', jsx: 'automatic',
  loader: { '.js': 'jsx', '.png': 'empty', '.jpg': 'empty' }, external: ['jsdom'], nodePaths: [here + 'node_modules'],
  plugins: [{ name: 'stubs', setup(b) {
    b.onResolve({ filter: /.*/ }, (a) => {
      if (map[a.path]) return { path: map[a.path] };
      if (/^react(-dom)?(\/|$)/.test(a.path)) return { path: req.resolve(a.path) };
      if (appStub.test(a.path)) return { path: S + 'app.jsx' };
      if (/^(expo|@expo|react-native)/.test(a.path)) return { path: S + 'misc.jsx' };

      return undefined;
    });
  } }],
});
