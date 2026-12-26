import { getProjectHistory } from '../services/history.service.js';

export async function getHistory(req, res) {
  const history = await getProjectHistory(req.user.id, req.params.projectId, req.query);

  return res.status(200).json({
    success: true,
    data: history,
  });
}
