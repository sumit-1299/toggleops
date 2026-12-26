import Setting, { SETTING_KEY_REGEX } from '../models/Setting.js';
import { validateProjectId } from '../validators/project.validator.js';
import { validateConfigQuery } from '../validators/config.validator.js';
import { verifyProjectOwnership } from './project.service.js';
import { ENVIRONMENT_UPDATE_PATHS } from './setting.service.js';

export async function getProjectConfig(ownerId, rawProjectId, rawQuery = {}) {
  const projectId = validateProjectId(rawProjectId);
  const { environment } = validateConfigQuery(rawQuery);
  await verifyProjectOwnership(ownerId, projectId);

  const envPath = ENVIRONMENT_UPDATE_PATHS[environment];

  const docs = await Setting.find({ projectId })
    .select({ _id: 0, key: 1, kind: 1, [envPath]: 1 })
    .sort({ key: 1 })
    .lean();

  const flags = Object.create(null);
  const settings = Object.create(null);

  for (const doc of docs) {
    if (typeof doc.key !== 'string' || !SETTING_KEY_REGEX.test(doc.key)) {
      continue;
    }

    if (
      !doc.values ||
      typeof doc.values !== 'object' ||
      !Object.hasOwn(doc.values, environment)
    ) {
      continue;
    }

    const value = doc.values[environment];
    if (value === undefined) {
      continue;
    }

    if (doc.kind === 'feature_flag') {
      flags[doc.key] = value;
    } else if (doc.kind === 'configuration') {
      settings[doc.key] = value;
    }
  }

  return { flags, settings };
}
