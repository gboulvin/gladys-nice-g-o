// -----------------------------------------------------------------------------
// Nice G.O. cloud client.
//
// The protocol is the one the official apps and the Home Assistant integration
// (python library `nice-go`) use:
//   1. GET the endpoints document: AWS region, Cognito pool and client ids,
//      and the GraphQL (AWS AppSync) URL of the devices API;
//   2. sign in to the Cognito user pool with the SRP proof (src/srp.js), keep
//      the ID token and the refresh token in memory only;
//   3. talk GraphQL over HTTPS with the ID token in the `Authorization` header.
//
// Only HTTPS requests are used (list, open, close, light): the state is read by
// polling, which is what Gladys' poll mechanism is made for. `fetch` is
// injected so the tests never touch the network.
// -----------------------------------------------------------------------------

import { answerChallenge, startSrp } from './srp.js';

export const ENDPOINTS_URL = 'https://prod.api.nortek-smartcontrol.com/endpoints';

// `fetch` alone waits up to 5 minutes for a silent server: every request gives
// up after this deadline instead.
export const REQUEST_TIMEOUT_MS = 15_000;

// An unreadable body is treated as an empty answer, but a body cut by the
// deadline is a timeout, not an empty answer.
const readJson = (response) =>
  response.json().catch((err) => {
    if (err?.name === 'TimeoutError') throw err;
    return {};
  });

// Positions of `barrierStatus` ("closed?,.,movement,...") and values of the
// movement field, as decoded by Home Assistant.
const MOVEMENTS = ['STATIONARY', 'OPENING', 'CLOSING'];

export const DOOR_STATUS = {
  OPEN: 'open',
  CLOSED: 'closed',
  OPENING: 'opening',
  CLOSING: 'closing',
};

const DEVICES_LIST_QUERY = `query devicesListAll($nextToken: String) {
  devicesListAll(nextToken: $nextToken) {
    devices { id type controlLevel attr { key value } state { deviceId desired reported timestamp version connectionState { connected updatedTimestamp } } groupIds }
    nextToken
  }
}`;

const DEVICES_CONTROL_MUTATION = `mutation devicesControl($deviceId: ID!, $payload: ControlPayload!) {
  devicesControl(deviceId: $deviceId, payload: $payload)
}`;

// Targets and actions of the `devicesControl` mutation.
const TARGETS = { BARRIER: 'B', LIGHT: 'L' };

export class NiceGoAuthError extends Error {
  constructor(message = 'Nice G.O. authentication failed') {
    super(message);
    this.name = 'NiceGoAuthError';
  }
}

export class NiceGoApiError extends Error {
  constructor(message) {
    super(message);
    this.name = 'NiceGoApiError';
  }
}

/**
 * Decode the `reported` state of a device the way Home Assistant does.
 * @param {object} device one entry of `devicesListAll`
 */
export function parseBarrier(device) {
  const reported =
    typeof device.state?.reported === 'string'
      ? JSON.parse(device.state.reported)
      : (device.state?.reported ?? {});
  const raw = String(reported.barrierStatus ?? '')
    .split(',')
    .map((part) => Number.parseInt(part, 10));
  const movement = MOVEMENTS[raw[2]] ?? 'STATIONARY';
  let status;
  if (movement === 'STATIONARY') {
    status = raw[0] === 1 ? DOOR_STATUS.OPEN : DOOR_STATUS.CLOSED;
  } else {
    status = movement.toLowerCase();
  }
  const lightRaw = reported.lightStatus ? String(reported.lightStatus).split(',')[0] : null;
  const connection = device.state?.connectionState;
  return {
    id: device.id,
    name: reported.displayName || device.id,
    status,
    // `null` when the door has no light.
    light: lightRaw === null ? null : lightRaw === '1',
    connected: connection ? Boolean(connection.connected) : reported.radioConnected === 1,
    firmware: reported.deviceFwVersion ?? null,
    vacationMode: reported.vcnMode ?? null,
  };
}

function jwtExpiry(token) {
  try {
    const { exp } = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString());
    return exp * 1000;
  } catch {
    return 0;
  }
}

export class NiceGoClient {
  /**
   * @param {{ fetch?: typeof fetch, now?: () => number }} [options]
   */
  constructor({ fetch: fetchImpl = globalThis.fetch, now = Date.now } = {}) {
    this.fetch = fetchImpl;
    this.now = now;
    this.endpoints = null;
    this.credentials = null;
    this.tokens = null;
  }

  /** Remember the credentials; the next request signs in. */
  setCredentials(email, password) {
    this.credentials = email && password ? { email, password } : null;
    this.tokens = null;
  }

  get configured() {
    return this.credentials !== null;
  }

