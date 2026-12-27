export const playgroundKeys = {
  all: ['playground-config'],
  user: (userId) => ['playground-config', userId],
  project: (userId, projectId) => ['playground-config', userId, projectId],
  snapshot: (userId, projectId, environment) => [
    'playground-config',
    userId,
    projectId,
    environment,
  ],
};
