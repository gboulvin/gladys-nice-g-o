// A fake Nice G.O. cloud for the tests: the endpoints document, a Cognito that
// really verifies the SRP proof (the server side of the protocol), and the
// GraphQL API over a mutable list of doors. No network.

import { createHash, randomBytes } from 'node:crypto';
import { _internals, cognitoTimestamp } from '../src/srp.js';

const { N, G, K, padHex, hexHash, toBig, modPow, hmac, INFO } = _internals;

export const POOL_ID = 'eu-west-1_TestPool';
export const GRAPHQL_URL = 'https://api.example.test/graphql';

const sha256Hex = (text) => createHash('sha256').update(Buffer.from(text)).digest('hex');

const jwt = (expiresInSeconds, now) => {
  const part = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');
  return `${part({ alg: 'none' })}.${part({ exp: Math.floor(now / 1000) + expiresInSeconds })}.sig`;
};

/** A raw `devicesListAll` entry. */
export function rawDoor({
  id = 'door-1',
  name = 'Garage',
  closed = true,
  movement = 0,
  light = '0,0',
  connected = true,
} = {}) {
  return {
    id,
    type: 'WG',
    controlLevel: 'OWNER',
    attr: [{ key: 'organization', value: 'org-1' }],
    state: {
      deviceId: id,
      desired: '{}',
      reported: JSON.stringify({
        displayName: name,
        barrierStatus: `${closed ? 0 : 1},0,${movement},0`,
        ...(light === null ? {} : { lightStatus: light }),
        deviceFwVersion: '1.2.3',
        migrationStatus: 'DONE',
      }),
      timestamp: '2026-01-01T00:00:00Z',
      version: '1',
      connectionState: { connected, updatedTimestamp: '2026-01-01T00:00:00Z' },
    },
    groupIds: [],
  };
}

export function createFakeCloud({
  email = 'me@example.test',
  password = 'correct horse',
  doors = [rawDoor()],
  now = () => Date.now(),
  tokenLifetime = 3600,
} = {}) {
  const cloud = {
    doors,
    calls: [], // every request: { kind, ... }
    tokenLifetime,
    validIdToken: null,
    srp: new Map(),
  };

  const json = (body, status = 200) => ({
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  });

  function cognito(target, body) {
    if (target === 'InitiateAuth' && body.AuthFlow === 'USER_SRP_AUTH') {
      if (body.AuthParameters.USERNAME !== email) {
        return json({ __type: 'UserNotFoundException' }, 400);
      }
      const poolName = POOL_ID.split('_')[1];
      const salt = randomBytes(16).toString('hex');
      const x = toBig(hexHash(padHex(salt) + sha256Hex(`${poolName}${email}:${password}`)));
      const v = modPow(G, x, N);
      const b = toBig(randomBytes(64).toString('hex'));
      const B = (K * v + modPow(G, b, N)) % N;
      const secretBlock = randomBytes(24).toString('base64');
      cloud.srp.set(email, { salt, v, b, B, A: toBig(body.AuthParameters.SRP_A), secretBlock });
      return json({
        ChallengeName: 'PASSWORD_VERIFIER',
        ChallengeParameters: {
          USER_ID_FOR_SRP: email,
          SALT: salt,
          SRP_B: B.toString(16),
          SECRET_BLOCK: secretBlock,
        },
      });
    }
    if (target === 'RespondToAuthChallenge') {
      const session = cloud.srp.get(body.ChallengeResponses.USERNAME);
      const poolName = POOL_ID.split('_')[1];
      const { v, b, B, A, secretBlock } = session;
      const u = toBig(hexHash(padHex(A) + padHex(B)));
      const S = modPow(A * modPow(v, u, N), b, N);
      const prk = hmac(Buffer.from(padHex(u), 'hex'), Buffer.from(padHex(S), 'hex'));
      const key = hmac(prk, INFO).subarray(0, 16);
      const responses = body.ChallengeResponses;
      const message = Buffer.concat([
        Buffer.from(poolName),
        Buffer.from(email),
        Buffer.from(secretBlock, 'base64'),
        Buffer.from(responses.TIMESTAMP),
      ]);
      const expected = hmac(key, message).toString('base64');
      if (expected !== responses.PASSWORD_CLAIM_SIGNATURE) {
        return json(
          { __type: 'NotAuthorizedException', message: 'Incorrect username or password.' },
          400,
        );
      }
      cloud.validIdToken = jwt(cloud.tokenLifetime, now());
      return json({
        AuthenticationResult: { IdToken: cloud.validIdToken, RefreshToken: 'refresh-1' },
      });
    }
    if (target === 'InitiateAuth' && body.AuthFlow === 'REFRESH_TOKEN_AUTH') {
      if (body.AuthParameters.REFRESH_TOKEN !== 'refresh-1') {
        return json({ __type: 'NotAuthorizedException' }, 400);
      }
      cloud.validIdToken = jwt(cloud.tokenLifetime, now());
      return json({ AuthenticationResult: { IdToken: cloud.validIdToken } });
    }
    return json({ __type: 'InvalidParameterException' }, 400);
  }

  async function fetch(url, init = {}) {
    if (url === 'https://prod.api.nortek-smartcontrol.com/endpoints') {
      cloud.calls.push({ kind: 'endpoints' });
      return json({
        endpoints: {
          Config: {
            Region: 'eu-west-1',
            ClientId: 'client-id',
            UserPoolId: POOL_ID,
            IdentityPoolId: 'pool',
          },
          GraphQL: { device: { https: GRAPHQL_URL, wss: 'wss://unused' } },
        },
      });
    }
    if (url === 'https://cognito-idp.eu-west-1.amazonaws.com/') {
      const target = init.headers['X-Amz-Target'].split('.')[1];
      cloud.calls.push({ kind: 'cognito', target });
      return cognito(target, JSON.parse(init.body));
    }
    if (url === GRAPHQL_URL) {
      const body = JSON.parse(init.body);
      cloud.calls.push({
        kind: 'graphql',
        operation: body.operationName,
        variables: body.variables,
      });
      if (init.headers.Authorization !== cloud.validIdToken) {
        return json({ errors: [{ errorType: 'UnauthorizedException', message: 'expired' }] });
      }
      if (body.operationName === 'devicesListAll') {
        return json({ data: { devicesListAll: { devices: cloud.doors, nextToken: null } } });
      }
      if (body.operationName === 'devicesControl') {
        return json({ data: { devicesControl: true } });
      }
    }
    throw new Error(`Unexpected request to ${url}`);
  }

  cloud.fetch = fetch;
  cloud.cognitoTimestamp = cognitoTimestamp;
  return cloud;
}
