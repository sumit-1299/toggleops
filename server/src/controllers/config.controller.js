import { getProjectConfig } from '../services/config.service.js';

export function disableConfigCaching(req, res, next) {
  res.set({
    'Cache-Control': 'no-store, no-cache, must-revalidate, private',
    Pragma: 'no-cache',
    Expires: '0',
  });
  return next();
}

export async function getConfig(req, res) {
  const config = await getProjectConfig(req.user.id, req.params.projectId, req.query);

  return res.status(200).json({
    success: true,
    data: config,
  });
}
