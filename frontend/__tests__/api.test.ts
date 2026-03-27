/** @jest-environment jsdom */

/**
 * API Client Unit Tests
 * ─────────────────────
 * Tests the API client's error handling, token management,
 * and request formatting without hitting a real server.
 *
 * Run: cd frontend && npx jest __tests__/api.test.ts
 */

// Mock fetch globally
const mockFetch = jest.fn();
global.fetch = mockFetch;

// Mock localStorage with persistent store
const store: Record<string, string> = {};
const mockLocalStorage = {
  getItem: jest.fn((key: string) => store[key] || null),
  setItem: jest.fn((key: string, value: string) => { store[key] = value; }),
  removeItem: jest.fn((key: string) => { delete store[key]; }),
};
Object.defineProperty(global, 'localStorage', { value: mockLocalStorage });

/** jsdom does not implement navigation; session-expiry path calls location.assign. */
const locationAssignMock = jest.fn();
beforeAll(() => {
  Object.defineProperty(window, 'location', {
    configurable: true,
    writable: true,
    value: {
      href: 'http://localhost/',
      pathname: '/',
      search: '',
      assign: locationAssignMock,
      replace: jest.fn(),
      reload: jest.fn(),
    },
  });
});

// Import after mocks are set
import { api, setToken, clearToken, isAuthenticated } from '../lib/api';
import { ApiConnectionError } from '../lib/errors';

beforeEach(() => {
  locationAssignMock.mockClear();
  mockFetch.mockReset();
  // Clear store but preserve mock implementations
  Object.keys(store).forEach(k => delete store[k]);
  mockLocalStorage.getItem.mockImplementation((key: string) => store[key] || null);
  mockLocalStorage.setItem.mockImplementation((key: string, value: string) => { store[key] = value; });
  mockLocalStorage.removeItem.mockImplementation((key: string) => { delete store[key]; });
});

describe('Token Management', () => {
  test('isAuthenticated returns false when no token', () => {
    expect(isAuthenticated()).toBe(false);
  });

  test('setToken stores token and isAuthenticated returns true', () => {
    setToken('test-jwt-token');
    expect(mockLocalStorage.setItem).toHaveBeenCalledWith('openclaw_token', 'test-jwt-token');
    expect(isAuthenticated()).toBe(true);
  });

  test('clearToken removes token', () => {
    setToken('test-jwt-token');
    clearToken();
    expect(mockLocalStorage.removeItem).toHaveBeenCalledWith('openclaw_token');
  });
});

describe('API Request Formatting', () => {
  test('GET request sends correct headers', async () => {
    setToken('my-token');
    mockFetch.mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: () => Promise.resolve([]),
    });

    await api.get('/agents');

    expect(mockFetch).toHaveBeenCalledWith(
      expect.stringContaining('/agents'),
      expect.objectContaining({
        method: 'GET',
        headers: expect.objectContaining({
          'Authorization': 'Bearer my-token',
          'Content-Type': 'application/json',
        }),
      }),
    );
  });

  test('POST request sends JSON body', async () => {
    setToken('my-token');
    mockFetch.mockResolvedValueOnce({
      ok: true,
      status: 201,
      json: () => Promise.resolve({ id: '123', name: 'Test' }),
    });

    const body = { name: 'Commander', slug: 'commander', role: 'orchestrator' };
    await api.post('/agents', body);

    expect(mockFetch).toHaveBeenCalledWith(
      expect.stringContaining('/agents'),
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify(body),
      }),
    );
  });

  test('request without token omits Authorization header', async () => {
    clearToken();
    mockFetch.mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: () => Promise.resolve({ status: 'ok' }),
    });

    await api.get('/health');

    const callHeaders = mockFetch.mock.calls[0][1].headers;
    expect(callHeaders['Authorization']).toBeUndefined();
  });
});

describe('Error Handling', () => {
  test('401 throws APIError with status', async () => {
    setToken('expired-token');
    mockFetch.mockResolvedValueOnce({
      ok: false,
      status: 401,
      json: () => Promise.resolve({ detail: 'Token expired' }),
    });

    await expect(api.get('/agents')).rejects.toThrow();
  });

  test('401 on credential endpoints exposes server detail (no generic redirect-only message)', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: false,
      status: 401,
      json: () => Promise.resolve({ detail: 'Invalid credentials' }),
    });

    await expect(
      api.post('/auth/login', { email: 'a@b.co', password: 'wrong' }),
    ).rejects.toMatchObject({ status: 401, detail: 'Invalid credentials' });
    expect(mockFetch).toHaveBeenCalled();
  });

  test('fetch network failure throws ApiConnectionError', async () => {
    mockFetch.mockRejectedValueOnce(new TypeError('Failed to fetch'));

    await expect(api.get('/health')).rejects.toBeInstanceOf(ApiConnectionError);
  });

  test('409 conflict returns error with detail', async () => {
    setToken('valid-token');
    mockFetch.mockResolvedValueOnce({
      ok: false,
      status: 409,
      json: () => Promise.resolve({ detail: 'Slug already in use' }),
    });

    try {
      await api.post('/agents', { name: 'Test', slug: 'existing' });
      fail('Should have thrown');
    } catch (err: any) {
      expect(err.status).toBe(409);
      expect(err.detail).toBe('Slug already in use');
    }
  });

  test('422 validation error extracts message from array', async () => {
    setToken('valid-token');
    mockFetch.mockResolvedValueOnce({
      ok: false,
      status: 422,
      json: () => Promise.resolve({
        detail: [
          { loc: ['body', 'email'], msg: 'value is not a valid email address', type: 'value_error' },
        ],
      }),
    });

    try {
      await api.post('/auth/login', { email: 'bad', password: 'test' });
      fail('Should have thrown');
    } catch (err: any) {
      expect(err.status).toBe(422);
      expect(err.detail).toContain('valid email');
    }
  });

  test('500 with unparseable body falls back gracefully', async () => {
    setToken('valid-token');
    mockFetch.mockResolvedValueOnce({
      ok: false,
      status: 500,
      json: () => Promise.reject(new Error('not json')),
    });

    try {
      await api.get('/agents');
      fail('Should have thrown');
    } catch (err: any) {
      expect(err.status).toBe(500);
    }
  });
});

describe('HTTP Methods', () => {
  const methods = [
    { name: 'get', fn: () => api.get('/test') },
    { name: 'post', fn: () => api.post('/test', { data: 1 }) },
    { name: 'patch', fn: () => api.patch('/test', { data: 1 }) },
    { name: 'put', fn: () => api.put('/test', { data: 1 }) },
    { name: 'delete', fn: () => api.delete('/test') },
  ];

  methods.forEach(({ name, fn }) => {
    test(`${name.toUpperCase()} uses correct HTTP method`, async () => {
      setToken('token');
      mockFetch.mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: () => Promise.resolve({}),
      });

      await fn();

      expect(mockFetch.mock.calls[0][1].method).toBe(name.toUpperCase());
    });
  });
});