  async #getEndpoints() {
    if (!this.endpoints) {
      const response = await this.fetch(ENDPOINTS_URL, {
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
      if (!response.ok) throw new NiceGoApiError(`Endpoints request failed (${response.status})`);
      this.endpoints = (await response.json()).endpoints;
      if (!this.endpoints?.Config || !this.endpoints?.GraphQL?.device) {
        this.endpoints = null;
        throw new NiceGoApiError('Unexpected endpoints document');
      }
    }
    return this.endpoints;
  }

  async #cognito(target, body) {
    const { Config } = await this.#getEndpoints();
    const response = await this.fetch(`https://cognito-idp.${Config.Region}.amazonaws.com/`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-amz-json-1.1',
        'X-Amz-Target': `AWSCognitoIdentityProviderService.${target}`,
      },
      body: JSON.stringify({ ClientId: Config.ClientId, ...body }),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    const data = await readJson(response);
    if (!response.ok) {
      const type = String(data.__type ?? '')
        .split('#')
        .pop();
      if (type === 'NotAuthorizedException' || type === 'UserNotFoundException') {
        throw new NiceGoAuthError();
      }
      throw new NiceGoApiError(`Cognito ${target} failed (${type || response.status})`);
    }
    return data;
  }

  async #signIn() {
    if (!this.credentials) throw new NiceGoAuthError('Missing e-mail or password');
    const { Config } = await this.#getEndpoints();
    const { a, srpA } = startSrp();
    const first = await this.#cognito('InitiateAuth', {
      AuthFlow: 'USER_SRP_AUTH',
      AuthParameters: { USERNAME: this.credentials.email, SRP_A: srpA },
    });
    const responses = answerChallenge({
      poolId: Config.UserPoolId,
      password: this.credentials.password,
      a,
      srpA,
      challenge: first.ChallengeParameters,
      now: new Date(this.now()),
    });
    const done = await this.#cognito('RespondToAuthChallenge', {
      ChallengeName: 'PASSWORD_VERIFIER',
      ChallengeResponses: responses,
    });
    this.#storeTokens(done.AuthenticationResult);
  }

  #storeTokens(result, previousRefreshToken = null) {
    if (!result?.IdToken) throw new NiceGoApiError('No token in the Cognito answer');
    this.tokens = {
      idToken: result.IdToken,
      // A refresh answer does not repeat the refresh token.
      refreshToken: result.RefreshToken ?? previousRefreshToken,
      expiresAt: jwtExpiry(result.IdToken),
    };
  }

  async #ensureToken() {
    const margin = 60_000;
    if (this.tokens && this.tokens.expiresAt - margin > this.now()) return;
    if (this.tokens?.refreshToken) {
      try {
        const data = await this.#cognito('InitiateAuth', {
          AuthFlow: 'REFRESH_TOKEN_AUTH',
          AuthParameters: { REFRESH_TOKEN: this.tokens.refreshToken },
        });
        this.#storeTokens(data.AuthenticationResult, this.tokens.refreshToken);
        return;
      } catch (err) {
        if (!(err instanceof NiceGoAuthError)) throw err;
        // Refresh token revoked or expired: fall back to a full sign-in.
      }
    }
    await this.#signIn();
  }

  async #graphql(body, retried = false) {
    await this.#ensureToken();
    const { GraphQL } = await this.#getEndpoints();
    const response = await this.fetch(GraphQL.device.https, {
      method: 'POST',
      headers: { Authorization: this.tokens.idToken, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    const data = await readJson(response);
    const unauthorized =
      response.status === 401 ||
      (data.errors ?? []).some((error) => error.errorType === 'UnauthorizedException');
    if (unauthorized) {
      if (retried) throw new NiceGoAuthError();
      this.tokens = null;
      return this.#graphql(body, true);
    }
    if (!response.ok || data.errors?.length) {
      throw new NiceGoApiError(data.errors?.[0]?.message ?? `API error (${response.status})`);
    }
    return data.data;
  }

  /** Check the credentials: resolves, or throws NiceGoAuthError. */
  async signIn() {
    this.tokens = null;
    await this.#signIn();
  }

  /** @returns {Promise<ReturnType<typeof parseBarrier>[]>} every door of the account */
  async listBarriers() {
    const barriers = [];
    let nextToken = null;
    do {
      const data = await this.#graphql({
        operationName: 'devicesListAll',
        variables: { nextToken },
        query: DEVICES_LIST_QUERY,
      });
      barriers.push(...data.devicesListAll.devices.map(parseBarrier));
      nextToken = data.devicesListAll.nextToken ?? null;
    } while (nextToken);
    return barriers;
  }

  async #control(deviceId, target, action) {
    const data = await this.#graphql({
      operationName: 'devicesControl',
      variables: { deviceId, payload: { target, action } },
      query: DEVICES_CONTROL_MUTATION,
    });
    if (data.devicesControl === false) throw new NiceGoApiError('The command was refused');
  }

  openDoor(id) {
    return this.#control(id, TARGETS.BARRIER, 1);
  }

  closeDoor(id) {
    return this.#control(id, TARGETS.BARRIER, 0);
  }

  setLight(id, on) {
    return this.#control(id, TARGETS.LIGHT, on ? 1 : 0);
  }
}
