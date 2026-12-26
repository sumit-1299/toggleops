export const projectKeys = {
  all: ['projects'],
  user: (userId) => ['projects', userId],
  list: (userId) => ['projects', userId, 'list'],
  detail: (userId, projectId) => ['projects', userId, 'detail', projectId],
};
