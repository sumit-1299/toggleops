import { getProjectDashboard } from '../services/dashboard.service.js';

export async function getDashboard(req, res) {
  const dashboard = await getProjectDashboard(
    req.user.id,
    req.params.projectId,
    req.query,
  );

  return res.status(200).json({
    success: true,
    data: dashboard,
  });
}
