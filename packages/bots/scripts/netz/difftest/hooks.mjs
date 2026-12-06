// Lässt Node die App-Quellen ohne .ts-Endung und die Paketnamen @schafkopf/* auflösen.
/* global URL */
import { registerHooks } from 'node:module';
const root = new URL('../../../../../', import.meta.url);
registerHooks({
  resolve(spec, ctx, next) {
    const m = /^@schafkopf\/(\w+)$/.exec(spec);
    if (m) return next(new URL(`packages/${m[1]}/src/index.ts`, root).href, ctx);
    try {
      return next(spec, ctx);
    } catch (e) {
      if (spec.startsWith('.') && !spec.endsWith('.ts')) return next(spec + '.ts', ctx);
      throw e;
    }
  },
});
