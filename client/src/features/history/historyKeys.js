export const historyKeys = {
  all: ['history'],
  project: (userId, projectId) => ['history', userId, projectId],
  list: (userId, projectId, { page = 1, limit = 20 } = {}) => [
    'history',
    userId,
    projectId,
    'list',
    { page, limit },
  ],
};
