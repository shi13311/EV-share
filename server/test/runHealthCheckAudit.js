/**
 * EV-SHARE HEALTH CHECK & FOUNDATION AUDIT
 */
import app from '../src/app.js';

async function auditHealth() {
  const server = app.listen(5099);
  try {
    console.log('Testing GET http://localhost:5099/api/health...');
    const res = await fetch('http://localhost:5099/api/health');
    
    if (res.status !== 200) {
      throw new Error(`Expected HTTP 200 from health endpoint, got ${res.status}`);
    }
    
    const body = await res.json();
    if (!body.success || !body.services || !body.services.api) {
      throw new Error(`Invalid health response payload: ${JSON.stringify(body)}`);
    }
    
    console.log('✓ Health endpoint responded with HTTP 200 OK');
    console.log('  Services reported:', JSON.stringify(body.services));
    console.log('  Environment:', body.environment);
    console.log('Health check audit PASSED!\n');
  } finally {
    server.close();
  }
}

auditHealth().catch((err) => {
  console.error('Health check audit FAILED:', err);
  process.exit(1);
});
