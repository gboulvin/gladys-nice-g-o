import { test } from 'node:test';
import assert from 'node:assert/strict';
import { _internals, answerChallenge, cognitoTimestamp, startSrp } from '../src/srp.js';

test('the SRP prime is the RFC 3526 3072-bit safe prime', () => {
  const { N, modPow } = _internals;
  assert.equal(N.toString(2).length, 3072);
  assert.equal(N.toString(16).toUpperCase().slice(0, 24), 'FFFFFFFFFFFFFFFFC90FDAA2');
  assert.equal(modPow(2n, N - 1n, N), 1n, 'Fermat');
  assert.equal(
    modPow(2n, (N - 1n) / 2n, N),
    1n,
    '(N-1)/2 is prime too: a safe prime, 2 is a residue',
  );
});

test('the Cognito timestamp has no zero-padded day', () => {
  assert.equal(cognitoTimestamp(new Date('2026-01-05T09:03:07Z')), 'Mon Jan 5 09:03:07 UTC 2026');
  assert.equal(cognitoTimestamp(new Date('2026-11-15T23:59:59Z')), 'Sun Nov 15 23:59:59 UTC 2026');
});

test('startSrp gives a fresh public value each time', () => {
  assert.notEqual(startSrp().srpA, startSrp().srpA);
});

test('an invalid SRP_B from the server is refused', () => {
  const { a, srpA } = startSrp();
  assert.throws(
    () =>
      answerChallenge({
        poolId: 'eu-west-1_Pool',
        password: 'pw',
        a,
        srpA,
        challenge: { USER_ID_FOR_SRP: 'u', SALT: 'aa', SRP_B: '0', SECRET_BLOCK: 'AAAA' },
      }),
    /Invalid SRP_B/,
  );
});
