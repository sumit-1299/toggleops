export const dashboardKeys = {
  all: ['dashboard'],
  user: (userId) => ['dashboard', userId],
  project: (userId, projectId) => ['dashboard', userId, projectId],
  detail: (userId, projectId, environment) => [
    'dashboard',
    userId,
    projectId,
    environment,
  ],
};
