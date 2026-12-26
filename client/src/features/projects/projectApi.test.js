import { ApiError } from '../../lib/apiClient.js';
import {
  createProjectRequest,
  getProjectByIdRequest,
  listProjectsRequest,
  updateProjectRequest,
} from './projectApi.js';

const PROJECT = {
  id: '607f1f77bcf86cd7994390aa',
  name: 'SkillSwap API',
  description: 'Feature flags for SkillSwap',
  ownerId: '507f1f77bcf86cd799439011',
  createdAt: '2026-12-25T12:00:00.000Z',
  updatedAt: '2026-12-25T12:05:00.000Z',
};

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('projectApi', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('lists projects and validates response shape', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      jsonResponse({ success: true, data: { projects: [PROJECT] } }),
    );

    await expect(listProjectsRequest()).resolves.toEqual([PROJECT]);
  });

  it('rejects malformed project list and detail responses', async () => {
    vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(jsonResponse({ success: true, data: {} }))
      .mockResolvedValueOnce(
        jsonResponse({ success: true, data: { project: { id: 'only-id' } } }),
      );

    await expect(listProjectsRequest()).rejects.toMatchObject({
      name: 'ApiError',
      code: 'INVALID_RESPONSE',
    });

    await expect(getProjectByIdRequest(PROJECT.id)).rejects.toMatchObject({
      name: 'ApiError',
      code: 'INVALID_RESPONSE',
    });
  });

  it('rejects invalid project IDs before calling fetch', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');

    try {
      await getProjectByIdRequest('not-an-object-id');
      expect.fail('Expected validation error');
    } catch (error) {
      expect(error).toBeInstanceOf(ApiError);
      expect(error.status).toBe(400);
      expect(error.code).toBe('VALIDATION_ERROR');
    }

    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('sends only provided fields on create and partial update', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        jsonResponse({ success: true, data: { project: PROJECT } }, 201),
      )
      .mockResolvedValueOnce(
        jsonResponse({ success: true, data: { project: PROJECT } }, 200),
      );

    await createProjectRequest({ name: 'SkillSwap API', description: '' });
    await updateProjectRequest(PROJECT.id, { description: 'Updated description' });

    const [, createInit] = fetchSpy.mock.calls[0];
    expect(createInit.method).toBe('POST');
    expect(createInit.credentials).toBe('include');
    expect(JSON.parse(createInit.body)).toEqual({ name: 'SkillSwap API' });

    const [patchUrl, patchInit] = fetchSpy.mock.calls[1];
    expect(String(patchUrl)).toContain(`/projects/${PROJECT.id}`);
    expect(patchInit.method).toBe('PATCH');
    expect(JSON.parse(patchInit.body)).toEqual({ description: 'Updated description' });
  });
});
