import mongoose from 'mongoose';

import Project from '../models/Project.js';
import Setting from '../models/Setting.js';
import { validateProjectId } from '../validators/project.validator.js';
import { validateDashboardQuery } from '../validators/dashboard.validator.js';
import { verifyProjectOwnership } from './project.service.js';
import { ENVIRONMENT_UPDATE_PATHS } from './setting.service.js';
import { findAuditEventsByProject } from './history.service.js';

export const RECENT_CHANGES_LIMIT = 5;

export async function getProjectDashboard(ownerId, rawProjectId, rawQuery = {}) {
  const projectId = validateProjectId(rawProjectId);
  const { environment } = validateDashboardQuery(rawQuery);
  await verifyProjectOwnership(ownerId, projectId);

  const envFieldRef = `$${ENVIRONMENT_UPDATE_PATHS[environment]}`;
  const projectObjectId = new mongoose.Types.ObjectId(projectId);

  const [projectCount, settingStats, recentChanges] = await Promise.all([
    Project.countDocuments({ ownerId }),
    Setting.aggregate([
      { $match: { projectId: projectObjectId } },
      {
        $group: {
          _id: '$kind',
          total: { $sum: 1 },
          enabled: {
            $sum: {
              $cond: [
                {
                  $and: [
                    { $eq: ['$kind', 'feature_flag'] },
                    { $eq: [envFieldRef, true] },
                  ],
                },
                1,
                0,
              ],
            },
          },
          disabled: {
            $sum: {
              $cond: [
                {
                  $and: [
                    { $eq: ['$kind', 'feature_flag'] },
                    { $eq: [envFieldRef, false] },
                  ],
                },
                1,
                0,
              ],
            },
          },
        },
      },
    ]),
    findAuditEventsByProject(projectId, { limit: RECENT_CHANGES_LIMIT }),
  ]);

  let totalFlags = 0;
  let enabledFlags = 0;
  let disabledFlags = 0;
  let totalConfigurations = 0;

  for (const group of settingStats) {
    if (group._id === 'feature_flag') {
      totalFlags = group.total;
      enabledFlags = group.enabled;
      disabledFlags = group.disabled;
    } else if (group._id === 'configuration') {
      totalConfigurations = group.total;
    }
  }

  return {
    environment,
    projectCount,
    counts: {
      featureFlags: {
        total: totalFlags,
        enabled: enabledFlags,
        disabled: disabledFlags,
      },
      configurations: {
        total: totalConfigurations,
      },
    },
    recentChanges,
  };
}
