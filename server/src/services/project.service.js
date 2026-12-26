import Project from '../models/Project.js';
import AppError from '../utils/AppError.js';

const DUPLICATE_NAME_MESSAGE = 'A project with this name already exists';
const NOT_FOUND_MESSAGE = 'Project not found';

export function toPublicProject(project) {
  return {
    id: String(project._id),
    name: project.name,
    description: project.description ?? '',
    ownerId: String(project.ownerId),
    createdAt:
      project.createdAt instanceof Date
        ? project.createdAt.toISOString()
        : project.createdAt,
    updatedAt:
      project.updatedAt instanceof Date
        ? project.updatedAt.toISOString()
        : project.updatedAt,
  };
}

export async function verifyProjectOwnership(ownerId, projectId, session = null) {
  const query = Project.findOne({ _id: projectId, ownerId }).select('_id');

  if (session) {
    query.session(session);
  }

  const project = await query.lean();

  if (!project) {
    throw new AppError(NOT_FOUND_MESSAGE, 404, 'PROJECT_NOT_FOUND');
  }

  return project;
}

export async function createProject(ownerId, { name, description = '' }) {
  const trimmedName = name.trim();
  const normalizedName = trimmedName.toLowerCase();
  const trimmedDescription = description.trim();

  const existingProject = await Project.findOne({ ownerId, normalizedName })
    .select('_id')
    .lean();

  if (existingProject) {
    throw new AppError(DUPLICATE_NAME_MESSAGE, 409, 'PROJECT_NAME_ALREADY_EXISTS');
  }

  try {
    const project = await Project.create({
      ownerId,
      name: trimmedName,
      normalizedName,
      description: trimmedDescription,
    });

    return toPublicProject(project);
  } catch (error) {
    if (error?.code === 11000) {
      throw new AppError(DUPLICATE_NAME_MESSAGE, 409, 'PROJECT_NAME_ALREADY_EXISTS');
    }

    throw error;
  }
}

export async function listProjects(ownerId) {
  const projects = await Project.find({ ownerId })
    .select('_id name description ownerId createdAt updatedAt')
    .sort({ createdAt: -1 })
    .lean();

  return projects.map(toPublicProject);
}

export async function getProjectById(ownerId, projectId) {
  const project = await Project.findOne({ _id: projectId, ownerId })
    .select('_id name description ownerId createdAt updatedAt')
    .lean();

  if (!project) {
    throw new AppError(NOT_FOUND_MESSAGE, 404, 'PROJECT_NOT_FOUND');
  }

  return toPublicProject(project);
}

export async function updateProject(ownerId, projectId, input) {
  const existingProject = await Project.findOne({ _id: projectId, ownerId })
    .select('_id')
    .lean();

  if (!existingProject) {
    throw new AppError(NOT_FOUND_MESSAGE, 404, 'PROJECT_NOT_FOUND');
  }

  const updates = {};

  if (input.name !== undefined) {
    const trimmedName = input.name.trim();
    const normalizedName = trimmedName.toLowerCase();

    const conflictingProject = await Project.findOne({
      ownerId,
      normalizedName,
      _id: { $ne: projectId },
    })
      .select('_id')
      .lean();

    if (conflictingProject) {
      throw new AppError(DUPLICATE_NAME_MESSAGE, 409, 'PROJECT_NAME_ALREADY_EXISTS');
    }

    updates.name = trimmedName;
    updates.normalizedName = normalizedName;
  }

  if (input.description !== undefined) {
    updates.description = input.description.trim();
  }

  try {
    const updated = await Project.findOneAndUpdate(
      { _id: projectId, ownerId },
      { $set: updates },
      { returnDocument: 'after', runValidators: true },
    )
      .select('_id name description ownerId createdAt updatedAt')
      .lean();

    if (!updated) {
      throw new AppError(NOT_FOUND_MESSAGE, 404, 'PROJECT_NOT_FOUND');
    }

    return toPublicProject(updated);
  } catch (error) {
    if (error?.code === 11000) {
      throw new AppError(DUPLICATE_NAME_MESSAGE, 409, 'PROJECT_NAME_ALREADY_EXISTS');
    }

    throw error;
  }
}
