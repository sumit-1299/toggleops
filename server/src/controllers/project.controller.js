import {
  validateCreateProjectInput,
  validateProjectId,
  validateUpdateProjectInput,
} from '../validators/project.validator.js';
import {
  createProject,
  getProjectById,
  listProjects,
  updateProject,
} from '../services/project.service.js';

export async function create(req, res) {
  const input = validateCreateProjectInput(req.body);
  const project = await createProject(req.user.id, input);

  return res.status(201).json({
    success: true,
    data: {
      project,
    },
  });
}

export async function list(req, res) {
  const projects = await listProjects(req.user.id);

  return res.status(200).json({
    success: true,
    data: {
      projects,
    },
  });
}

export async function getById(req, res) {
  const projectId = validateProjectId(req.params.id);
  const project = await getProjectById(req.user.id, projectId);

  return res.status(200).json({
    success: true,
    data: {
      project,
    },
  });
}

export async function update(req, res) {
  const projectId = validateProjectId(req.params.id);
  const input = validateUpdateProjectInput(req.body);
  const project = await updateProject(req.user.id, projectId, input);

  return res.status(200).json({
    success: true,
    data: {
      project,
    },
  });
}
