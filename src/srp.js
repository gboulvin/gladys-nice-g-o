// -----------------------------------------------------------------------------
// AWS Cognito "USER_SRP_AUTH" password proof (SRP-6a), with node:crypto only.
//
// Nice G.O. accounts live in an AWS Cognito user pool, which never accepts a
// plain password: the client proves it knows it with the Secure Remote
// Password protocol. This follows the reference clients (amazon-cognito-
// identity-js, pycognito): same group, same hashes, same key derivation.
// The password never leaves the process.
// -----------------------------------------------------------------------------

import { createHash, createHmac, randomBytes } from 'node:crypto';

// RFC 3526 3072-bit MODP group, generator 2.
const N = BigInt(
  '0xFFFFFFFFFFFFFFFFC90FDAA22168C234C4C6628B80DC1CD129024E088A67CC74020BBEA63B139B22514A08798E3404DDEF9519B3CD3A431B302B0A6DF25F14374FE1356D6D51C245E485B576625E7EC6F44C42E9A637ED6B0BFF5CB6F406B7EDEE386BFB5A899FA5AE9F24117C4B1FE649286651ECE45B3DC2007CB8A163BF0598DA48361C55D39A69163FA8FD24CF5F83655D23DCA3AD961C62F356208552BB9ED529077096966D670C354E4ABC9804F1746C08CA18217C32905E462E36CE3BE39E772C180E86039B2783A2EC07A28FB5C55DF06F4C52C9DE2BCBF6955817183995497CEA956AE515D2261898FA051015728E5A8AAAC42DAD33170D04507A33A85521ABDF1CBA64ECFB850458DBEF0A8AEA71575D060C7DB3970F85A6E1E4C7ABF5AE8CDB0933D71E8C94E04A25619DCEE3D2261AD2EE6BF12FFA06D98A0864D87602733EC86A64521F2B18177B200CBBE117577A615D6C770988C0BAD946E208E24FA074E5AB3143DB5BFCE0FD108E4B82D120A93AD2CAFFFFFFFFFFFFFFFF',
);
const G = 2n;
const INFO = Buffer.concat([Buffer.from('Caldera Derived Key'), Buffer.from([1])]);

const sha256 = (buffer) => createHash('sha256').update(buffer).digest();
const hmac = (key, data) => createHmac('sha256', key).update(data).digest();

function modPow(base, exponent, modulus) {
  let result = 1n;
  let b = ((base % modulus) + modulus) % modulus;
  let e = exponent;
  while (e > 0n) {
    if (e & 1n) result = (result * b) % modulus;
    b = (b * b) % modulus;
    e >>= 1n;
  }
  return result;
}

// Hex of a big integer, padded the way Cognito does: an even number of digits,
// and a leading 00 when the top bit is set (so it reads as a positive number).
function padHex(value) {
  let hex = typeof value === 'bigint' ? value.toString(16) : value;
  if (hex.length % 2 === 1) hex = `0${hex}`;
  else if ('89abcdefABCDEF'.includes(hex[0])) hex = `00${hex}`;
  return hex;
}

const hexHash = (hex) => sha256(Buffer.from(hex, 'hex')).toString('hex');
const toBig = (hex) => BigInt(`0x${hex}`);

const K = toBig(hexHash(padHex(N) + padHex(G)));

// Cognito wants "Mon Jan 2 15:04:05 UTC 2006" (day without zero padding).
export function cognitoTimestamp(date = new Date()) {
  // toUTCString() reads "Mon, 05 Jan 2026 09:03:07 GMT".
  const [weekday, day, month, year, time] = date.toUTCString().replace(',', '').split(' ');
  return `${weekday} ${month} ${Number(day)} ${time} UTC ${year}`;
}

/**
 * First step: the ephemeral public value to send with InitiateAuth.
 * @returns {{ a: bigint, srpA: string }}
 */
export function startSrp() {
  for (;;) {
    const a = toBig(randomBytes(128).toString('hex')) % N;
    const A = modPow(G, a, N);
    if (A % N !== 0n) return { a, srpA: A.toString(16) };
  }
}

/**
 * Second step: answer the PASSWORD_VERIFIER challenge.
 * @param {object} params
 * @param {string} params.poolId e.g. "eu-west-1_AbCdEf"
 * @param {string} params.password
 * @param {bigint} params.a value returned by startSrp()
 * @param {string} params.srpA value returned by startSrp()
 * @param {Record<string, string>} params.challenge ChallengeParameters of Cognito
 * @param {Date} [params.now]
 * @returns {Record<string, string>} ChallengeResponses
 */
export function answerChallenge({ poolId, password, a, srpA, challenge, now = new Date() }) {
  const poolName = poolId.split('_')[1];
  const userId = challenge.USER_ID_FOR_SRP;
  const B = toBig(challenge.SRP_B);
  if (B % N === 0n) throw new Error('Invalid SRP_B received from the server');

  const A = toBig(srpA);
  const u = toBig(hexHash(padHex(A) + padHex(B)));
  if (u === 0n) throw new Error('Invalid SRP scrambling parameter');

  const userHash = sha256(Buffer.from(`${poolName}${userId}:${password}`)).toString('hex');
  const x = toBig(hexHash(padHex(challenge.SALT) + userHash));
  const gx = modPow(G, x, N);
  const S = modPow(B - K * gx, a + u * x, N);

  const prk = hmac(Buffer.from(padHex(u), 'hex'), Buffer.from(padHex(S), 'hex'));
  const key = hmac(prk, INFO).subarray(0, 16);

  const timestamp = cognitoTimestamp(now);
  const message = Buffer.concat([
    Buffer.from(poolName),
    Buffer.from(userId),
    Buffer.from(challenge.SECRET_BLOCK, 'base64'),
    Buffer.from(timestamp),
  ]);
  return {
    TIMESTAMP: timestamp,
    USERNAME: userId,
    PASSWORD_CLAIM_SECRET_BLOCK: challenge.SECRET_BLOCK,
    PASSWORD_CLAIM_SIGNATURE: hmac(key, message).toString('base64'),
  };
}

// Building blocks re-used by the tests to play the server side of the protocol.
export const _internals = { N, G, K, padHex, hexHash, toBig, modPow, hmac, INFO };
