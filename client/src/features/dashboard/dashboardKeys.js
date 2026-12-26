export const dashboardKeys = {
  all: ['dashboard'],
  project: (userId, projectId) => ['dashboard', userId, projectId],
  detail: (userId, projectId, environment) => [
    'dashboard',
    userId,
    projectId,
    environment,
  ],
};
