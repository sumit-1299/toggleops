export const settingKeys = {
  all: ['settings'],
  project: (userId, projectId) => ['settings', userId, projectId],
  list: (userId, projectId, filters = {}) => [
    'settings',
    userId,
    projectId,
    'list',
    {
      kind: filters.kind ?? null,
      search: filters.search ?? '',
      environment: filters.environment ?? null,
      state: filters.state ?? null,
    },
  ],
  detail: (userId, projectId, key) => ['settings', userId, projectId, 'detail', key],
};
