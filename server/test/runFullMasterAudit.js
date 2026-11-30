/**
 * EV-SHARE PRODUCTION MASTER AUDIT & E2E REGRESSION SUITE
 * Executes complete automated audit across all 12 modules and core flows.
 */

import { execSync } from 'child_process';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const serverDir = path.resolve(__dirname, '..');

const testSuites = [
  { name: 'Module 2: Auth, Registration & RBAC', file: 'runAuthTests.js' },
  { name: 'Module 3: Driver Profile & Vehicles', file: 'runModule3Tests.js' },
  { name: 'Module 4: Host Profile & Chargers', file: 'runModule4Tests.js' },
  { name: 'Module 5: Charger Discovery & Map Filters', file: 'runModule5Tests.js' },
  { name: 'Module 6: Availability & Scheduling', file: 'runModule6Tests.js' },
  { name: 'Module 7: Bookings & Concurrency Lock', file: 'runModule7Tests.js' },
  { name: 'Module 8: Pricing, Payments & Webhooks', file: 'runModule8Tests.js' },
  { name: 'Module 9: Reviews, Ratings & Reports', file: 'runModule9Tests.js' },
  { name: 'Module 10: In-App Notifications & Badges', file: 'runModule10Tests.js' },
  { name: 'Module 11: Admin Controls, Audits & KPIs', file: 'runModule11Tests.js' },
  { name: 'Module 12: Production Security, Hardening & CSP', file: 'runModule12Tests.js' }
];

console.log('================================================================');
console.log('      EV-SHARE: COMPREHENSIVE PRODUCTION AUDIT RUNNER           ');
console.log('================================================================\n');

const results = [];
let allPassed = true;

for (const suite of testSuites) {
  process.stdout.write(`Executing [${suite.name}] (${suite.file})... `);
  const startTime = Date.now();
  try {
    const cmd = `node "${path.join(__dirname, suite.file)}"`;
    execSync(cmd, { cwd: serverDir, stdio: 'pipe' });
    const duration = ((Date.now() - startTime) / 1000).toFixed(2);
    console.log(`PASSED (${duration}s)`);
    results.push({ name: suite.name, file: suite.file, status: 'PASS', duration });
  } catch (err) {
    const duration = ((Date.now() - startTime) / 1000).toFixed(2);
    console.log(`FAILED (${duration}s)`);
    console.error(`Error details: ${err.message}`);
    if (err.stdout) console.error(err.stdout.toString());
    if (err.stderr) console.error(err.stderr.toString());
    results.push({ name: suite.name, file: suite.file, status: 'FAIL', duration, error: err.message });
    allPassed = false;
  }
}

console.log('\n================================================================');
console.log('                    AUDIT SUMMARY RESULTS                       ');
console.log('================================================================');
results.forEach((r, idx) => {
  const icon = r.status === 'PASS' ? '✓' : '✗';
  console.log(`${icon} [${idx + 1}/${results.length}] ${r.name.padEnd(48)}: ${r.status} (${r.duration}s)`);
});
console.log('================================================================');

if (allPassed) {
  console.log('ALL MODULE AUDIT SUITES COMPLETED WITH 100% SUCCESS RATE!');
  process.exit(0);
} else {
  console.error('SOME MODULE AUDIT SUITES FAILED!');
  process.exit(1);
}
