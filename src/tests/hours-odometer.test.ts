import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
const read=(f:string)=>readFileSync(new URL(f,import.meta.url),"utf8");
test("original digit reels restored exact",()=>{
  const reels=read("../components/DigitReels.tsx");
  assert.match(reels,/translate3d\(0, \$\{-safe\}em, 0\)/);
  assert.match(reels,/Array\.from\(\{ length: 10 \}/);
  assert.match(reels,/prefers-reduced-motion: reduce/);
  assert.match(reels,/data-reduce-motion/);
  const odo=read("../components/HoursOdometer.tsx");
  assert.match(odo,/durationMs = 520/);
  assert.match(odo,/NumberReels value=\{h\}/);
  assert.match(odo,/aria-live="polite"/);
  const css=read("../app/styles/motion.css");
  assert.match(css,/\.digit-reel-strip \{[^}]*cubic-bezier\(0\.22, 1, 0\.36, 1\)/s);
  assert.match(css,/width: 0\.62em/);
  for(const f of ["../components/ResultCard.tsx","../app/c/CompareClient.tsx","../components/OnboardingCostPreview.tsx"])
    assert.match(read(f),/HoursOdometer/,f);
});
