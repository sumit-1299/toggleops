import { validateCreateSettingInput } from '../validators/setting.validator.js';
import {
  createConfigurationSetting,
  createFeatureFlag,
  deleteSetting,
  getProjectSetting,
  listProjectSettings,
  updateSettingDescription,
  updateSettingValue,
} from '../services/setting.service.js';

export async function create(req, res) {
  const { kind, ...servicePayload } = validateCreateSettingInput(req.body);
  const actorId = req.user.id;
  const { projectId } = req.params;

  const setting =
    kind === 'feature_flag'
      ? await createFeatureFlag(actorId, projectId, servicePayload)
      : await createConfigurationSetting(actorId, projectId, servicePayload);

  return res.status(201).json({
    success: true,
    data: {
      setting,
    },
  });
}

export async function list(req, res) {
  const settings = await listProjectSettings(
    req.user.id,
    req.params.projectId,
    req.query,
  );

  return res.status(200).json({
    success: true,
    data: {
      settings,
    },
  });
}

export async function getByKey(req, res) {
  const setting = await getProjectSetting(
    req.user.id,
    req.params.projectId,
    req.params.key,
  );

  return res.status(200).json({
    success: true,
    data: {
      setting,
    },
  });
}

export async function updateValue(req, res) {
  const setting = await updateSettingValue(
    req.user.id,
    req.params.projectId,
    req.params.key,
    req.body,
  );

  return res.status(200).json({
    success: true,
    data: {
      setting,
    },
  });
}

export async function updateDescription(req, res) {
  const setting = await updateSettingDescription(
    req.user.id,
    req.params.projectId,
    req.params.key,
    req.body,
  );

  return res.status(200).json({
    success: true,
    data: {
      setting,
    },
  });
}

export async function remove(req, res) {
  await deleteSetting(req.user.id, req.params.projectId, req.params.key, req.body);

  return res.status(200).json({
    success: true,
    data: {
      message: 'Setting deleted successfully',
    },
  });
}
