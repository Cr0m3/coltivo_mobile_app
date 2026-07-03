const fs = require('fs');
const path = require('path');

function read(rel) {
  return fs.readFileSync(path.join(__dirname, '..', rel), 'utf8');
}

describe('E2E critical-path testIDs', () => {
  test('LoginScreen has login testIDs', () => {
    const src = read('src/screens/LoginScreen.js');
    for (const id of ['login-company', 'login-username', 'login-password', 'login-submit']) {
      expect(src).toContain(`testID="${id}"`);
    }
  });

  test('RouteListScreen has route-open testID', () => {
    expect(read('src/screens/RouteListScreen.js')).toContain('testID="route-open"');
  });

  test('RouteOverviewScreen has route-start testID', () => {
    expect(read('src/screens/RouteOverviewScreen.js')).toContain('testID="route-start"');
  });

  test('ActiveRouteScreen has bin testIDs', () => {
    const src = read('src/screens/ActiveRouteScreen.js');
    for (const id of [
      'bin-qr-value',
      'bin-manual-open',
      'bin-manual-input',
      'bin-manual-reason',
      'bin-manual-confirm',
      'bin-submit',
    ]) {
      expect(src).toContain(`testID="${id}"`);
    }
    // Fill-step buttons use a template literal testID.
    expect(src).toContain('testID={`fill-${step}`}');
  });
});
