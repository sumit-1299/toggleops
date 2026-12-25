import { describe, it, expect, vi, beforeEach } from 'vitest';

const mockPing = vi.fn();
const mockMongoose = {
  connect: vi.fn(),
  disconnect: vi.fn(),
  connection: {
    readyState: 0,
    host: 'secret-cluster.mongodb.net',
    name: 'toggleops-prod',
    db: {
      admin: () => ({ ping: mockPing }),
    },
  },
};

vi.mock('mongoose', () => ({
  default: mockMongoose,
}));

const {
  connectDatabase,
  disconnectDatabase,
  getDatabaseStatus,
  pingDatabase,
  SERVER_SELECTION_TIMEOUT_MS,
} = await import('../src/config/database.js');

describe('Database Connection Module', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockMongoose.connection.readyState = 0;
    mockMongoose.connection.db = {
      admin: () => ({ ping: mockPing }),
    };
  });

  it('should connect successfully using non-deprecated options', async () => {
    const testUri = 'mongodb+srv://user:pass@cluster.example.mongodb.net/toggleops';
    mockMongoose.connect.mockImplementationOnce(async () => {
      mockMongoose.connection.readyState = 1;
    });

    const status = await connectDatabase(testUri);

    expect(mockMongoose.connect).toHaveBeenCalledTimes(1);
    expect(mockMongoose.connect).toHaveBeenCalledWith(testUri, {
      serverSelectionTimeoutMS: SERVER_SELECTION_TIMEOUT_MS,
    });
    expect(status).toEqual({ connected: true, state: 'connected' });
  });

  it('should throw a sanitized error on connection failure', async () => {
    const secretUri =
      'mongodb+srv://admin:TopSecretPass@cluster.example.mongodb.net/toggleops';
    mockMongoose.connect.mockRejectedValueOnce(
      new Error(`Authentication failed for ${secretUri}`),
    );

    await expect(connectDatabase(secretUri)).rejects.toThrow(
      'Failed to connect to MongoDB',
    );
    mockMongoose.connect.mockRejectedValueOnce(
      new Error(`Authentication failed for ${secretUri}`),
    );
    await expect(connectDatabase(secretUri)).rejects.not.toThrow(/TopSecretPass/);
  });

  it('should reject missing or invalid URIs before connecting', async () => {
    await expect(connectDatabase(undefined)).rejects.toThrow(
      'MongoDB connection URI is missing or invalid',
    );
    await expect(connectDatabase('http://user:secret@example.com')).rejects.toThrow(
      'MongoDB connection URI is missing or invalid',
    );
    expect(mockMongoose.connect).not.toHaveBeenCalled();
  });

  it('should disconnect successfully when connected', async () => {
    mockMongoose.connection.readyState = 1;
    mockMongoose.disconnect.mockImplementationOnce(async () => {
      mockMongoose.connection.readyState = 0;
    });

    const status = await disconnectDatabase();

    expect(mockMongoose.disconnect).toHaveBeenCalledTimes(1);
    expect(status).toEqual({ connected: false, state: 'disconnected' });
  });

  it('should skip disconnect when already disconnected', async () => {
    mockMongoose.connection.readyState = 0;

    const status = await disconnectDatabase();

    expect(mockMongoose.disconnect).not.toHaveBeenCalled();
    expect(status).toEqual({ connected: false, state: 'disconnected' });
  });

  it('should throw a sanitized error on disconnect failure', async () => {
    mockMongoose.connection.readyState = 1;
    mockMongoose.disconnect.mockRejectedValueOnce(
      new Error('Socket failed at secret-cluster.mongodb.net'),
    );

    await expect(disconnectDatabase()).rejects.toThrow(
      'Failed to disconnect from MongoDB',
    );
  });

  it('should return only sanitized status fields', () => {
    mockMongoose.connection.readyState = 1;

    const status = getDatabaseStatus();

    expect(status).toEqual({ connected: true, state: 'connected' });
    expect(status).not.toHaveProperty('host');
    expect(status).not.toHaveProperty('name');
  });

  it('should return true from pingDatabase when connected and responsive', async () => {
    mockMongoose.connection.readyState = 1;
    mockPing.mockResolvedValueOnce({ ok: 1 });

    await expect(pingDatabase(500)).resolves.toBe(true);
    expect(mockPing).toHaveBeenCalledTimes(1);
  });

  it('should return false from pingDatabase on failure, timeout or disconnect', async () => {
    mockMongoose.connection.readyState = 0;
    await expect(pingDatabase(500)).resolves.toBe(false);
    expect(mockPing).not.toHaveBeenCalled();

    mockMongoose.connection.readyState = 1;
    mockPing.mockRejectedValueOnce(new Error('secret-host timeout'));
    await expect(pingDatabase(500)).resolves.toBe(false);

    mockPing.mockImplementationOnce(() => new Promise(() => {}));
    await expect(pingDatabase(30)).resolves.toBe(false);
  });
});
